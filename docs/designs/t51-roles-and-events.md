# T51: seven roles and five events

Task T51, issue [#112](https://github.com/bjorkgard/destination/issues/112). Branch `feat/four-fevers-roles-events`.

## ELI5

The referee for Four Fevers knows the basic rules, but every player is alike and the five event cards are dead cards.

This step gives each player a role that bends one or two rules. The Medic clears a whole city at once. The Scientist needs four cards for a cure instead of five. The Dispatcher moves other people's pawns.

It also makes the five events work. Anyone who holds one can play it, also on another player's turn, at the places where the match pauses.

If somebody wants to move your pawn, you are asked first. If you say no, nothing is spent.

A small test then checks that every numbered rule in the rules document has a test, so that none is forgotten.

Nothing on the screen changes, and nobody can play yet.

## Before → after

| Before                                                   | After                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A role is only a name                                    | Each role changes what is allowed or what happens                                                      |
| An event card can only be discarded                      | Its holder can play it in every pause that allows it, on anyone's turn                                 |
| Only sharing a card asks another player                  | Moving another player's pawn asks too, by the Dispatcher or with Airlift                               |
| A hand over the limit can only discard                   | It can play an event instead (R6.3)                                                                    |
| Infection cards always place pieces, unless eradicated   | The Quarantine Specialist and the Medic protect cities                                                 |
| 33 of the 81 rule numbers have no test, and nobody warns | 30 get one. The other three (R12.8, R13.5, R13.6) belong to T57, and a test fails if any other is lost |

## Why it matters

The roles are why players of this game talk to each other: each can do something the others cannot. The bots (T52), the saved matches (T54) and the board (T55) all build on the list of legal actions, so it must be complete before they start.

## What caused this work

The plan for Four Fevers splits the engine into four tasks. This is the last. T50, which blocked it, was merged on 2026-12-28.

## Big decisions

1. **All role abilities live in one class, `Roles`.** Pick: yes. The rest of the engine asks it plain questions, such as "how many cards does a cure cost this seat?", and never names a role. A test fails if another file does. Seven classes behind an interface would be more files for the same few lines each.
2. **Forecast is played in two steps.** Pick: yes, as the table design says. Playing it spends the event and shows the six cards. Then only that player can act, and lays them back. Six cards have 720 orders, and all are listed while it waits, with "leave them as they are" first. `TODOS.md` says that the engine lists every legal move, and a bot can then choose among them like any other action.
3. **While a question or a Forecast waits, no other event can be played.** Pick: yes. T50 left this open. R13.1 lists the pauses, and a waiting question is not one of them.
4. **One Quiet Night that is played after the infection step has begun skips the next one, not the rest of this one.** Pick: yes. R10.7 says "the next time cities would be infected". The pause before the step is there for those who want to skip it. The other reading, that it stops the remaining cards, is stronger than the card's text.
5. **The Operations Expert never pays a card for a station.** Pick: yes. Paying when it is free is only a mistake to make, and the table design shows "No card needed".
6. **The new action for events is one class, `PlayEvent`.** Pick: yes, with the event and what it needs (a pawn, a city, a station to move). Only listed combinations are legal, so a wrong mix is refused by itself.
7. **Version 1.5.0.** Pick: yes. It adds to the game without changing a rule.
8. **Bigger outcome (recommended off):** the engine also says why an action is not possible, such as "You need a station here". T56 needs those reasons for its checklist. It would take a reason for each action and role, about half as much code again, and the wording is not settled until the board exists.

## Implementation plan

The engine treats every seat alike and has no way to play an event. The one idea: a role is a set of answers to questions that the engine already asks, and an event is one more legal action in the pauses that already exist. New parts are `Roles`, `EventCards`, `Movement` (moved out of `Engine`) and `Question`. The question that today can only hold a shared card becomes one that can hold any action that needs a yes. Nothing is stored yet, so its form can change freely. The `CityActions::answer()` logic for a no, and the special `askedSeat()` calculation, go away.

### Files

Everything is under `app/Games/FourFevers/` unless a path says otherwise.

| File                                                     | Change                                                                                                                                                      |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Roles.php` (new)                                        | Every ability, see below. The only file besides `Role.php` that names a role                                                                                |
| `EventCards.php` (new)                                   | Lists and carries out the five events, and the order of a Forecast                                                                                          |
| `Movement.php` (new)                                     | The four ways to move and carrying out a move, taken out of `Engine`. Works for any pawn and whoever pays                                                   |
| `State/Question.php` (new)                               | `int $seat` (asks), `int $askedSeat`, and the action that waits: `ShareKnowledge`, `Move` or `PlayEvent`. `toArray()` and `fromArray()`                     |
| `Actions/PlayEvent.php` (new)                            | `Event $event`, `?int $pawn`, `?string $cityId`, `?string $movedFrom`                                                                                       |
| `Actions/OrderForecast.php` (new)                        | `list<string> $cards`, the first is turned first                                                                                                            |
| `Actions/FetchEvent.php` (new)                           | `Event $event`                                                                                                                                              |
| `Actions/Move.php`                                       | Two more optional values: `?int $pawn` (null is the own pawn) and `?string $card` (only for R11.10)                                                         |
| `MoveKind.php`                                           | `ToPawn` (R11.3), `StationFlight` (R11.10) and `Airlift` (R10.4)                                                                                            |
| `Engine.php`                                             | The order of who may act, the answer to a question, One Quiet Night, the Medic's clearing after every action, and a strict comparison of actions, see below |
| `CityActions.php`                                        | Asks `Roles` for the price of a station and a cure, how much a treatment takes and which cards can be given                                                 |
| `Spread.php`                                             | Asks `Roles` if a city is protected                                                                                                                         |
| `Transition.php`                                         | `withEradication()`, moved from `CityActions`, since the Medic's clearing needs it too                                                                      |
| `State/GameState.php`, `State/SeatState.php`             | See below                                                                                                                                                   |
| `Rules.php`                                              | `CARDS_IN_FORECAST = 6`                                                                                                                                     |
| `GameEvent.php`                                          | Its comment gets the exception that Forecast shows the top cards                                                                                            |
| `FourFevers.php`, `CHANGELOG.md`                         | 1.5.0                                                                                                                                                       |
| `tests/Unit/Games/FourFevers/RolesTest.php` (new)        | See Tests                                                                                                                                                   |
| `tests/Unit/Games/FourFevers/EventCardsTest.php` (new)   | See Tests                                                                                                                                                   |
| `tests/Unit/Games/FourFevers/RuleCoverageTest.php` (new) | See Tests                                                                                                                                                   |
| The existing engine tests and `MatchFixture.php`         | See Tests                                                                                                                                                   |
| `TODOS.md`, `graphify-out/`                              | T51 ticked, and the code graph rebuilt                                                                                                                      |

`README.md` stays as it is, since it never names a beta game. `docs/rules.md` stays as it is: no rule changes.

### The position

| Addition                          | What it is                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `SeatState::$storedEvent`         | The event on the role card, or null. It is not in `cards`, so it never counts towards the hand limit (R11.1) |
| `GameState::$question`            | Now a `Question`. Airlift can be asked by a seat that does not have the turn, so who asks is saved           |
| `GameState::$forecastSeat`        | The seat that is ordering the infection cards, or null                                                       |
| `GameState::$quietNights`         | How many infection steps will be skipped. Two cards give 2 (R12.6)                                           |
| `GameState::$isStationFlightUsed` | If R11.10 has been used this turn. Goes back to false when the turn passes on                                |

### Who may act

`legalActions()` checks in this order. The first that fits decides.

1. The match is over: nobody.
2. A question waits: only the asked seat, with yes or no.
3. A Forecast waits: only the seat that played it, with `OrderForecast`.
4. A hand is over the limit: only that seat, with a discard or an event.
5. Otherwise the active seat has its actions or `GoOn`, and **every** seat has the events it can play now.

The question moves ahead of the hand limit. Until now the two could never meet. Now a player with eight cards can play Airlift on a teammate, who must be able to answer.

Between Infect and Intensify only Resilient Population is listed. In every other phase each event is listed that has something to do. Intensify empties the infection discard pile, so between two epidemics, and until the next infection card has been turned, Resilient Population has no card to take and is not listed. Drawing a card and carrying it out is one step in the engine, so R10.2 holds by itself.

### Comparing actions

`Engine::apply()` finds the action in the list with `==`. In PHP `null == 0`, so "my own pawn" (null) and "the pawn of seat 0" would be the same action. The Dispatcher would then move the wrong pawn, without a question. The comparison becomes strict: the same class, and the same values with `===`. This also covers the pawn of an Airlift.

### Sharing

`CityActions::cardsToShare()` offers either to give or to take, since until now only one of the two could hold the card of the city. With a Researcher both can be possible at once. It becomes two separate checks of `cardsToGive()`, one for each direction.

### Roles

| Method in `Roles`                 | Rules                       | Answer                                                                                                                                                                                                                                              |
| --------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `legalActions(state, seat)`       | R11.1, R11.3, R11.4, R11.10 | Planner: `FetchEvent` for each event in the player discard pile, if the role card is empty. Dispatcher: `Move` for the other pawns, and any pawn to another pawn's city. Operations Expert: any city for any city card, from a station, once a turn |
| `buildsWithoutCard(state, seat)`  | R11.9                       | Operations Expert                                                                                                                                                                                                                                   |
| `treatsAll(state, seat)`          | R11.6                       | Medic                                                                                                                                                                                                                                               |
| `cardsForCure(state, seat)`       | R11.14                      | Scientist 4, others 5                                                                                                                                                                                                                               |
| `cardsToGive(state, seat)`        | R11.13                      | Researcher: every city card in the hand. Others: the card of the city they are in, if they hold it                                                                                                                                                  |
| `isProtected(state, city, fever)` | R11.8, R11.11               | True in the Quarantine Specialist's city and those linked to it, and in the Medic's city for a cured fever                                                                                                                                          |
| `clearCured(transition)`          | R11.7, R12.3                | Takes away all pieces of cured fevers in the Medic's city, and eradicates a fever if they were the last                                                                                                                                             |

`clearCured()` runs once, at the end of `Engine::apply()`, unless the match is over. That covers the Medic's own moves, the Dispatcher, Airlift and a new cure with one call. No piece can land there afterwards, because of R11.8.

The Dispatcher's flights use the Dispatcher's cards. A charter flight needs the card of the city that the pawn leaves. R11.10 comes from `Roles` and only for the own pawn, so the Dispatcher never gets it. `start()` does not go through `Spread`, so R11.12 holds by itself, and a test says so.

### Events

| Event                | Listed for                                                                          | Does                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Airlift              | Each pawn and each city where it is not                                             | Moves it. Another player's pawn: asks first, and the event is kept after a no                            |
| Forecast             | Once                                                                                | Spends the event, shows the top 6 cards or all that are left, and waits for one of the listed orders     |
| Government Grant     | Each city without a station, and with all 6 on the board each station that can move | Places the station                                                                                       |
| One Quiet Night      | Once                                                                                | Adds 1 to `quietNights`. When the turn would go on to the spread, it takes 1 away and passes the turn on |
| Resilient Population | Each card in the infection discard pile                                             | Takes the card out of the match                                                                          |

A played event goes from the hand to the player discard pile. If it lay on the role card it leaves the match (R11.2). An epidemic is not an infection step, so One Quiet Night does not stop it.

### What the engine tells

| Game event                                 | What it says                                                                                    |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `pawn_moved`                               | As before, for the own pawn. `kind` can also be one of the three new ones                       |
| `pawn_moved_by_other` (new)                | The seat of the pawn, `movedBy`, and the same as above. `TODOS.md` asks for an event of its own |
| `move_asked`, `move_refused` (new)         | Who asks, who is asked, the way, the city and the card. Then who said no                        |
| `event_played` (new)                       | Seat, event, and if it left the match. It comes before what the event does                      |
| `event_stored` (new)                       | Seat and event                                                                                  |
| `forecast_shown`, `forecast_ordered` (new) | Seat and the cards in order. Everyone sees them (R12.5)                                         |
| `infection_card_removed` (new)             | Seat and city                                                                                   |
| `spread_skipped` (new)                     | How many quiet nights are left                                                                  |
| `medic_cleared` (new)                      | Seat, city, fever and pieces                                                                    |
| `station_built`                            | `card` is null when none was paid                                                               |
| `city_infected`                            | Also `isProtected`, true when protection stopped a piece or an outbreak                         |
| `outbreak`                                 | Also `protected`, the linked cities that were spared                                            |

The game event `medic_cleared` is a text and names no `Role`. It is sent from `Roles`.

### Steps

Tests first in each step: see them fail, then write the code.

1. Give the shared positions in the existing tests roles that do nothing there. They use the seed `alpha`, which deals a Medic, a Scientist and a Dispatcher. The tests must still pass before anything else changes.
2. Move the ways to move into `Movement`, add `Question`, and make the comparison strict. No behaviour changes, and the tests still pass.
3. `Roles`, one role at a time, with the calls from `CityActions`, `Spread` and `Engine`.
4. `EventCards`, one event at a time, with the new order of who may act. The exact lists in the existing tests are updated here.
5. The pairs of roles, and events together with roles.
6. The random matches, the followed events, the saved positions and `RuleCoverageTest`.
7. Version, changelog, `TODOS.md`, Pint and the code graph.
8. `games:sync` on the local database, `games:sync --check`, `games:check-versions` after the commit, and the whole test suite.

### Failures

| What can fail                                                              | What happens                                                                                                                   |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The asked player or the Forecast player never answers                      | The match waits. T57 owns the clock. A no spends nothing, and "leave them as they are" is the first listed order of a Forecast |
| An order with a card missing, twice or from deeper in the deck             | Refused with `IllegalAction`                                                                                                   |
| An event played from an empty hand, twice, or between Infect and Intensify | Refused, since it is not listed                                                                                                |
| A player over the limit asks for an Airlift and gets a no                  | The event is still in the hand, and the player must still discard or play                                                      |
| Resilient Population takes the only card before Intensify                  | Nothing is shuffled, and the deck stays as it is                                                                               |
| The outbreak of a neighbour hits a protected city when no piece is left    | No loss, since no piece is needed there (R1.4)                                                                                 |
| An epidemic hits a protected city that already has pieces                  | No piece and no outbreak (R12.4). The rate still goes up and the reshuffle still comes                                         |
| The Medic clears the last piece of a cured fever                           | The fever is eradicated at once                                                                                                |
| The fourth cure is found while the Medic stands among its pieces           | The team has won, and nothing is cleared after that (R1.2)                                                                     |

### Tests

All use the real map, and each name begins with its rule numbers.

`RolesTest`, for each ability its use, its limit and its refusal:

- R11.1, R11.2: an event is fetched, is not counted in the hand, and leaves the match when played. Refused with a full role card, for a city card and for another role.
- R11.4, R11.5: a Dispatcher in seat 1 stands beside seat 0 in Göteborg, and both can drive to Rotterdam. Seat 0's pawn asks first, and the own pawn moves at once.
- R11.3, R11.4, R11.5, R13.4: each of the four ways and the way to another pawn, for the own pawn and another's. The Dispatcher's cards pay. After a no, no card and no action is spent. Refused with the pawn owner's card.
- R11.6, R11.7, R11.8, R12.3: all pieces go in one treatment. Cured pieces vanish on arrival by the own move, the Dispatcher and Airlift, and at the cure. They can eradicate the fever. An uncured fever stays.
- R11.9, R11.10, R12.2: a station without a card, also when one must move. The flight once a turn, again next turn, with any city card, never with an event and never from a city without a station.
- R11.11, R11.12, R12.4: no piece and no outbreak in the city or its neighbours, also in a chain and an epidemic. A chain goes on past a protected city. The setup is not protected.
- R11.13: the Researcher gives any city card on both players' turns, never an event. Cards to the Researcher follow R5.7. In Porto, with Riga held by the Researcher and Porto by the other, both directions are offered on both turns, and each asks the other player.
- R11.14: four cards cure. Five cards give five choices. Others still need five.

Pairs of roles that touch the same rule:

| Pair                                      | Rule they share  | What the test shows                                                                 |
| ----------------------------------------- | ---------------- | ----------------------------------------------------------------------------------- |
| Dispatcher and Medic                      | Moving, R11.7    | The Dispatcher moves the Medic, who clears the city there                           |
| Dispatcher and Quarantine Specialist      | Moving, R11.11   | The protection goes along with the pawn                                             |
| Dispatcher and Operations Expert          | Moving, R11.10   | The Dispatcher does not get that flight, and does not use it up                     |
| Medic and Quarantine Specialist           | Placing pieces   | Each protects its own cities in one chain, and the Medic only against a cured fever |
| Medic and Scientist                       | Cures, R12.3     | A cure with four cards clears the Medic's city and can eradicate                    |
| Researcher and Scientist                  | Cards for a cure | A card that is given makes the fourth, and the cure is legal                        |
| Contingency Planner and Operations Expert | Stations, R12.2  | A stored Government Grant and a free station each move one of six                   |
| Contingency Planner and Dispatcher        | Another's pawn   | Both ask, and only the Dispatcher's way takes an action                             |
| Contingency Planner and Researcher        | Sharing          | A stored event can never be given away                                              |

`EventCardsTest`:

- R10.1, R10.3, R13.1, R13.3: each event in each phase where it has something to do, on the own turn and another's, costs no action. Whether a seat is a bot is unknown to the engine, so its pauses are the same.
- R10.2, R10.8, R13.1: between Infect and Intensify only Resilient Population. The card that was just drawn can be taken out, and is not in the reshuffle. In a draw with two epidemics it is refused between them, and listed again after the second Infect.
- R13.2: an event drawn together with an Epidemic card can be played in the next pause that allows it.
- R10.4, R13.4: as R11.5, also by a seat that does not have the turn.
- R10.5, R12.5: the order holds for the next cards. Fewer than six are all shown. Six give 720 different choices, for the holder alone. An order with a card missing, twice or from deeper in the deck is refused.
- R10.6, R12.2: refused in a city that has a station, and without a choice of which to move when all six are out.
- R10.7, R12.6: also played in the middle of the infection step, and before an epidemic. Two skip two steps.
- Every event: refused for a seat that does not hold it, and a second time.
- R6.3: an event instead of a discard, and Airlift with a question while the hand is over the limit.
- R12.7: a stored event in each pause.

`RuleCoverageTest`:

- Reads the rule numbers from `docs/rules.md` and the test names in this folder. Fails for a number without a test, except R12.8, R13.5 and R13.6, which it lists with "T57". It also fails if one of those three gets a test and is still on the list.
- Reads the module's PHP files and fails if one other than `Role.php` and `Roles.php` names a role.

Existing tests:

- `MovementTest`, the random matches: a card that left the match is taken off the count, and stored events, the forecast and the new game events are followed. The matches that are followed must reach every new game event, or it gets a position set up by hand.
- `MovementTest`, "every legal action is listed once": the hand has Airlift, which adds 3 pawns x 47 cities = 141 choices. They are counted apart from the moves and the shares.
- `MovementTest`: the test that a seat without the turn has no legal action now uses hands without events.
- `DrawTest` and `CityActionsTest`, hands over the limit and seats without the turn: some hold events, and expect only discards or nothing. They now expect the events too, and that everything else is refused until the hand is legal.
- `StateSerializationTest`: a question of each of the three kinds, a Forecast that waits, quiet nights, a used flight and a stored event.
- `MatchFixture`: the two players that "cure or pass" must skip events, which are now also listed for the seat that waits. The won match depends on which cards are used, and its seed deals a Scientist and a Contingency Planner. Its roles are set by hand, so that the cures still cost five.

### Prior art & build-vs-reuse

- **Q1, what exists:** the engine from T48 to T50, its pauses, its question and its test fixture. No web search was made: the rules are our own approved document.
- **Q2, disposition:** the pauses, `Spread`, `CityActions` and the fixture are `reuse`. `Question` is `adapt` from today's `ShareKnowledge` field. A rules library or a package for events is `skip`: a new dependency needs approval, and there is nothing to gain for twelve small abilities.
- **Q3, strongest evidence against:** one class for all roles is easy to grow into a tangle. It holds seven short answers today, and there are no more roles in the rules.
- **Q4, what the research changed:** no source outside this repository changed a decision. The table design settled that Forecast is spent before the cards are shown.
- **Q5, where it stopped:** one pass over this repository. Another would not flip a decision, because the rules are approved.

### Alternatives

- **One class for each role behind an interface.** The usual way for abilities that others may add. Here the set is closed, and the reader would open seven files to follow one infection card.
- **Checks for each role where they matter.** The fewest lines, but it breaks "each ability lives in one place".
- **List only one order of Forecast and accept the others.** A shorter list, but the only action that is legal without being listed. A bot that picks from the list could never change the order.
- **Forecast as many small steps, one card up at a time.** Everything could be listed, but a bot or a random match could go on for ever.
- **Clear cured pieces in each place where the Medic can arrive.** Four places to remember instead of one.

### Trade-offs

- The list of legal actions grows. A holder of Airlift gets up to 188 entries, and an Operations Expert with seven city cards 329. T54 decides what the page is sent.
- A Forecast that waits gives 720 entries, about 100 KB as JSON (an estimate). T54 should send the page the six cards instead.
- The existing tests no longer show what the seed's own roles do. The new tests cover that.

### What can't be undone

Nothing: no page, database or saved match uses the engine yet, and the game is in closed beta. The names of game events and fields become hard to change once T54 saves matches.

### What's still uncertain

- Whether random matches reach every new game event. If not, those are tested with positions set up by hand.
- Whether the longer lists slow down T52's thousands of matches. T52 measures it.
- Whether players expect One Quiet Night to stop a step that has begun. The slip in T55 must say what it will do.

## Review record

- F1: fixed: actions are compared strictly, with a test where a Dispatcher in seat 1 stands beside seat 0
- F2: fixed: all 720 orders are listed while a Forecast waits, so every legal action is in the list
- F3: fixed: giving and taking are two separate checks, with a test where both are possible at once
- F4: fixed: Resilient Population is not listed while the infection discard pile is empty, and each event has its refusals in the tests
- F5: fixed: the tests with exact lists in MovementTest, DrawTest and CityActionsTest are named and updated in step 4
