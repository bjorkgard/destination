# T54: a solo match on the server

Task T54, issue [#115](https://github.com/bjorkgard/destination/issues/115). Branch `feat/four-fevers-solo-match`.

## ELI5

The referee for Four Fevers knows every rule, and there is a computer player. But nobody can start a match, and nothing is saved.

After this step you can start a match with one to three bots. The server saves it after every move, so you can close the page and come back.

The bots play by themselves. If you hold an event card that fits, the server stops before each thing a bot does and asks you first. If you hold none, the bots play until it is your turn.

If two moves are sent at once, only one counts. The other gets the new position back.

When the match ends, everyone on the team has won, or everyone has lost, and that is saved for the profile.

There is a start page, but no board yet. The board is the next task, T55.

## Before → after

| Before                                                 | After                                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| A match exists only in tests and in the simulator      | A match is saved, played through the server and can be resumed                |
| Every pause needs someone to say "go on"               | The server passes a pause by itself, unless a person holds an event that fits |
| A bot whose trade is declined would ask again for ever | The "no" is saved, and the bot does something else until the position changes |
| No start page                                          | A start page with bots, bot level and match difficulty, each with its label   |
| No result is stored                                    | Each seat gets won or lost, and the profile and the lobby read it             |

## Why it matters

The board (T55), the profile numbers (T72) and rooms (T57) all need a saved match. The form in which it is saved is cheap to change now and expensive when people have matches running.

## What caused this work

T52 (easy bot) and T53 (shared results) are merged, so nothing blocks T54. It is the next task of Four Fevers in `TODOS.md`.

## Big decisions

1. **The match page is a short status page until T55.** Pick: yes. It says whose turn it is, how the match stands and how it ended, and that the board is not drawn yet. The feature tests play whole matches through the server. The other way is a list of plain move buttons now, which T55 would throw away.
2. **The front page does not link to the start page until T55.** Pick: yes. The front page still says that the game cannot be played yet, and that is true for a tester without a board. The start page is reached by its address, `/games/four-fevers/play`.
3. **A bot's turn stops before every step while you hold an event that fits.** Pick: yes, since R13.1 and R13.3 say so. In 180 trial matches that was 5 to 14 stops in a match on average, and 82 at most. The server only stops and waits. T55 decides how it feels, for example that the page goes on by itself after a moment unless you press "Wait".
4. **Roles are dealt by chance.** Pick: yes, since R3.5 says so. "A role each" in the task is read that way, and the start page says it.
5. **Extra (recommended off): leave a solo match for good.** Destination Göteborg has it. The task does not ask for it, and T57 has leaving. Without it, a match you give up stays among your open matches in the lobby until it is deleted, 7 days after its last move.
6. **Bigger outcome (recommended off): the outbreak of the day.** One start a day that is the same for everyone: same cards, same roles, same order. Each team plays it once and then sees how many teams saved the world. People come back for that every day. It takes a shared seed for each day, a rule of one try each and a page with the day's numbers. It would be a task of its own after T55, and nothing here stands in its way.

## Implementation plan

The engine can play a match, but nothing saves it, and no code decides when the bots go on. The one idea: after each move by the person, the server lets the bots act one step at a time, and stops as soon as the engine says that the person may do something. Everything else follows the shape that Destination Göteborg already has: a state class, an action that locks the match, a resource that lists what is sent, and the same routes. No table, queue, job or dependency is added. Nothing can be deleted.

### What exists and is reused

- The tables `games`, `game_seats` and `game_events`, `GameSeat::ownerColumns()`, `Game::seatOf()`, `Game::botLevels()` and the policy `can:play,game`.
- `IdentifyGuest`, `EnsureHasHandle`, and the limits `throttle:new-games` and `throttle:game-state`.
- The check that the visitor may see a beta game. `GameRegistry::registerRoutes()` puts it on every route.
- `Engine::legalActions()`, `apply()`, `GameState::seatToAct()`, `withoutSecrets()`, `toArray()` and `fromArray()`, `Question::toArray()` and `EasyBot`.
- The lobby finds a running match by the route name `four-fevers.matches.show`. `game:clean` deletes an unfinished match after 7 days.

### Files

Under `app/Games/FourFevers/` unless a path says otherwise. A game may not import from another, so the parts that look like Destination Göteborg's are written here again.

| File                                                                           | What it does                                                                                                                                                                  |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MatchState.php` (new)                                                         | What is saved in `games.state`: the position and the bots' declined questions. `of(Game)` reads it and `put(Game)` writes it                                                  |
| `Actions/CreateSoloMatch.php` (new)                                            | Creates the match, its seats and the first position in one transaction, and lets the bots play up to the first stop                                                           |
| `Actions/PlayAction.php` (new)                                                 | Locks the match, checks the version, applies one move and lets the bots go on                                                                                                 |
| `Actions/RunBots.php` (new)                                                    | See "When the bots stop"                                                                                                                                                      |
| `Actions/SaveMatch.php` (new)                                                  | Stores the position as the next version with its events, sets the status and calls `RecordResults` at the end                                                                 |
| `Actions/RecordResults.php` (new)                                              | `placement` 1 for all after a win and 2 for all after a loss, `score` null, `finished_at`, `left_early`                                                                       |
| `Bots/LevelBots.php` (new)                                                     | The levels the game has a bot for: only easy now                                                                                                                              |
| `Map/WorldMap.php` (new)                                                       | A container attribute that gives `Engine`, `EasyBot` and the simulate command the real map                                                                                    |
| `Engine.php`                                                                   | `#[WorldMap]` on the map, `isSame()` becomes public and static, and `personActions()`: see below                                                                              |
| `CityActions.php`                                                              | Lists the fevers to treat in the fixed order of `Fever::cases()`. See "The same list twice"                                                                                   |
| `Bots/EasyBot.php`, `Console/SimulateMatches.php`                              | Use `#[WorldMap]`                                                                                                                                                             |
| `FourFeversRules.php`                                                          | `recordResults()` calls `RecordResults`. The other two stay empty: a solo match has no clock, and a new owner of the seat changes nothing in a match that waits for that seat |
| `Http/Middleware/EnsureOwnMatch.php` (new)                                     | A match of another game is missing here. Implements `ChecksOwnMatch`                                                                                                          |
| `Http/Requests/StoreMatchRequest.php`, `StoreActionRequest.php` (new)          | See "Requests"                                                                                                                                                                |
| `Http/Controllers/MatchController.php` (new)                                   | `create`, `store`, `show`                                                                                                                                                     |
| `Http/Controllers/MatchStateController.php`, `MatchActionController.php` (new) | The position as JSON, and one move                                                                                                                                            |
| `Http/Resources/MatchResource.php` (new)                                       | See "What the page gets"                                                                                                                                                      |
| `routes.php`                                                                   | `play.create`, `play.store`, `matches.show`, `matches.state.show`, `matches.actions.store`, with the same middleware as Destination Göteborg's                                |
| `resources/js/games/four-fevers/pages/play.tsx` (new)                          | The start page                                                                                                                                                                |
| `resources/js/games/four-fevers/pages/match.tsx` (new)                         | The status page                                                                                                                                                               |
| `lang/sv.json`                                                                 | Swedish for each new text                                                                                                                                                     |
| `tests/Fixtures/Games/FourFevers/PublicFourFevers.php` (new)                   | The game as released, so that tests can play as a guest                                                                                                                       |
| `tests/Feature/Games/FourFevers/PlaysMatches.php` (new)                        | Helpers: start, send, play to the end, and store a position set up by hand                                                                                                    |
| `tests/Feature/Games/FourFevers/`, `tests/Unit/Games/FourFevers/`              | See Tests                                                                                                                                                                     |
| `FourFevers.php`, `CHANGELOG.md`                                               | 1.7.0. The description stays, since T55 writes the new one                                                                                                                    |
| `docs/simulation.md`                                                           | Run again and updated if the numbers change, since the bot draws by chance from a list whose order is new                                                                     |
| `docs/adding-a-game.md`, `TODOS.md`, `graphify-out/`                           | One line on solo matches that stop at pauses, T54 ticked, and the code graph rebuilt                                                                                          |

`README.md` stays as it is, since it never names a beta game.

### When the bots stop

`RunBots` repeats this until it stops:

1. The match is over: stop.
2. `seatToAct()` is the person: stop.
3. The person has a legal action, which on another seat's turn can only be an event: stop. When the person has just said "go on", this check is skipped once.
4. Otherwise the bot in `seatToAct()` takes one action. It gets the position without secrets, its legal actions without those that were declined, and a new random generator that never comes from the match's seed.

The engine already lists no events while a question, a Forecast or a hand over the limit waits, and only Resilient Population between Infect and Intensify. So the rule needs no list of pauses of its own.

`Engine::personActions($state, $seat)` is `legalActions()`, plus one `GoOn` at the end when the list has events and another seat is to act. That `GoOn` is not applied to the position. `PlayAction` sees that it came from a seat that is not to act, and starts `RunBots` with the check skipped once. So the page has one list with one way to answer, and "go on" is protected by the version as every move is: a double press passes one pause, not two.

### The same list twice

A move is a place in a list, so the list must be the same when the page gets it and when the move comes back. MySQL stores a JSON object with its keys in an order of its own. Today the fevers to treat are listed in the order of the keys in `pieces`. So the page could be told "0 is Static, 1 is Moss" and the next request could read it the other way round, and treat the wrong fever. The list gets a fixed order. The other lists come from JSON lists or from the map, which keep theirs.

### The first save

`games` needs a `map_version`, and the map of Four Fevers has none. It gets the constant `WorldMap::VERSION`, 1, to be raised when the cities or links change. The match also gets the game's key, the manifest's version as `board_game_version`, and a seed from `random_bytes()`. `game_events` has a public and a private part. All that happens in Four Fevers is open, so the data goes in `public`, and `private` is an empty list.

### A declined trade

A bot that hears "no" stands in the same position as before it asked. `MatchState` keeps the declined questions. They are left out of that seat's legal actions, compared with `Engine::isSame()`, since a loose comparison would mix up the own pawn (null) and seat 0. A question asked or declined keeps the list, and any other action empties it. They are saved, because the match can stop at a pause between the "no" and the bot's next step.

### Requests

- **Start:** `bots`, a list of 1 to 3 levels from `LevelBots::levels()`, and `difficulty`, one of the three. They are two fields and are never mixed.
- **Move:** `version` and `action`, the place in the list that the page got. For the order of a Forecast also `cards`, the cards that are shown in the chosen order: six, or all that are left if there are fewer (R12.5).
- An old version answers 409 with the position as it is now. A place outside the list, or cards that are not exactly those shown, answers 422. Neither changes anything.

A waiting Forecast has 720 legal orders, 73 KB as JSON (measured). The page gets one entry, `order_forecast`, and the shown cards are in the position. The server makes the action from `cards`, and the engine checks it against its own list.

### What the page gets

Only fields that are listed in `MatchResource`: the match's id, version, status and difficulty, the person's seat, the seats (name, avatar, bot level, role, city, cards, stored event), whose turn it is, the phase, actions left, pieces, fevers, cured fevers, stations, outbreaks, the step and rate of infection, both discard piles, how many cards are left in each deck, quiet nights, the question that waits, the cards of a waiting Forecast, the loss, the legal actions, and the events after the version in `since`, or else after the person's own last move. Never the seed, the shuffle count or a deck. It reads from `withoutSecrets()`, so a field that is added by mistake still holds no order.

### The pages

**Start page.** `CardPage` with three choices, each a group with its own heading:

- "Number of teammates": 1, 2 or 3. All are bots. 2 is chosen.
- "Bot level": "How well your teammates play." Only "Easy" exists, so it is written as text and not as a choice with one option.
- "Match difficulty": "How many Epidemic cards are in the deck." Introductory 4, Standard 5, Heroic 6. Introductory is chosen.

Below: "Roles are dealt by chance", and "Start game". While it starts, the button is busy and the choices are locked. A failed start shows `StartErrorBanner` and keeps the choices. The groups are the platform's `ToggleGroup`, 44 px high, and work with the keyboard.

**Status page.** Whose turn it is, cures found, outbreaks, player cards left, and "The board is not drawn yet". A finished match says whether the team won or lost, and why. A link goes back to the lobby.

### Steps

Tests first in each step: see them fail, then write the code.

1. `WorldMap`, `Engine::personActions()` and `MatchState`.
2. `RunBots` with its stops and the declined trade.
3. Create, save and store results.
4. Routes, requests, the resource, the guard for other games' matches and the move.
5. The two pages and their Swedish.
6. Version, changelog, documents, Pint and the code graph.
7. `games:sync` on the local database, `games:check-versions` after the commit, PHPStan, the JavaScript checks and the whole test suite. Look at both pages in a browser, on a computer and at 375 px.

### Failures

| What can fail                              | What happens                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Two moves at once, or a double press       | The match is locked. The first counts, and the second has an old version: 409 with the new position    |
| A bot throws in the middle of its turn     | The transaction is undone. The match is as before the person's move, which can be sent again           |
| The answer never reaches the browser       | The match is saved. The page fetches the position, and a resent move gets 409                          |
| A person declines a bot's trade            | The bot does something else, also if the match stops at a pause in between                             |
| A stranger, or a match of another game     | 404, the same as for an unknown address                                                                |
| A tester loses beta access during a match  | 404 on every route, and the match is not listed in the lobby. It is deleted 7 days after its last move |
| A guest makes an account during a match    | The seat is attached as in other games, and the match goes on                                          |
| The shuffler or a saved name changes later | Matches in play could change or fail to load. The test of a saved position fails first                 |
| Results are missing after a failed deploy  | `game:clean` calls `recordResults()`, which gives the same result                                      |

### Tests

Feature tests go through the routes. "Set up by hand" means a stored match with a position from `MatchFixture`.

- **A whole match** as a guest, with one and three bots, and as a signed-in player with two. Each request sends a legal move until the match is over. The versions rise by one, the events are in order without gaps, and each seat has the right result.
- **Win and loss**, each set up by hand one move from the end: `placement` 1 or 2 for every seat and `score` null, and the profile counts the win.
- **Resilient Population between Infect and Intensify in a bot's turn**: a bot draws an Epidemic. The person gets only that event and "go on", removes the city that was just infected, and goes on. After the reshuffle the card is in no pile.
- **Stops:** with an event, before each step of a bot's turn. "Go on" passes one. Without an event, none until the person's turn.
- **A declined trade:** a bot asks, the person says no, and the bot does not ask the same again. The same with a pause and a new request in between. After the position changed it may ask again.
- **Forecast:** one entry and six cards. A right order is laid. Five cards of six, a wrong card, a card twice or no cards give 422. With three cards left in the deck, an order of three is laid.
- **Old version:** 409 with the position now, and nothing changed. "Go on" sent twice passes one pause.
- **Two at once:** two processes send a move to one match on MySQL, as in `SimultaneousMovesTest`. Exactly one is played.
- **A failing bot** leaves the match, its version and its events as they were.
- **Who may:** a stranger, a match of another game, a guest and a user without beta access while the game is in beta, and a tester who loses access. All get 404. A player reaches the match from another browser.
- **Secrets:** the page data and the JSON hold neither the seed nor a deck.
- **Resume:** the lobby lists the match with its address, and the position is the same after a new visit.
- **Start:** 0 and 4 bots, a level without a bot, no difficulty and an unknown one are refused. Level and difficulty are stored each in its place.
- **Saved form:** `MatchState` reads back what it wrote, with a declined question. One match saved by 1.7.0, just before a reshuffle, is kept as a file and never made again. It must load, and the infection cards after the reshuffle must be exactly those written beside it. That fails if a name in the saved form or the shuffler changes.
- **The same list twice:** a city gets a second fever during a request. The place of each treatment in that answer, sent without fetching again, takes away a piece of the right fever. It runs on MySQL in CI, and a unit test with the keys in both orders runs everywhere.
- **The first save:** key, game version, map version, seats, seed, and the event `game_started` with its data in `public`.

### Prior art & build-vs-reuse

- **Q1, what exists:** Destination Göteborg's solo match in this repository has the same needs except the stops. Laravel has row locks, transactions and contextual attributes, and all are in use or in the installed version (13.48).
- **Q2:** adapt Destination Göteborg's shape, reuse all platform parts, and build only `RunBots` and the declined list. No outside package was considered: the rules of when to stop are this game's own.
- **Q3, strongest evidence against:** the third copy of `EnsureOwnMatch` and `PlayAction` would be one too many. This is the second, and `TODOS.md` (T57) already asks when to move shared parts to the platform.
- **Q4, what the research changed:**

| Decision                        | Changed (yes/no) | Origin                   | Note                                                  |
| ------------------------------- | ---------------- | ------------------------ | ----------------------------------------------------- |
| No queue for the bots           | no               | internal peer/code audit | Unchanged (justified): a bot step took at most 2.5 ms |
| A Forecast is sent as six cards | yes              | internal peer/code audit | 720 orders are 73 KB                                  |
| The declined trade is saved     | yes              | internal peer/code audit | A match can stop between the "no" and the next step   |

External decision shifts: 0

- **Q5, where it stopped:** one pass, no outside calls. Measured with the engine and bot of 1.6.0: 180 matches, 60 each with 2, 3 and 4 seats, where the bot also played the person's seat. 45 to 74 requests in a match on average, and a saved position of at most 2.6 KB. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because every part has a working model in this repository.

### Alternatives

- **Play all bot moves in one go,** as Destination Göteborg does. Then a person could never play an event in a bot's turn, against R13.3.
- **One request for each bot step, always.** The simplest server, but the page would have to ask 5 to 10 times in each bot turn even when the person has nothing to decide.
- **A job for each bot step,** as in rooms. A solo match would then need a queue worker and live updates. T57 may need it for rooms.
- **Say "go on" at a route of its own.** One more route and controller, with a version check of its own, for what is one more entry in the list.
- **Send the move itself instead of its place in the list.** Easier to read in a log, but needs a parser and validation for each of the 12 kinds of action. Only the Forecast needs it.
- **Work out the declined trades from the saved events.** No extra field, but it depends on reading the history backwards correctly.
- **Bind the map in `AppServiceProvider`,** as for Destination Göteborg. Platform code should not import a game, and that line is on the list of exceptions to remove.

### Trade-offs

- About 200 lines look like Destination Göteborg's. T57 decides what is truly shared, with both games to look at.
- A person with an event in hand sends many small "go on" requests in a match.
- The map file is read a few times in a request instead of once. It is small.
- The list of moves can hold a few hundred entries, about 25 KB (an estimate), when an Operations Expert holds many cards.

### What can't be undone

No table changes, no message is sent, and only beta testers can start a match. After a revert three things remain:

- **Results of finished matches.** They still count in the profile and the lobby for those who may see Four Fevers. If a faulty version stored wrong results, the matches are found by `board_game_version` and their results are put right separately.
- **Matches in play.** They are no longer listed, and are deleted 7 days after their last move.
- **Version 1.7.0 in the game catalog.** `games:sync` refuses an older one: run `php artisan games:sync --allow-downgrade` and then `php artisan games:sync --check`.

### What's still uncertain

- Whether the many stops in a bot's turn feel right. That is first felt in T55.
- Whether an easy team is fun to play with. In the simulator a team of only easy bots won 0% to 13% of its matches, depending on seats and difficulty.
- Whether the saved form fits rooms. T57 may need to add who has pressed "Wait". A new field with a default value does not break matches in play.

## Review record

Read once by gpt-6.3-astra on 2026-12-28.

- F1: fixed: treatments are listed in a fixed order, with a test that sends the place from the answer on MySQL
- F2: fixed: "The first save" names the map version, key, game version and how events are stored, with a test
- F3: fixed: a match saved by 1.7.0 is kept as a file, and its next infection cards are checked
- F4: fixed: the section on what can't be undone says that finished results still count and how to put them right
- F5: fixed: an order is checked against the cards that are shown, up to six, with a test for three
