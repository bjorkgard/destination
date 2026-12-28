# T52: an easy bot and a match simulator

Task T52, issue [#113](https://github.com/bjorkgard/destination/issues/113). Branch `feat/four-fevers-easy-bot`.

## ELI5

The referee for Four Fevers knows every rule, but nobody has ever played a whole match with it on purpose.

This step adds the first computer player. It is easy: it treats sick cities, finds a cure when it can, and does not plan with its team.

It only sees what a person at the table sees. It never knows the order of a deck.

A command then lets teams of this bot play thousands of matches. After every move it checks that no card or piece has been lost or doubled.

At the end it prints how often the team won, why it lost, how long the matches were and how teams with each role did.

The bot will lose nearly always. That is expected from an easy bot, and the numbers do not say that the map is bad.

Nothing on the screen changes, and nobody can play yet.

## Before → after

| Before                                                            | After                                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------- |
| No computer player                                                | An easy bot that can hold any seat and any role                           |
| 20 random matches are checked in a test, and all are lost         | 3,000 matches are checked after every move, and some are won              |
| "The infection deck never runs out" is worked out on paper        | It is also checked in every match                                         |
| Nobody knows how our map plays or how fast the engine is          | A table for 4, 5 and 6 Epidemic cards, saved in the game's `docs/` folder |
| Code that gets a position also gets the seed and the decks' order | A position can be asked for without its secrets                           |

## Why it matters

Solo matches (T54) cannot start without a bot, and the normal (T58) and hard (T60) bots are measured against this one. A mistake in the rules is cheap to fix now and expensive once matches are saved in T54.

## What caused this work

The plan for Four Fevers puts a bot and a simulator right after the rules engine. T51, which blocked it, was merged on 2026-12-28.

## Big decisions

1. **The easy bot stays simple, although it wins only a few matches in a hundred.** Pick: yes. A throwaway prototype won 0.5 to 2.3% of 600 matches at each difficulty. Two smarter versions reached 3.5% at best. Real improvement needs planning with the team, which is T58.
2. **The table also shows cures found per match.** Pick: yes. With so few wins, the win rate hardly tells two roles or difficulties apart. The prototype found 1.3, 0.9 and 0.6 cures per match for 4, 5 and 6 Epidemic cards, which does.
3. **The bot gets the position without its secrets, not a new class for what a seat sees.** Pick: yes. All hands are open (R4.3), so every seat sees the same. Only the seed and the order of the decks are hidden. The bot can then ask the engine's `Roles` how many cards a cure costs, which it must, since a test forbids other files to name a role.
4. **The easy bot plays events only when the match waits for it.** Pick: yes. The rules allow an event on anyone's turn, but good timing there is for a better bot. The engine's own tests cover it already.
5. **The command is `four-fevers:simulate`.** Pick: yes. `game:simulate` belongs to Destination Göteborg, and names are shared by the whole app.
6. **The full run is done by hand, and the test suite plays a small one.** Pick: yes. 3,000 matches take about half a minute, too long for every test run.
7. **No link on the map is changed here.** Pick: yes. The results go to you. An easy bot is weak evidence about a map, so wait for T58 before judging it.
8. **Version 1.6.0.** Pick: yes. It adds to the game without changing a rule.
9. **Extra (recommended off): count outbreaks for each city.** It would show which links make a city dangerous, for about 25 more lines. It is more telling with the normal bot.
10. **Bigger outcome (recommended off): let the simulator compare two teams on the same shuffles.** That is how T58 and T60 are judged. It takes a second bot to be of any use, so it belongs in T58. Every seat here has the same bot, so T58 can run each team by itself with the same seed.
11. **Extra (recommended off): a line under T54 in `TODOS.md` about a declined trade.** A person who says no to a bot's trade leaves the position as it was, so the bot would ask again forever. T54 must leave out the declined action until the position changes. The comment on the `Bot` interface says so in any case.

## Implementation plan

The engine can list and carry out every action, but nothing chooses one and nothing plays a match outside the tests. The one idea: a bot is a function from a position without secrets and its legal actions to one of those actions, and the simulator is a loop around the engine that asks the right seat. Destination Göteborg has the same parts, and this follows their shape. New parts are a bot, a simulator, a report, a position check and a command. Nothing can be deleted.

### Files

Under `app/Games/FourFevers/` unless a path says otherwise.

| File                                                                        | Change                                                                                                                                                                                     |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Bots/Bot.php` (new)                                                        | `choose(GameState $seen, int $seat, array $legalActions, Randomizer $random): Action`. Its comment says that the caller leaves out an action that was declined, until the position changes |
| `Bots/EasyBot.php` (new)                                                    | See "What the bot does"                                                                                                                                                                    |
| `Simulation/Simulator.php` (new)                                            | `run(int $matches, Difficulty $difficulty, Bot $bot, string $seed): SimulationReport`. All seats use the same bot                                                                          |
| `Simulation/SimulatedMatch.php` (new)                                       | Roles by seat, the loss or null, turns, cures                                                                                                                                              |
| `Simulation/SimulationReport.php` (new)                                     | The measures, and why a match failed, by its seed                                                                                                                                          |
| `Simulation/PositionCheck.php` (new)                                        | Follows one match. Throws when a position breaks the rules. Remembers the cards that left by the rules                                                                                     |
| `Console/SimulateMatches.php` (new)                                         | `four-fevers:simulate {--matches=1000} {--seed=1}`. Found by itself, as every `Games/*/Console`                                                                                            |
| `State/GameState.php`                                                       | `seatToAct()` and `withoutSecrets()`                                                                                                                                                       |
| `Map/CityMap.php`                                                           | `distancesFrom(string $id)`: the number of links to every city                                                                                                                             |
| `docs/simulation.md` (new)                                                  | The results, the command, the seed, the commit and how to read them                                                                                                                        |
| `FourFevers.php`, `CHANGELOG.md`                                            | 1.6.0                                                                                                                                                                                      |
| `tests/Unit/Games/FourFevers/EasyBotTest.php` (new)                         | See Tests                                                                                                                                                                                  |
| `tests/Feature/Games/FourFevers/SimulateMatchesTest.php` (new)              | See Tests                                                                                                                                                                                  |
| `tests/Unit/Games/FourFevers/CityMapTest.php`, `StateSerializationTest.php` | Tests for the three new methods                                                                                                                                                            |
| `docs/adding-a-game.md`                                                     | A row in the command table                                                                                                                                                                 |
| `TODOS.md`, `graphify-out/`                                                 | T52 ticked, and the code graph rebuilt                                                                                                                                                     |

`README.md` stays as it is, since it never names a beta game. No rule changes in `docs/rules.md`.

### What a player may see

`withoutSecrets()` returns the same position with an empty seed and both decks sorted by name. Players can count the cards in a deck and know which are left, so sorting hides only the order. While a Forecast waits for its order, its six cards stay on top, since everyone sees them (R12.5).

### Who acts

`seatToAct()` returns the asked seat, the seat with a Forecast, the seat over the hand limit, or the active seat, in the order that `Engine::legalActions()` uses. T54 needs the same answer. `legalActions()` itself is not changed.

### What the bot does

The first that fits decides. Equally good choices are drawn by chance.

1. **Asked:** yes (R13.4).
2. **Forecast:** the cities with the fewest pieces first.
3. **Over the hand limit:** play an event if one of the uses below fits, or else discard. First an event, then a card of a cured fever, then one of the colour it has fewest of.
4. **At a pause:** One Quiet Night or Forecast before the infection step, Resilient Population for the city with the most pieces, or else go on.
5. **In its actions:**
    1. Find a cure.
    2. With the cards for a cure in hand: Airlift itself to a station, or move towards the nearest one. It stops only to treat a city with 3 pieces.
    3. Treat a fever with 2 or 3 pieces here.
    4. Share a card if the receiver then has more of that colour than the giver had, and room for it.
    5. Build a station if the nearest is 3 or more links away and one is left. The same goes for Government Grant.
    6. Treat a single piece.
    7. Drive, ferry or shuttle towards the city that is worst off for its distance.
    8. Pass.

It never uses flights that cost a card, other players' pawns, the Operations Expert's flight or the Contingency Planner's role card. The results say so, since those roles then look weaker than they are.

### What is checked after every move

The start position is checked too, and so is the last one of the match.

- Each city card and each event is in exactly one place: the deck, the discard pile, a hand or a role card. The only event that may be gone is one that the engine said left the match (`leftMatch` in `event_played`).
- Each infection card is in the deck or its discard pile. The only ones that may be gone are those named in `infection_card_removed`.
- The infection deck is never empty, not even for a moment before a reshuffle.
- The Epidemic cards left in the deck, those waiting and those carried out add up to 4, 5 or 6.
- At most 3 pieces of a fever in a city, 24 on the board, and never a negative number.
- 1 to 6 stations, all in different cities.
- 8 outbreaks only in a lost match, and never more.
- No fever is cured twice. A won match has all four cures and no loss.

A match that breaks one of these is a failure. It counts in no rate.

### What the command prints

One table with a column for each of 4, 5 and 6 Epidemic cards: win rate, win rate with 2, 3 and 4 seats, share of matches lost to outbreaks, pieces and player cards, turns per match, cures per match, and the win rate of teams with each role. The matches take turns having 2, 3 and 4 seats. `--matches` is for each difficulty, and all three use the same seeds. It exits 1 if a match failed, and prints its seed.

### Steps

Tests first in each step: see them fail, then write the code.

1. `distancesFrom()`, `seatToAct()` and `withoutSecrets()`.
2. The bot, one priority at a time.
3. The position check and the simulator.
4. The report and the command.
5. Run `php artisan four-fevers:simulate --matches=1000 --seed=1`, and write `docs/simulation.md` from its output.
6. Version, changelog, `docs/adding-a-game.md`, `TODOS.md`, Pint and the code graph.
7. `games:sync` on the local database, `games:sync --check`, `games:check-versions` after the commit, PHPStan and the whole test suite.

### Failures

| What can fail                              | What happens                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| The bot picks an action that is not legal  | The engine refuses it. The match is reported with its seed, and the others go on                          |
| The infection deck is empty                | The position check throws as soon as it is, and does not wait for the next draw. Reported in the same way |
| A card is lost or doubled                  | The position check throws and says which rule. Reported in the same way                                   |
| A match never ends                         | It stops after 2,000 actions and is reported as stuck. The prototype needed about 180                     |
| `--matches` is not a positive whole number | An error that says what is allowed, and exit code 2                                                       |
| A person declines a bot's trade            | Cannot happen here, since bots always say yes. T54 must leave out the declined action                     |
| Few wins make the role numbers uncertain   | The results give the number of matches behind each rate, and say that small gaps are chance               |

### Tests

- **Secrets:** two positions that differ only in seed and deck order look the same without secrets. A waiting Forecast keeps its six cards.
- **Who acts:** each of the four cases, and that this seat always has a legal action in the random matches.
- **Distances:** a few known cities, and every city can be reached.
- **Bot:** one position for each numbered choice above, also at its limit: no share to a full hand, no station when all six are out. The same position and seed give the same choice.
- **After a no:** without the declined trade among its legal actions, the bot chooses something else.
- **Position check:** one broken position for each line of the list is refused. Among them are a city card, an event and an infection card that vanish without a reason, a last infection card that is turned just before a reshuffle or the end, and a win with the same cure twice. A second Resilient Population, played from the role card, is accepted.
- **Simulator:** 30 matches at each difficulty finish without a failure. The same seed gives the same report, and another seed another one. A cheating bot, a stuck match and a broken position are reported with their seed and left out of the rates.
- **A wild bot:** 60 matches with a bot in the test that takes any kind of legal action, so the position check also meets the actions that the easy bot never takes.
- **Report:** each measure on matches written by hand, also with no matches at all.
- **Command:** prints the table and exits 0, exits 1 with the seed after a failure, and refuses a bad number.

### Prior art & build-vs-reuse

- **Q1, what exists:** Destination Göteborg has a bot interface, a simulator, a report and a command. `MatchFixture` plays random matches in the tests. No outside source was looked up.
- **Q2, disposition:** Destination Göteborg's parts: adapt. One game may not import from another, and their measures (points, trips, placements) mean nothing in a co-op game. `MatchFixture`: keep for the tests.
- **Q3, strongest evidence against:** two games now have a similar simulator. The shared part is a loop of about 20 lines around two different engines, too little for a platform class.
- **Q4, what the research changed:**

| Decision                     | Changed (yes/no) | Origin                   | Note                                                       |
| ---------------------------- | ---------------- | ------------------------ | ---------------------------------------------------------- |
| How a bot sees the position  | yes              | internal peer/code audit | The test that forbids role names rules out a separate view |
| Cures per match in the table | yes              | internal peer/code audit | The prototype wins too seldom for the win rate alone       |
| Speeding up the engine       | yes              | internal peer/code audit | Dropped. About 100 matches a second is enough              |

External decision shifts: 0

- **Q5, where it stopped:** one pass, inside this repository. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the engine is our own and the pattern exists here.

### Alternatives

- **A class of its own for what a seat sees, as in Destination Göteborg.** There each hand is secret. Here it would copy nearly every field of the position.
- **A purely random bot.** Less code, but no fun as a partner, and it never wins. The issue asks for sensible moves.
- **A stronger easy bot.** Tried in the prototype: direct flights and meeting to share cards took it from 2.3% to 3.5% at the lowest difficulty. Not worth the code.
- **Listing fewer actions to make the engine faster.** T48 and T51 left the question to this task. The prototype played 600 matches in 5 to 8 seconds, so nothing is needed.

### Trade-offs

- The bot loses at least 95 matches in 100. A person with easy bots as partners must carry the team.
- The win rate of a role shows how this bot plays it, not how good the role is.
- The position check costs a little time for every move. It is only used in the simulator.

### What can't be undone

Nothing: the matches are played in memory, nothing is sent, and no page shows the bot. A revert needs one more step. `games:sync` has then stored version 1.6.0 in the game catalog, and refuses an older one. Run `php artisan games:sync --allow-downgrade` and then `php artisan games:sync --check`.

### What's still uncertain

- The final numbers. Those above are from a prototype of 600 matches that lacked Airlift and Government Grant.
- Whether our map is good to play on. This bot is too weak to tell.
- Whether the easy bot is pleasant company. That is first felt in T55.

## Review record

Read once by gpt-6.3-astra on 2026-12-28.

- F1: fixed: the position check refuses an empty infection deck after every move, the last one included
- F2: fixed: the check follows each match, and a card may be gone only if the engine said that it left
- F3: fixed: a cure found twice, or a win without four different cures, is a failure and counts in no rate
- F4: fixed: the `Bot` interface says that the caller leaves out a declined action, with a test. A line under T54 is choice 11
- F5: fixed: one bot for all seats, and T58 runs each team by itself with the same seed
- F6: fixed: the plan says how to take the game catalog back after a revert
