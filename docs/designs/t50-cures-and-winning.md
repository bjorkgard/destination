# T50: the team fights back, and can win

Task T50, issue [#111](https://github.com/bjorkgard/destination/issues/111). Branch `feat/four-fevers-cures`.

## ELI5

The referee for Four Fevers can spread the fevers and say when the team has lost. But the team can only move around and watch.

This step lets it fight back. In a city you can treat a fever, which takes a piece away. You can build a research station. You can give a card to a teammate in the same city, or take one, if they say yes. With five cards of one colour at a research station you find a cure.

A cured fever is easier to treat: one action clears it from a city. If a cured fever has no piece left on the board it is gone for good and never comes back.

When the fourth cure is found, the team has won and the match stops at once.

The referee can also write down a whole match and read it back exactly as it was, so that it can be saved later.

Nothing on the screen changes, and nobody can play yet.

## Before → after

| Before                                     | After                                                                                     |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| The only actions are the four ways to move | Build a station, treat, share a card and find a cure too, each for one action             |
| Every match is lost                        | The fourth cure wins the match at once                                                    |
| Nobody is ever asked anything              | Sharing asks the other player, and the match waits. Nothing is spent until there is a yes |
| Every infection card places pieces         | A card for an eradicated fever places nothing                                             |
| A position exists only in memory           | It can be turned into plain data and read back unchanged                                  |

## Why it matters

A co-op game that can only be lost is not a game. This is the last part of the basic rules: after it, a match has a beginning, choices and two possible ends. Roles and events (T51), the bot (T52) and saved matches (T54) all build on it.

## What caused this work

The plan for Four Fevers splits the engine into four tasks. T48 made setup and movement, T49 made the fevers spread. T50 is next, and T49, which blocked it, was merged on 2026-12-27.

## Big decisions

1. **Which five cards pay for a cure is part of the action.** Pick: yes, and every choice of five is listed. A player with six or seven cards of one colour must be able to choose what to keep, as the table design says ("You keep Nairobi"). A full hand gives at most 21 choices.
2. **While a question waits, nobody can do anything but answer it.** Pick: yes. Only the player who was asked can act, with yes or no. The one who asked cannot take the question back. The table design shows no such button, and T57 makes no answer a no.
3. **After a no, the same question can be asked again.** Pick: yes, with no limit here. The rules set none, and a no costs nothing. If it becomes a nuisance, T57 owns the clock and can limit it.
4. **A win stops the match right after the cure.** Pick: yes, as R1.2 says. If the last cure also eradicates the fever, no separate event says so. The position still shows it.
5. **The new actions get a class of their own, `CityActions`.** Pick: yes, as `Spread` got in T49. `Engine.php` has about 370 lines and would pass 500.
6. **Version 1.4.0.** Pick: yes. It adds to the game without changing a rule.
7. **Bigger outcome (recommended off): "Can we still win?".** Used cards never come back (R6.1), so a team that throws away too many of one colour can no longer win, but may play on for a long time without knowing. The game could say so, or warn before the card is thrown. It takes a count of the cards left of each colour, a place on the page, and your decision on whether a game should tell. Everything needed is already in the position, so nothing is lost by waiting.

## Implementation plan

The engine has no way to take a piece away, build, share, cure or win. The one idea is that the position gets two new facts: which fevers are cured, and the question that waits for an answer. Eradicated and won are worked out from those, so they can never disagree with the board. The parts added are five actions and one class that lists and carries them out. Nothing can be deleted, but discarding cards and spending an action are gathered in one place each.

### Files

In `app/Games/FourFevers/` unless the path says otherwise.

| File                                                           | Change                                                                                                                                  |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `Actions/BuildStation.php` (new)                               | `?string $movedFrom`: the city that gives up its station when all 6 are out, otherwise null                                             |
| `Actions/Treat.php` (new)                                      | `Fever $fever`                                                                                                                          |
| `Actions/ShareKnowledge.php` (new)                             | `string $card`, `int $giver`, `int $receiver`                                                                                           |
| `Actions/Answer.php` (new)                                     | `bool $isYes`                                                                                                                           |
| `Actions/FindCure.php` (new)                                   | `Fever $fever`, `list<string> $cards`. The constructor sorts the cards, since their order means nothing and the page may send any order |
| `CityActions.php` (new)                                        | Lists and carries out the actions of R5.5 to R5.8, and the answer to a question                                                         |
| `Engine.php`                                                   | Calls `CityActions`. No legal action after a win. While a question waits, only the asked seat has any. Uses the two shared methods      |
| `Spread.php`                                                   | No piece is needed for an eradicated fever                                                                                              |
| `State/GameState.php`                                          | See below                                                                                                                               |
| `State/SeatState.php`                                          | `toArray()` and `fromArray()`                                                                                                           |
| `Rules.php`                                                    | `CARDS_FOR_CURE = 5`                                                                                                                    |
| `tests/Unit/Games/FourFevers/CityActionsTest.php` (new)        | See Tests                                                                                                                               |
| `tests/Unit/Games/FourFevers/WinTest.php` (new)                | See Tests                                                                                                                               |
| `tests/Unit/Games/FourFevers/StateSerializationTest.php` (new) | See Tests. The name is that of Destination Göteborg's                                                                                   |
| `SpreadTest.php`, `DrawTest.php`, `MovementTest.php`           | See Tests                                                                                                                               |
| `FourFevers.php`, `CHANGELOG.md`                               | 1.4.0                                                                                                                                   |
| `TODOS.md`                                                     | T50 ticked                                                                                                                              |
| `graphify-out/`                                                | Rebuilt with `graphify update .`                                                                                                        |

`README.md` stays as it is, since it never names a beta game. `docs/rules.md` stays as it is: the plan follows it and changes no rule.

### The position

| Addition                                 | What it is                                                                                                                                   |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `cured`                                  | List of the cured fevers, in the order they were cured                                                                                       |
| `question`                               | The `ShareKnowledge` that waits for an answer, or null. The active seat asked, and the other of the two seats answers                        |
| `isEradicated(Fever)`                    | Cured, with all 24 pieces off the board. No piece of it is placed after that, so it stays true without being saved                           |
| `isWon()`                                | All four are cured                                                                                                                           |
| `spendAction()`                          | One action less, and on to the draw after the last. Taken out of `Engine::move()`                                                            |
| `withDiscarded(int $seat, array $cards)` | Moves cards from a hand to the discard pile. Taken out of `move()` and `discard()`                                                           |
| `withPieces()`                           | Can now also take away. A fever with none left is removed from the city, and a city with none from the list, as its description already says |
| `toArray()`, `fromArray()`               | As in Destination Göteborg: plain values in, the same position out                                                                           |

### The actions

| Action           | Legal for the active seat when                                                                                                                    | Does                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `BuildStation`   | It holds the card of its city, and no station is there. With fewer than 6 out: one action, `movedFrom` null. With all 6 out: one for each station | Discards the card, places the station, and takes the chosen one away                                                  |
| `Treat`          | Its city has a piece of the fever. One for each fever there                                                                                       | Takes 1 piece, or all if the fever is cured. Eradicates the fever if it is cured and that was the last on the board   |
| `ShareKnowledge` | Another pawn is in its city, and one of the two holds the card of that city                                                                       | Sets the question. No action and no card is spent                                                                     |
| `Answer`         | Only for the seat that was asked, while the question waits                                                                                        | Yes: the card changes hands and the action is spent. No: only the question goes away                                  |
| `FindCure`       | A station is in its city, the fever is not cured, and it holds 5 or more city cards of that fever's regions. One for each choice of five          | Discards the five, cures the fever. The fourth cure wins. Otherwise, a fever with no piece on the board is eradicated |

The order in `legalActions()` is: the match is over, then a hand over the limit, then a question, then the active seat. A hand can only pass the limit after a yes, when the question is already gone, so the two never meet.

If the receiver gets an eighth card, they must discard before anything else happens. T49 already does this for any seat (R6.3).

### Events

| Event              | What it says                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `station_built`    | Seat, city, the city the station was moved from or null, and the card                           |
| `fever_treated`    | Seat, city, fever and how many pieces were taken                                                |
| `share_asked`      | The seat that asks, the seat that is asked, the card, the giver and the receiver                |
| `share_refused`    | The seat that said no                                                                           |
| `card_shared`      | Giver, receiver and card                                                                        |
| `cure_found`       | Seat, fever and the five cards                                                                  |
| `fever_eradicated` | The fever. It comes right after the treatment or the cure that caused it                        |
| `match_won`        | The seat and the fever of the last cure, for "All four cures were found, the last by Alexandra" |

`city_infected` already says how many pieces were placed. For an eradicated fever it says 0.

### Steps

1. Write `CityActionsTest` for each action, see it fail, then the actions, the position and `CityActions`.
2. Add the cases for cured and eradicated fevers to `SpreadTest`, see them fail, then the line in `Spread`.
3. Write `WinTest`, see it fail, then the win.
4. Write `StateSerializationTest`, see it fail, then `toArray()` and `fromArray()`.
5. Update `MovementTest`: the random matches, for the new actions and events, and the test that counts every legal action. Add the win to the finished matches in `DrawTest`.
6. Version, changelog, `TODOS.md`, Pint, the code graph.
7. `games:sync` on the local database, `games:sync --check`, `games:check-versions` after the commit, and the whole test suite.

### Failures

| What can fail                                                                | What happens                                                                                          |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| The asked player never answers                                               | The match waits. T57 owns the clock and makes no answer a no. Until T54 no match exists outside tests |
| Anyone moves, passes or shares again while a question waits                  | Refused with `IllegalAction`, since only the asked seat has legal actions                             |
| An answer when no question waits, or a second answer                         | Refused                                                                                               |
| A cure paid with 4 cards, a card twice, an event or a card of another colour | Refused, since it is not in the list                                                                  |
| The fourth cure comes when the player deck is empty                          | The team wins. The deck is only looked at when cards are drawn (R1.5)                                 |
| A cured fever fills up again                                                 | Allowed (R5.9). It can still cause outbreaks and run out of pieces (R1.4)                             |
| Zeros are left behind when pieces are taken away                             | Not possible: `withPieces()` removes them, and the random matches check it                            |
| A saved position misses a new field                                          | Reading and comparing every position of whole matches catches it                                      |

### Tests

All use the real map, and each name begins with its rule number.

`CityActionsTest`:

- R5.5: a station is built for the card of the city. Refused without the card, and where one stands already. With 5 out nothing is moved. With 6 out there is one choice for each, the chosen one goes and there are still 6, and building without a choice is refused.
- R5.6: one piece goes for one action, and all for a cured fever. Each fever has a Treat of its own. Refused for a fever that is not in the city.
- R5.7, R13.4: give and take, each with a yes and a no. While the question waits, no card and no action is spent, and every other action by every seat is refused, also an answer from the one who asked. Refused for a player in another city and for a card of another city. After a no the turn goes on as before, and the question can be asked again.
- R5.7, R6.3: the receiver of an eighth card must discard before the turn goes on, also when it was the fourth action.
- R5.8: five cards of one colour cure the fever in a station of any region. Six cards give six choices and seven give 21, the cards are accepted in any order, and only the five are discarded. Refused without a station, with four cards, with an event among them, with a card twice, with two colours and for a fever that is cured.
- R5.10: the last piece of a cured fever eradicates it. A cure with no piece on the board does so at once. The last piece of a fever that is not cured does not.
- R4.1: each of the actions costs one, and the fourth leads to the draw.

`SpreadTest`, which completes R7.2 and R8.2:

- R5.9: a cured fever still gets pieces, breaks out and can lose the match for want of pieces.
- R5.10, R7.2, R8.2: an eradicated fever gets none, from the top of the deck or in an epidemic. The card still goes to the discard pile, and the other steps of the epidemic are carried out.

`WinTest`:

- R1.2: the fourth cure wins, with `match_won` right after `cure_found`, also with pieces on the board, as the fourth action and with an empty player deck. Three cures do not win.
- R1.1, R1.2: after a win no seat has a legal action and every action is refused. The event names no winner among the seats, only who found the last cure.
- R1.1: a whole match that is won, from `start()` to `match_won`, with only legal actions. The decks are arranged so that two players who find a cure when they can, and otherwise pass, draw what they need, with one epidemic on the way.
- R1.1: a whole match that is lost, played in the same way with the decks as they were shuffled.

`StateSerializationTest`:

- Every position of the whole won match and of random matches goes to JSON and back unchanged. So does one with a question that waits, one that is lost and one with cured fevers. The position that was read back is compared with the first one itself. Destination Göteborg's test compares two exports, which would miss a field that both leave out.
- R13.4: with a question that waits, the match goes on from the position that was read back. Only the asked player can answer, and a yes moves the card once.
- A match goes on in the same way from a position that was read back.

`MovementTest`, 20 random matches: the checks of T49, and that there are at most 6 stations with no city twice, no zero among the pieces, and no piece of an eradicated fever. The events are still enough to follow every hand, both discard piles, all pieces, the stations and the cures. If no random match reaches one of the new events, its test is made with positions set up by hand.

`MovementTest`, "every legal action is listed once": all three pawns stand in Göteborg and the active player holds its card, so sharing adds two actions to the 54. The test counts the moves and `Pass` as before, and checks that each of the two teammates is the receiver exactly once.

### Prior art & build-vs-reuse

- **Q1, what exists:** the engine from T48 and T49, and `toArray()` and `fromArray()` in Destination Göteborg's `State/GameState.php` with their test. No web search was made: the rules are our own approved document, and the pattern is in this repository.
- **Q2, disposition:** the engine and the map are `reuse`. Saving a position is `adapt` from Destination Göteborg, whose classes one game may not share with another. A serializer package is `skip`: it is two short methods, and a new dependency needs approval.
- **Q3, strongest evidence against:** listing every choice of five cards makes the list longer than a page needs. With the Scientist in T51 it is at most 35.
- **Q4, what the research changed:**

| Decision                                  | Changed (yes/no) | Origin                   | Note                                                                           |
| ----------------------------------------- | ---------------- | ------------------------ | ------------------------------------------------------------------------------ |
| The five cards are part of the action     | yes              | internal peer/code audit | `table-design.md`, section 7: "Use these 5 cards", with a press to change them |
| Asking spends nothing and can be repeated | yes              | internal peer/code audit | `table-design.md`, "Sharing, and other questions": "the choice is open again"  |
| Eradicated is worked out, not saved       | yes              | engineering judgment     | A saved flag could disagree with the board                                     |

External decision shifts: 0

- **Q5, where it stopped:** one pass over this repository, no search. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the rules are approved and the pattern is in this repository.

### Alternatives

- **"Find a cure" names only the fever, and the engine picks the cards.** A shorter list, but a player with six cards could lose the one they need for a flight.
- **A general question that can hold any action.** T51 needs one for moving another player's pawn. Today only sharing asks, and no match is saved before T54, so T51 can widen it for free when it knows what it needs.
- **Save "eradicated" and "won" as fields.** Easier to read in saved data, but two truths that can disagree.
- **Everything in `Engine.php`.** One file less, but over 500 lines, just before T51 adds seven roles and five events.
- **A win test with a clever player on shuffled decks.** Closer to a real match, but it means writing a bot in a test. T52 writes the bot and plays thousands of matches.

### Trade-offs

- `legalActions()` gets up to 21 more entries for a full hand of one colour.
- The won match in the test has arranged decks. That an ordinary match can be won is first shown in T52.
- T51 will probably change the type of `question`.

### What can't be undone

Nothing: no page, database or saved match uses the engine yet, and the game is in closed beta. The names of events and fields become hard to change once T54 saves matches.

### What's still uncertain

- Whether an event may be played while a question waits. T51 decides, since events come there. This plan lets nothing else happen.
- Whether players will find repeated questions annoying. Nobody can know before T57.

## Review record

- F1: fixed: step 5 and the tests now name the test that counts 54 legal actions, and it checks that each teammate is listed once as the receiver
- F2: fixed: the position that was read back is compared with the original itself, and a match goes on from a saved question
