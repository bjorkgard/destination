# T48: Four Fevers can be set up, and pawns can move

Task T48, issue [#109](https://github.com/bjorkgard/destination/issues/109). Branch `feat/turn-engine`.

## ELI5

Four Fevers has rules and a map, but nothing that can play. This step builds the first part of the referee.

The referee can lay out a new match: it shuffles, deals the cards, gives out the roles, puts the first diseases on the map and decides who starts. It then lets the players take turns. On a turn you may do up to four things, and for now each of them is a move: drive or ferry, or one of three kinds of flight. You can also stop early.

The referee knows every move that is allowed, and says no to all others. It also tells what happened, for example "seat 2 went from Göteborg to Reykjavik by sea", so that the board can show a boat later.

If you give it the same secret word twice, you get exactly the same match twice. That makes it possible to test.

Nothing on the screen changes, and nobody can play yet. Diseases do not spread until the next step, T49.

## Before → after

| Before                                       | After                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| The setup is only text in `rules.md`         | `Engine::start()` gives a match that is ready to play, from a number of seats, a difficulty and a seed |
| No code knows what a turn is                 | A turn has up to 4 actions and may be stopped early. Then it is the next seat's turn                   |
| The map knows the links, but nobody can move | Four kinds of movement, and a list of every legal one                                                  |
| No rule number has a test                    | R2.1 to R5.4 are each named by a test                                                                  |
| Four Fevers 1.1.0                            | 1.2.0, still in closed beta and still not playable                                                     |

## Why it matters

Everything that plays the game stands on this: the diseases (T49), the cures (T50), the roles (T51), the bot (T52) and the page (T54, T55). How a position, a move and an event look is decided here, and is cheap to change now and expensive once matches are saved in T54.

## What caused this work

T47, the city network, is merged, so nothing blocks T48. It is the next task of Phase 8 in `TODOS.md`.

## Big decisions

1. **What happens between the last action and the next player.** Rule R4.1 says that a turn also draws two cards and infects cities, and both belong to T49. Pick: in T48 the turn goes straight to the next player, in one method that T49 fills in. The test for R4.1 covers only the actions in T48, and T49 completes it. The other way is to build the draw and the infection now, which would be T49 itself.
2. **Four Fevers gets its own small engine classes, and does not share Destination Göteborg's.** Pick: yes. One game may not depend on another. Moving the shared ones, such as the shuffler of about ten lines, to the platform would change a finished game for no gain. If a third game needs them, that is the time.
3. **The roles are dealt but do nothing yet.** Pick: yes. R3.5 belongs to this task and the abilities to T51.
4. **You cannot fly to the city you are already in.** R5.2 and R5.3 do not say so in words. Pick: refuse it, since it would only waste an action and a card. R5.4 already says "any other city".
5. **You may stop without having done anything.** R4.2 says that a player may stop before all 4 actions are used. Pick: that includes stopping at once.
6. **Version 1.2.0.** Pick: yes. Every change to a game module needs a new version, and this adds without changing a rule.
7. **Bigger outcome (recommended off): the same match for everyone.** Since a seed always gives the same match, a "match of the week" could give every team the same shuffle and compare how they did. It takes a page, a list of results and a seed that nobody can read in advance. It needs nothing from T48 beyond what is planned, so it can wait until the game is released.

## Implementation plan

The game has rules and a map, but no code that can hold or change a match. The one idea is the pattern that Destination Göteborg already uses: a position and an action give a new position and a list of events, with no database, and an action is legal only if it is in the list of legal actions. The parts added are an engine, a position, a few small value types and two test files. Nothing can be deleted.

### Files

All new files are in `app/Games/FourFevers/` unless the path says otherwise.

| File                                                            | Change                                                                                                                                                          |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Engine.php`                                                    | `start(int $seats, Difficulty $difficulty, string $seed)`, `legalActions(GameState $state, int $seat)` and `apply(GameState $state, int $seat, Action $action)` |
| `State/GameState.php`, `State/SeatState.php`                    | The whole match, and one seat: role, city and cards. Read-only, with `with()` and `withSeat()`                                                                  |
| `Actions/Action.php`, `Move.php`, `Pass.php`                    | `Move` has a `MoveKind` and a city. `Pass` ends the actions                                                                                                     |
| `MoveKind.php`                                                  | Enum: drive or ferry, direct flight, charter flight, shuttle flight                                                                                             |
| `Fever.php`, `Role.php`, `Event.php`                            | Enums: the four fevers, the seven roles, the five event cards                                                                                                   |
| `Difficulty.php`                                                | Enum with the number of Epidemic cards: 4, 5 or 6                                                                                                               |
| `Rules.php`                                                     | The numbers: seats, actions, pieces, stations, starting hands, the start city                                                                                   |
| `Shuffler.php`                                                  | The same seed and shuffle number give the same order                                                                                                            |
| `Transition.php`, `GameEvent.php`, `IllegalAction.php`          | A new position with its events, one event, and the refusal                                                                                                      |
| `tests/Unit/Games/FourFevers/StartTest.php`, `MovementTest.php` | See Tests                                                                                                                                                       |
| `FourFevers.php`, `CHANGELOG.md`                                | 1.2.0                                                                                                                                                           |
| `TODOS.md`                                                      | T48 ticked                                                                                                                                                      |
| `graphify-out/`                                                 | Rebuilt with `graphify update .`                                                                                                                                |

`README.md` stays as it is, since it never names a beta game.

### The position

- Cards are plain strings: a city's ID, an event's value or `epidemic`. A card is a city card when the map has a city with that ID. A saved match then needs no translation of cards.
- `GameState` holds the seed, the number of shuffles used, the difficulty, the fever of each region, the seats, the active seat, the actions left, the player deck and discard pile, the infection deck and discard pile, the pieces in each city by fever, the stations, the number of outbreaks and the step of the infection rate. In a deck the next card is first.
- What is left of pieces and stations is counted from the board (`piecesLeft(Fever)`, `stationsLeft()`), so the two can never disagree.
- Reading a position back from storage belongs to T50, which has a test for it as a condition.

### Setup

Each shuffle has its own number, so one never changes another. In order: the fevers of the regions (R3.1), the infection deck (R3.4), the roles (R3.5), the city and event cards (R3.6), and one for each pile with an Epidemic card (R3.7). The state remembers how many were used, and T49 goes on from there.

- **Piles (R3.7):** what is left after the deal is split into 4, 5 or 6 piles. The larger ones are on top. With two players and 4 Epidemic cards that is 45 cards in piles of 12, 11, 11 and 11, before the Epidemic card is shuffled into each.
- **First player (R3.8):** the largest population among all city cards in hand. There is always one: at least six cards are dealt and only five are events.

### A turn

`legalActions()` gives an empty list to a seat that is not active. For the active seat it gives, in this order:

1. Drive or ferry to each linked city.
2. Shuttle flight to each other station, when the pawn stands at one.
3. Direct flight for each city card in hand, except that of the city the pawn is in.
4. Charter flight to every other city, when the hand has the card of the city the pawn is in.
5. Pass.

The same city can be reached in several ways, and each is an action of its own, since the price differs. `apply()` looks the action up in that list and refuses it with `IllegalAction` if it is not there. It then moves the pawn, puts a used card in the player discard pile and takes away one action. After the fourth action, or a pass, the next seat has the turn with 4 actions.

### Events

| Event          | What it says                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `game_started` | Roles, hands, the fever of each region, the nine infected cities with their pieces in order, and who starts                           |
| `pawn_moved`   | Seat, from, to, the kind of move, `link` as `land` or `sea` for drive or ferry and otherwise null, and the card that was used or null |
| `passed`       | Seat, and how many actions were left                                                                                                  |
| `turn_started` | Seat                                                                                                                                  |

All of it is open to everyone (R4.3), so an event has no private part. No event tells the seed or the order of a deck.

### Steps

1. Write `StartTest`, see it fail, then the values, the state and `start()`.
2. Write `MovementTest`, see it fail, then `legalActions()` and `apply()`.
3. Version, changelog, `TODOS.md`, Pint, the code graph.
4. Commit, then `games:sync` on the local database, `games:sync --check`, `games:check-versions` and the whole test suite.

### Failures

| What can fail                                      | What happens                                                                                                                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 or 5 seats                                       | `start()` refuses with a message that says 2 to 4                                                                                                                                                            |
| An action out of turn, or one that is not possible | `IllegalAction` that names the seat. The old position is unchanged, since it is read-only                                                                                                                    |
| A move to a city that does not exist               | The same refusal, since it is not in the list                                                                                                                                                                |
| A card disappears or is doubled                    | The test that plays many random moves counts all cards after each one                                                                                                                                        |
| A later change alters how the shuffles work        | Cards that already lie in order in a saved match are not affected. The next reshuffle after an epidemic (R7.3) would be another one than before. T54 has to know this, and it is written beside the shuffler |

### Tests

Each name begins with its rule number, so that the test in T51 can find it. All use the real map.

`StartTest`:

- R2.1 to R2.5: 48 cities, 59 player cards with 6 Epidemic cards, 48 infection cards, 24 pieces of each fever and 6 stations counted with those on the board, and different roles for two, three and four players. One and five seats are refused.
- R3.1 to R3.3: each region has its own fever everyone and the first station are in Göteborg, and both tracks are at their start.
- R3.4: the nine cards in the discard pile have 3, 3, 3, 2, 2, 2, 1, 1 and 1 pieces of the right fever, and no other city has any.
- R3.5 and R3.6: no role twice, and hands of 4, 3 and 2.
- R3.7: for each number of players and each difficulty, one Epidemic card in each pile, and pile sizes that differ by one at most with the smaller at the bottom.
- R3.8: the first player has the largest population, over many seeds.
- The same seed gives an equal match. Over 30 fixed seeds the roles, the hands, the order of the infection deck and the fevers of the regions each vary, looked at one by one. Comparing whole matches would prove nothing, since the seed is part of the match.

`MovementTest`:

- R4.1: four actions, then the next seat, and after the last seat the first one. R4.2: the same action twice, and a stop after 0, 1 and 3 actions. R4.3: the hands and both discard piles are told to everyone, and no event tells the seed or a deck.
- R5.1: over land, over sea and over the edge of the board, with the right `link`. Refused to a city that is not linked.
- R5.2: the card is used and lies in the discard pile. Refused without the card, and to the own city.
- R5.3: to a city far away, and the card of the city left is used. Refused without that card.
- R5.4: between two stations without a card. Refused when either end has none.
- R5.1 to R5.4 together: with stations in Göteborg and Rotterdam and both city cards in hand, the list has all four ways to Rotterdam. Each is tried from that same position, with the right card used and the right event.
- An action by a seat that is not active is refused.
- 500 random legal actions from one seed, twice: the two matches are equal, and all cards are there after each action.

### Prior art & build-vs-reuse

- **Q1, what exists:** `Engine`, `GameState`, `Transition` and `Shuffler` in `app/Games/DestinationGoteborg/`, with their tests, and `CityMap` from T47. No web search was made: the rules are our own approved document, and the pattern is in this repository.
- **Q2, disposition:** the pattern of Destination Göteborg's engine is `adapt`. Its classes are `skip`, since one game must not depend on another. `CityMap` is `reuse`. A library for state machines is `skip`: a turn is a counter, and a new dependency needs approval.
- **Q3, strongest evidence against:** `Shuffler`, `Transition` and `GameEvent` will be almost the same in two games, so a fault in one must be mended in both. They are about 60 lines together.
- **Q4, what the research changed:**

| Decision                                            | Changed (yes/no) | Origin                   | Note                                                                                             |
| --------------------------------------------------- | ---------------- | ------------------------ | ------------------------------------------------------------------------------------------------ |
| Legal actions are listed, and `apply()` looks there | yes              | internal peer/code audit | `DestinationGoteborg\Engine::apply()` does so, and a bot and the page can then use the same list |
| Events have no private part                         | yes              | internal peer/code audit | R4.3 makes hands open, unlike in Destination Göteborg                                            |
| Storage is left to T50                              | yes              | internal peer/code audit | T50 has "a saved position reads back unchanged" as a condition in `TODOS.md`                     |

External decision shifts: 0

- **Q5, where it stopped:** one pass over this repository, no search. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the rules are approved and the pattern is in this repository.

### Alternatives

- **One class for each kind of move.** Four classes with the same single field. One class with an enum is less code, and the event needs the name of the kind anyway.
- **Move Destination Göteborg's engine classes to the platform and share them.** See decision 2.
- **Separate checks for each action instead of a list.** Faster, but then the page and the bots need a second list that can disagree with the checks. The list has about 60 actions at most.
- **A phase for each part of the turn already now.** There is only one part until T49, so it would be a value that never changes.

### Trade-offs

- About 60 lines look like those in Destination Göteborg.
- Between T48 and T49 a turn is not whole, so a match can go on for ever. Nobody can start one before T54.
- `apply()` makes the whole list to check one action. If T52 is too slow with thousands of matches, that is the first place to look.

### What can't be undone

Nothing: no page, database or saved match uses the engine yet, and the game is in closed beta. The names of cards, roles and events, the way the shuffler works and what the shuffle number means become hard to change once T54 saves matches.

### What's still uncertain

- Whether T49's pauses for events fit the position as it is here. They will add fields, which costs nothing before matches are saved.
- How fast the engine is over thousands of matches. T52 measures it.

## Review record

- F1: fixed: a new test has all four ways to the same city in one position, and tries each of them
- F2: fixed: the seed test looks at roles, hands, infection order and fevers one by one over 30 seeds
- F3: fixed: the promise now covers only cards that already lie in order, and the risk with later reshuffles is noted for T54
