# T49: the fevers spread, and the team can lose

Task T49, issue [#110](https://github.com/bjorkgard/destination/issues/110). Branch `feat/disease-spread`.

## ELI5

The referee for Four Fevers can lay out a match and move pawns. But nothing bad ever happens: a turn ends and the next player starts.

This step adds the danger. After your actions you draw two cards. If one is an Epidemic card, a new city is hit hard and the used infection cards come back on top. Then the fevers spread to two, three or four cities.

A city holds at most three pieces of a fever. When a fourth would come, it breaks out and spreads to every city next to it. Those can break out too, one after the other. The referee follows such a chain in the right order and tells each step, so that the board can show it later.

The team can now lose, in three ways: the 8th outbreak, no pieces left of a fever, or no cards left to draw.

The referee also stops at certain moments. Later, in T51, a player can use those to play an event card.

Nothing on the screen changes, and nobody can play yet. The team cannot win until T50.

## Before → after

| Before                                     | After                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| After the actions it is the next seat's go | After the actions come the draw, any epidemics, the hand limit and the infection step |
| The decks are shuffled but never used      | Both decks are drawn from, and an epidemic puts the used infection cards back on top  |
| A match goes on for ever                   | A match always ends, for now always with a loss, and the position says why            |
| The turn has no stops                      | The match waits at every pause in R13.1 until the player whose turn it is goes on     |
| Four Fevers 1.2.0                          | 1.3.0, still in closed beta and still not playable                                    |

## Why it matters

This is what the players fight against. The cures (T50), the roles and events (T51) and the bot (T52) all need it. The big moment of the game, a chain of outbreaks (T65), can only show what the engine tells it.

## What caused this work

T48, setup and movement, is merged, so nothing blocks T49. It is the next task of Phase 8 in `TODOS.md`.

## Big decisions

1. **The engine stops at every pause, whether or not anyone holds an event.** Pick: yes. One new action, "go on", takes the match past a pause, and only the player whose turn it is may use it. The server (T54) goes on by itself when nobody holds an event that fits. The other way is that the engine skips empty pauses, but it does not know which seats are people, and R13.3 depends on that.
2. **Ending your actions does not draw the cards at once.** Pick: the match stops before the draw, both after the fourth action and after "End actions". The table design says that "Draw 2 cards" is always a press. It also leaves room for the undo that T56 asks about, since no hidden card has been turned.
3. **Cards over the limit of 7 are discarded one at a time.** Pick: yes. The list of legal actions stays short, and in T51 a player can discard one card and play an event instead of the other. The page can still let you choose two and press once.
4. **What cures, roles and events change in these rules waits for T50 and T51.** An eradicated fever (R7.2, R8.2) needs cures, and playing an event instead of discarding (R6.3) needs events. Pick: the tests here cover the rest of those rules, and T50 and T51 complete them. T48 did the same with R4.1.
5. **A loss stops everything at once, also in the middle of a chain.** Pick: yes. The 8th outbreak spreads nothing. If pieces run out, those that were left are placed first, and the position then shows all 24 on the map.
6. **Version 1.3.0.** Pick: yes. It adds to the game without changing a rule.
7. **Bigger outcome (recommended off): "How we lost".** After a loss the table plays the last turns again and points at the outbreak that decided it, so a team learns and wants another try. It takes saved events (T54), the chain effect (T65) and a way to choose the turning point. The ordered events from this task are all it needs from the engine, so nothing is lost by waiting.

## Implementation plan

A turn stops after its actions today, and the rest of R4.1 is missing. The one idea is that the position says what happens next (`phase`), and a single action, `GoOn`, makes it happen. The parts added are that phase, the reason for a loss, two actions, and one class that places pieces and follows chains. `Engine::endActions()`, which only passes the turn on, is replaced.

### Files

In `app/Games/FourFevers/` unless the path says otherwise.

| File                                                               | Change                                                                                                                            |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `Phase.php` (new)                                                  | Enum: what happens next in the turn. See below                                                                                    |
| `Loss.php` (new)                                                   | Enum: `outbreaks`, `pieces`, `player-cards`                                                                                       |
| `Actions/GoOn.php`, `Actions/Discard.php` (new)                    | `GoOn` has no fields. `Discard` has one card                                                                                      |
| `Spread.php` (new)                                                 | Carries out one infection card, from the top or the bottom of the deck, with its whole chain and the losses it can cause          |
| `Engine.php`                                                       | The order of the turn: `legalActions()` and `apply()` look at the phase. Draw, Increase, Intensify, discard and next turn         |
| `State/GameState.php`                                              | New fields `phase`, `epidemicsLeft`, `infectionCardsLeft` and `loss`, and the methods `infectionRate()` and `seatOverHandLimit()` |
| `Rules.php`                                                        | Pieces of one fever in a city (3), outbreaks that lose (8), cards to draw (2), hand limit (7), the seven infection rates          |
| `tests/Unit/Games/FourFevers/SpreadTest.php`, `DrawTest.php` (new) | See Tests                                                                                                                         |
| `tests/Unit/Games/FourFevers/MovementTest.php`                     | The tests where a turn ends, and the random match, which now ends                                                                 |
| `FourFevers.php`, `CHANGELOG.md`                                   | 1.3.0                                                                                                                             |
| `TODOS.md`                                                         | T49 ticked                                                                                                                        |
| `graphify-out/`                                                    | Rebuilt with `graphify update .`                                                                                                  |

`README.md` stays as it is, since it never names a beta game. `docs/rules.md` stays as it is: the plan follows it and changes no rule.

### The turn

| Phase            | The match waits                                | `GoOn` then does                                                                                                                                                                     |
| ---------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Actions`        | At the start of the turn and after each action | Not possible. The moves and `Pass` are as in T48. The fourth action and `Pass` both lead to `Draw`                                                                                   |
| `Draw`           | Before the draw                                | Loses if fewer than 2 cards are left (R1.5). Otherwise draws 2. City and event cards go to the hand. With an Epidemic card: Increase and Infect, then `Intensify`. Without: `Spread` |
| `Intensify`      | Between Infect and Intensify                   | Shuffles the infection discard pile onto the deck. Then `SecondEpidemic` if there is one, otherwise `Spread`                                                                         |
| `SecondEpidemic` | Between two epidemics in one draw              | Increase and Infect, then `Intensify`                                                                                                                                                |
| `Spread`         | When the draw has been carried out             | Reads the infection rate and sets how many cards to turn. Then `InfectionCard`                                                                                                       |
| `InfectionCard`  | Before each infection card                     | Turns one card. After the last one it is the next seat's turn, in `Actions` with 4 actions                                                                                           |

`Spread` and the first `InfectionCard` are two pauses in a row, as R13.1 and the table design say. The first belongs to the draw and the second to the infection step, which matters for One Quiet Night in T51.

**The hand limit (R6.3)** is not a phase, since it holds at any time. A seat with more than 7 cards has only `Discard` as a legal action, one for each card, and no other seat may do anything until it is done. The match then stands in the phase where it was. The limit is not looked at in `Intensify` and `SecondEpidemic`, because epidemics come first (R6.2).

**A lost match** has a `loss`, and no seat has a legal action. The active seat and the phase stay, so that the page can say on whose turn it happened. T50 adds the win.

### One infection card

1. The card leaves the deck and goes to the discard pile. Nobody can act before the card is carried out, so it makes no difference that this is done first, and no card is ever outside the piles.
2. The number of pieces needed: 1 from the top of the deck, or as many as are missing up to 3 for an epidemic. A city that already has 3 needs none.
3. The pieces are placed. If too few are left, those that are left are placed and the match is lost (R1.4).
4. There is an outbreak if the city had 3 before a card from the top, or any at all before an epidemic.

**A chain** is a list of cities that starts with the first one and is worked through from the front:

1. The outbreak track moves one step. At 8 the match is lost, and nothing spreads.
2. The linked cities are taken in alphabetical order. A city that is already in the list is skipped (R9.3, R12.1). One with 3 pieces is added at the end of the list. Any other gets a piece, or the match is lost if none is left.
3. The next city in the list has its outbreak, until the list is at its end. No city enters it twice, so it always ends.

The alphabetical order is that of the city IDs, which are the English names in plain letters. Sorting by the names themselves would put Göteborg after Guayaquil.

### Events

| Event                | What it says                                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cards_drawn`        | Seat and the two cards, with `epidemic` among them                                                                                                 |
| `rate_increased`     | The step on the track and the new infection rate                                                                                                   |
| `spread_started`     | How many cards will be turned                                                                                                                      |
| `city_infected`      | City, fever, how many pieces were placed (0 to 3) and whether it was an epidemic                                                                   |
| `outbreak`           | City, fever, the number on the track, the cities that got a piece in order, and the cities that now wait for an outbreak of their own              |
| `infection_shuffled` | How many cards were put back on top, never their order                                                                                             |
| `card_discarded`     | Seat and card                                                                                                                                      |
| `match_lost`         | The reason, and what the last page needs: the city; the city, the fever and how many pieces were missing; or the seat and how many cards were left |

A chain is one `outbreak` for each city, in order. A city that waits has not broken out until its own event comes, since the match can be lost before that. That is what the list in the table design ("1. Kraków spread to ...") and the numbered badges need. `passed` and `turn_started` are as before.

### Steps

1. Write `SpreadTest`, see it fail, then `Spread`, the new fields and the numbers in `Rules`.
2. Write `DrawTest`, see it fail, then the phases in `Engine`.
3. Change the tests in `MovementTest` where a turn ends.
4. Version, changelog, `TODOS.md`, Pint, the code graph.
5. `games:sync` on the local database, `games:sync --check`, `games:check-versions` and the whole test suite.

### Failures

| What can fail                                            | What happens                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A chain that never ends                                  | Not possible: a city enters the list once, and the 8th outbreak ends the match                                                                                                                                                                                                                                                                                                                                    |
| "Go on" pressed twice, or by another seat                | Another seat is refused with `IllegalAction`. The engine cannot tell a double press by the right seat from a second wish. The version check in T54 does that, as in Destination Göteborg                                                                                                                                                                                                                          |
| A move, a pass or "go on" while a hand is over the limit | Refused, since only `Discard` is in the list                                                                                                                                                                                                                                                                                                                                                                      |
| An action after the match is lost                        | Refused, since the list is empty                                                                                                                                                                                                                                                                                                                                                                                  |
| The infection deck runs out                              | It cannot happen. With 4, 5 or 6 Epidemic cards there are at most 12, 10 or 9 infection steps between two epidemics, at a rate of at most 3, 3 or 4. That is 36 cards at most, and the deck holds 48 after an epidemic, or 47 after Resilient Population. The start and the end of a match have fewer. T52 checks the code against this. If it did, PHP would stop with an error and the old position would stand |
| A card disappears or is doubled                          | The random matches count all cards and pieces after each action                                                                                                                                                                                                                                                                                                                                                   |

### Tests

All use the real map, and each name begins with its rule number. Positions are set up by hand, with known decks and pieces.

`SpreadTest`:

- R8.1, R8.2: as many cards as each of the seven steps says, one for each "go on", each with 1 piece of the region's fever and the card in the discard pile.
- R8.3: a city with 3 of one fever still takes another fever. A city with 2 gets its third and has no outbreak.
- R9.1: an outbreak moves the track once, gives each linked city one piece of that fever, also in another region, and leaves the first city at 3.
- R9.2, R9.3, R12.1, a chain that comes back, with two outbreaks at once: Halifax, Havana and Houston are all linked to each other and all have 3. Halifax breaks out, and Havana and Houston wait at the same time. There are exactly three outbreaks in that order, none of the three gets a piece, and Panama City gets one from each of the two.
- R9.2: the same, but Panama City has 2 from the start. It gets its third from Havana, and breaks out when Houston hits it.
- R12.1, the order of the chain: the same, but Panama City has 3 from the start. Havana makes it wait while Houston already waits, so the order is Halifax, Havana, Houston, Panama City.
- R9.3: a city that broke out on one card can break out again on the next.
- R12.1: the linked cities are taken in alphabetical order, and Göteborg comes before Guayaquil when the city IDs are sorted.
- R7.2: an epidemic in an empty city gives 3 and no outbreak, in a city with 1 gives 2 and an outbreak, and in a full city gives none and an outbreak. The card comes from the bottom.
- R1.3: the 7th outbreak does not lose. The 8th does, in the middle of a chain, with nothing spread by it: with 6 outbreaks from the start, Halifax is the 7th and Havana the 8th. The events end with `match_lost`, and Houston, which waited, never gets an `outbreak`.
- R1.4: the last piece may be placed. The next one that is needed loses, on a card, in a chain and in an epidemic that finds only 2 of 3. An outbreak whose linked cities need no piece does not lose when none is left.

`DrawTest`:

- R4.1, R13.1: a whole turn without an epidemic and one with two, with the phase at each stop and the events in order.
- R6.1: both cards come from the top together. The discard pile stays where it is when the deck is empty.
- R1.5: with 2 cards left the player draws both and the turn goes on. With 1 or 0 the match is lost, and the last card is not drawn.
- R6.2: with 7 cards in hand, a draw of one city card and one Epidemic card carries out the whole epidemic before a card must be discarded.
- R6.3: 9 cards give nine legal actions, all `Discard`. After two of them the match goes on in the same phase. Moves, "go on", a card that is not in the hand and other seats are refused. The limit also holds for a seat whose turn it is not.
- R7.1, R7.3, R7.4, R7.5: the rate moves once for each epidemic, exactly the cards of the discard pile come on top with the rest of the deck unchanged below, the pile is empty, the Epidemic card is nowhere, and the second epidemic draws its own bottom card. The order after the shuffle is the same for the same seed, and differs between seeds.
- A lost match has no legal action for any seat, and every action is refused.

`MovementTest`:

- R4.1 and R4.2: the fourth action and `Pass` lead to the draw, and after the whole turn it is the next seat's turn.
- 20 random matches, each played to its end. After each action: no card is lost or doubled, no city has more than 3 of a fever, no fever has more than 24 on the board, and there are at most 8 outbreaks. Every match ends with a loss. The same seed and choices give the same match.
- R4.3: the events are enough to follow every hand, both discard piles and all pieces, and none of them tells the seed or the order of a deck.

### Prior art & build-vs-reuse

- **Q1, what exists:** the engine from T48, `CityMap::neighboursOf()`, `Shuffler` with its running number, and Destination Göteborg's `Phase` and `GameState`. No web search was made: the rules are our own approved document, and the pattern is in this repository.
- **Q2, disposition:** the engine, the map and the shuffler are `reuse`. A phase in the position is `adapt` from Destination Göteborg, whose classes one game may not share with another. A library for state machines is `skip`: it is six phases, and a new dependency needs approval.
- **Q3, strongest evidence against:** a match gets many small steps. A turn has 5 to 10 "go on", and T54 must handle each quickly or a turn feels slow.
- **Q4, what the research changed:**

| Decision                                     | Changed (yes/no) | Origin                   | Note                                                                              |
| -------------------------------------------- | ---------------- | ------------------------ | --------------------------------------------------------------------------------- |
| The match stops before the draw              | yes              | internal peer/code audit | `table-design.md`, section 7: "Draw 2 cards" is always a press                    |
| One event for each outbreak, with both lists | yes              | internal peer/code audit | `table-design.md`, section 8, shows one line and one numbered badge for each city |
| Linked cities are sorted by ID               | yes              | internal peer/code audit | Checked against `map.json`: by name, PHP puts Göteborg after Guayaquil            |

External decision shifts: 0

- **Q5, where it stopped:** one pass over this repository, no search. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the rules are approved and the pattern is in this repository.

### Alternatives

- **Play the whole rest of the turn in one go, and add the pauses in T51.** Less code now, but `TODOS.md` asks for the pauses here, and T51 would have to take the turn apart again.
- **An action of its own for each pause, such as "draw" and "turn a card".** It reads well, but it is five classes for one thing: there is never more than one way on. The phase already says what it is.
- **Everything in `Engine.php`.** One file less, but it would be about 450 lines, and the chain can be read alone. T51's protected cities also have to change just this part.
- **Follow a chain with a method that calls itself.** Shorter, but it goes deep first, and R12.1 says that outbreaks come in the order they were caused.

### Trade-offs

- Every turn has more steps to save and send than one that runs by itself.
- Between T49 and T50 every match is lost. Nobody can start one before T54.
- Two cards over the limit are two actions, so a connection can be lost between them. The match then waits for the second.

### What can't be undone

Nothing: no page, database or saved match uses the engine yet, and the game is in closed beta. The names of phases, losses and events become hard to change once T54 saves matches.

### What's still uncertain

- Whether T51's events need more than these pauses. Resilient Population and One Quiet Night were thought through against them, and fit. Forecast and Airlift only need a stop.
- How many matches T52 can play in a reasonable time with this many small steps. T52 measures it.

## Review record

- F1: fixed: the event now says which cities wait for an outbreak, not that they will have one, and a test loses the match while Houston still waits
- F2: fixed: a new test has Panama City at 3 from the start, so that it must wait behind Houston
- F3: fixed: the largest number of cards between two epidemics is worked out from the piles in R3.7, and the open question is gone
