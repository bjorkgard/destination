# A hard bot for Four Fevers

Task T60, issue [#121](https://github.com/bjorkgard/destination/issues/121). Branch `feat/four-fevers-hard-bot`.

## ELI5

Four Fevers has easy and normal bots. This adds a hard one, which is a stronger partner.

The normal bot thinks about one action at a time. The hard bot thinks through the rest of its turn, up to four actions, and takes the first step of the best plan. After each step it thinks again.

It also remembers something that every player at a real table knows. After an epidemic, the cities that were just hit go back on top of the deck, so they will soon be hit again. Today the game shuffles that knowledge away before a bot looks. The bot still never learns the order of the cards.

I tried it in a throwaway copy. Hard teams won about 41 of 100 matches at the lowest difficulty, against 30 for normal teams on the same shuffles. A turn took no longer than a normal bot's longest one.

## Before → after

| Where                                 | Before                            | After                                                     |
| ------------------------------------- | --------------------------------- | --------------------------------------------------------- |
| Bot levels in a solo match and a room | Easy, normal                      | Easy, normal, hard. Normal is still chosen from the start |
| How far a bot looks                   | One action                        | Hard: the rest of its turn                                |
| What bots know of the infection deck  | Which cards are in it             | Also which of them an epidemic or a Forecast put on top   |
| Easy and normal bots                  | As they are                       | They choose exactly the same                              |
| A bot that takes over for a person    | Normal                            | Normal                                                    |
| A saved match                         | Has no memory of what lies on top | Has it. Matches saved before still work                   |

## Why it matters

The hard bot is the last of the better bots in Phase 9. It gives people who find the normal bot too weak a better partner, above all when they play alone.

## What caused this work

T60 in `TODOS.md`. You decided that hard means a more skilled bot, so in this game a stronger partner, and that how hard the match is stays a separate choice. T58 and T59, which blocked it, are done.

## Big decisions

1. **Remember what an epidemic puts on top.** Pick: yes. The saved match gets a small list that says how many cards lie in each known layer on top of the infection deck. Players may know it, since the discard pile is open and they see it go back on top. In the trial it raised the wins at the highest difficulty from 10.0% to 15.3% of 150 matches, and changed nothing at the middle one. The other way is to plan the turn only. That saves nothing new, but the lead at the highest difficulty is then so small that the goal may be missed.
2. **How the bot's time is limited.** Pick: it may look at no more than 600 positions for each action, and then takes the best plan so far. The longest turn went from 1.45 s to 0.78 s, with as many wins within chance. The other way is a clock. It adapts to a slow server, but the same seed would then play different matches, and no result could be checked again.
3. **Who takes over for a person who is away.** Pick: still normal. The other way is hard, which is a better stand-in. But it would change matches where nobody chose a hard bot.
4. **Bigger outcome (recommended off): a bot that plans with the whole team over several turns.** Hard teams still lose more than half of their matches at the lowest difficulty, mostly because the cards run out, and four seats are hardest. A bot that agrees on who collects which colour, and where to meet, could change that. It takes a new way of planning, weeks of trials, and more computer time for each turn. It would be a task of its own.

## Implementation plan

The normal bot tries each action and scores the position after it. It misses plans whose first step gains nothing, and it cannot tell a card that will come soon from one at the bottom. The one idea is to keep that score and search through whole turns with it: after each action only the three best positions are followed further. Added: one bot, one class for the shared score, one field in the saved position, and one way to carry out an action without checking it again. Nothing about how easy and normal bots choose changes. The only thing deleted is the score inside `NormalBot`, which moves.

### Day one

The first build is this branch, run locally. After the merge and a deploy it is on the site, for people with beta access.

| Action                                            | Frequency                       | Source | Feature                 | Route                                            | First build | Check                                                                                     |
| ------------------------------------------------- | ------------------------------- | ------ | ----------------------- | ------------------------------------------------ | ----------- | ----------------------------------------------------------------------------------------- |
| Start a solo match with hard teammates            | Every solo match                | T60    | The choice of bot level | `/games/four-fevers`, then a new match with bots | This branch | Hard can be chosen, normal is chosen from the start, and the match begins with that level |
| See a teammate carry out a plan over a whole turn | Every turn of a hard bot        | T60    | The hard bot            | The same match                                   | This branch | The steps of the turn belong together, and each reason is true for the plan               |
| Say no to a hard teammate                         | Some matches                    | T60    | Who has said no         | The same match                                   | This branch | It asks nothing more and does not walk back during the turn                               |
| Add a hard bot to a room                          | Every room with bots            | T60    | A third button          | A new room with friends                          | This branch | The seat shows "Hard bot"                                                                 |
| Compare hard with normal                          | When the bot or the map changes | T60    | The simulator           | `php artisan four-fevers:simulate --level=hard`  | This branch | Hard teams win more than normal ones on the same seed, and no turn takes a second         |

### Files

Under `app/Games/FourFevers/` unless a path says otherwise.

| File                                                          | Change                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Bots/TeamScore.php` (new)                                    | The score and its numbers, moved from `NormalBot` as they are, and which part grew most (`biggestGain()`). How much a city's infection card matters, and between whom a meeting counts, can be passed in. The events get a case of their own in the reason |
| `Bots/TeamActions.php` (new)                                  | What the normal and the hard bot share about actions: which ones are weighed, and the reasons that do not come from the score                                                                                                                              |
| `Bots/NormalBot.php`                                          | Uses `TeamScore`. Chooses as before                                                                                                                                                                                                                        |
| `Bots/HardBot.php` (new)                                      | See "How it chooses"                                                                                                                                                                                                                                       |
| `Bots/Bot.php`, `EasyBot`, `NormalBot`                        | `choose()` gets a last argument, `array $refusingSeats = []`: who has said no to this seat this turn. The small bots in the tests get it too                                                                                                               |
| `Bots/LevelBots.php`                                          | The level hard. `TAKEOVER` stays normal                                                                                                                                                                                                                    |
| `State/GameState.php`                                         | `knownLayers`, a list of numbers, `[]` when it is missing. `withoutSecrets()` sorts within each layer instead of the whole deck, and the cards below them as one group                                                                                     |
| `Engine.php`                                                  | Intensify puts a layer on top. New `outcomeOf()`: the position after an action from the engine's own list, with a yes to any question. It skips the search for the action                                                                                  |
| `Spread.php`, `EventCards.php`                                | A turned card leaves the top layer. An ordered Forecast makes six layers of one card each                                                                                                                                                                  |
| `Simulation/PositionCheck.php`                                | The layers never hold more cards than the deck, and each holds the cards that were put there                                                                                                                                                               |
| `MatchState.php`, `Actions/RunBots.php`                       | Pass on who has said no                                                                                                                                                                                                                                    |
| `resources/js/games/four-fevers/lib/bot-levels.ts`            | `'hard'`, which gives the choice in a solo match                                                                                                                                                                                                           |
| `resources/js/games/four-fevers/components/rooms/lobby.tsx`   | A third button, "Add hard bot"                                                                                                                                                                                                                             |
| `lang/sv.json`                                                | "Add hard bot" is "Lägg till svår dator"                                                                                                                                                                                                                   |
| `Simulation/Simulator.php`, `Console/SimulateMatches.php`     | The longest turn in processor time as well as by the clock                                                                                                                                                                                                 |
| `docs/simulation.md`, `docs/table-design.md`                  | The new runs, and the third button where the room is described                                                                                                                                                                                             |
| `docs/adding-a-game.md`                                       | The command table names the level hard                                                                                                                                                                                                                     |
| `FourFevers.php`, `CHANGELOG.md`, `TODOS.md`, `graphify-out/` | 1.17.0, T60 ticked, and the code graph rebuilt                                                                                                                                                                                                             |

`AddBot`, the request classes and the simulator's `--level` follow `LevelBots::levels()`, so they need no change. `README.md` stays, since it never names a beta game.

### How it chooses

1. **A question, a Forecast to order, or a pause:** as the easy bot, like the normal one.
2. **A hand over the limit:** tries each way out and takes the best, like the normal bot, with its own view of the deck.
3. **Its actions:** it tries each one, scores the positions, and goes on from the three best, until no action is left. A position that it has already reached another way is skipped. It takes the first step of the plan with the highest score anywhere on the way. When no plan is better than to stop, it stops. A plan that wins the match is taken at once.

It does not try every flight. A Charter Flight, a station flight or an Airlift is tried only to a city with two or more pieces of one fever, a station, a pawn, or a city whose card someone holds. A Government Grant is tried only where a pawn stands.

It weighs a city by how likely its card is to come within the next two infection steps, from the layers, the infection rate and the Epidemic cards that are left. All of that is open to every player.

A seat that has said no is left out of the whole plan, not just of the next step. The points for meeting to hand over a card do not count between those two either, in both directions. Otherwise the bot could walk back to a player who has just refused.

The reason that it gives is the part of the score that the step itself helps most. A move and an Airlift are only the way there, so they give the part that grows most by the end of the plan. So does a step that helps nothing by itself, and an event that is fetched and played in the same plan. In a played match, a bot that gave the reason of its plan for every step asked for a card "To help Prague", which makes no sense to the one who is asked. The bot keeps it from the search, so there is no second one, and it can never explain another plan. A first step that gains nothing by itself then still has a true reason. When the part that grows most is the events, the reason is "To save the event for later". The code of today would throw an error there, since a normal bot can only gain an event by fetching it, which has a case of its own. The kinds and texts of reasons are those of today.

### What people see

- **Solo match:** "Bot level" has Easy, Normal and Hard. "Match difficulty" keeps its own heading below it, so the two are not mixed up.
- **Room:** three buttons for the host. On a phone they stand below each other, since "Lägg till svår dator" does not fit in a third of 375 px. From 640 px they stand in one row.
- **Full room, busy, error:** as today, for all three.
- **During a match:** the bot's move and its reason, as for the normal bot.

### Steps

Tests first in each step: see them fail, then write the code.

1. Move the score to `TeamScore`. Before and after, the normal bot must play the same matches with the same seeds.
2. `knownLayers`, from the engine to what a bot sees, with the position check.
3. `outcomeOf()`, and the hard bot with its limit.
4. Who has said no, all the way to the plan.
5. The level, the solo choice and the third button, with Swedish.
6. The full runs, 1,000 matches at each difficulty for each level, and `simulation.md`. The runs are split over the cores. The same solo requests with three bots are also timed by the clock at normal and at hard, since one request plays all three before it answers.
7. A look at a solo match and a room at 375, 768 and 1440 px in both languages.
8. Version, changelog, documents, Pint, the code graph, `games:sync --check`, `games:check-versions`, PHPStan and the whole test suite.

**Stop and ask** if hard does not win more than normal at every difficulty in step 6, by more than chance over the same 1,000 shuffles, or if its longest turn, reasons included, takes a second or more of processor time.

### Failures

| What can fail                                         | What happens                                                                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| A match was saved before this version                 | It has no layers, so the bot sees one mixed deck, as today. The next epidemic starts the memory                              |
| The layers do not match the deck                      | `PositionCheck` stops the simulated match with its seed                                                                      |
| The limit of 600 positions is reached                 | The bot takes the best plan so far. At least one action has been tried                                                       |
| A person says no                                      | That person is out of every plan for the rest of the turn                                                                    |
| The plan no longer holds after a step                 | The bot thinks again before each action, so nothing has to be undone                                                         |
| A queue worker still runs the old code after a deploy | It cannot read a match that the new code saved, and the job fails. `queue:restart` right after the deploy, as the guide says |

### Tests

- **Choice:** walks two steps to treat 3 pieces and treats them, flies to a station and finds a cure in the same turn, builds a station and then finds a cure, takes a first step that gains nothing alone, finds a cure that wins at once, and stops when nothing helps.
- **Roles:** each of the seven uses its own ability inside a plan.
- **The deck:** of two equal cities, it goes to the one whose card an epidemic put on top. Two positions that differ only in the seed and in the order within a layer give the same choice.
- **Layers:** Intensify, two epidemics in a row, turned cards, the bottom card of an epidemic, a Forecast before and after its order, and Resilient Population between Infect and Intensify. A saved match without the field loads. The seed and the order within a layer never show, and nor does the order of the cards below the known layers. Two decks that differ only there look exactly the same to a bot, also while a Forecast waits whose six cards end in the middle of a layer.
- **After a no:** when the refused card was the only gain of a detour, it does not walk back. It can still trade with another player and treat on the way.
- **The limit:** in the crowded position with the most legal actions, choice and reason together look at no more than 600 positions, and the action is legal.
- **`outcomeOf()`:** gives the same position as `apply()` followed by a yes, for every legal action in positions from played matches.
- **Reason:** a first step that gains nothing alone gets the reason of its plan, also after a no and with the limit reached. A plan that moves first and fetches an event later gives the reason for an event, and the move is saved with it.
- **Unchanged:** the normal bot's tests stay as they are and pass. The tables for easy and normal in `simulation.md` come out the same.
- **Levels:** a solo match and a room accept hard, and the tests that refuse it today are turned around. A takeover stays normal.
- **Simulator:** hard bots play matches at each difficulty without a failure. On one fixed seed they win more than normal ones, on the same shuffles.
- **Pages:** hard is sent when it is chosen, and the three buttons work and are off in a full room.

No test measures time, since a busy computer would make it fail. The full runs measure it.

### Prior art & build-vs-reuse

- **Q1, what exists:** here, the normal bot's score, the engine and the simulator. Outside, two papers on bots for a game of the same kind: [Playing Against the Board](https://arxiv.org/abs/2103.15090) and [Collaborative Agent Gameplay](https://arxiv.org/abs/2103.11388), with public code. I read only a search summary of them.
- **Q2, disposition:** score, engine and simulator: reuse. The papers' method, which makes random changes to plans and plays them forward: skip. It needs many played-out turns for each choice, and here each one takes too long. Their code: skip, another language and other rules, license not checked.
- **Q3, strongest evidence against:** the papers look past the own turn, into what the board does next. This plan stops at the end of the own turn and only weighs how likely each city is to be hit. That may be why four seats gain least.
- **Q4, what the research changed:**

| Decision                                    | Changed (yes/no) | Origin                   | Note                                                                    |
| ------------------------------------------- | ---------------- | ------------------------ | ----------------------------------------------------------------------- |
| Follow three positions, not six             | yes              | internal peer/code audit | As many wins in the trial, in less time                                 |
| Remember the layers of the deck             | yes              | internal peer/code audit | The bots' view of the deck hides what players know                      |
| A limit on positions                        | yes              | internal peer/code audit | The trial had turns of 1.45 s without it                                |
| Search the own turn, not play matches ahead | no               | engineering judgment     | Unchanged (justified): it reaches the goal in the trial within the time |

External decision shifts: 0

- **Q5, where it stopped:** one pass, one search, no source opened. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the trial already meets both parts of the goal with our own code.

**The trial.** A throwaway version outside the repository, on 2026-12-31. These 450 matches for each bot were played on shuffles that I had not used while choosing the numbers. Both bots got the same shuffles and roles.

| Measure                              | 4 Epidemic cards | 5 Epidemic cards | 6 Epidemic cards |
| ------------------------------------ | ---------------- | ---------------- | ---------------- |
| Normal, matches won                  | 30.0% of 150     | 14.7% of 150     | 8.0% of 150      |
| Hard, matches won                    | 40.7% of 150     | 22.7% of 150     | 14.0% of 150     |
| Normal, lost to outbreaks            | 19 of 150        | 59 of 150        | 94 of 150        |
| Hard, lost to outbreaks              | 5 of 150         | 29 of 150        | 61 of 150        |
| Normal, longest turn, processor time | 0.83 s           | 0.65 s           | 0.78 s           |
| Hard, longest turn, processor time   | 0.68 s           | 0.69 s           | 0.71 s           |

By chance alone, each share can be off by 4 to 8 percentage points. All three differences point the same way, and so did an earlier set of shuffles, but only the full runs can prove it. The times are without the reasons, and `PositionCheck` was not run. An average turn took about twice as long as a normal bot's, 0.06 s against 0.03 s.

### Alternatives

- **Plan the turn, but remember nothing about the deck.** See decision 1.
- **Try every plan of four actions.** Some positions have hundreds of actions, so it would take far too long.
- **Follow six positions instead of three.** 46.7% against 47.8% of 90 matches, so no gain, and the average turn took 0.09 s instead of 0.06 s.
- **Give more points for cures, or trust the deck more and look only one infection step ahead.** Both were tried and lost clearly more matches.
- **Work out the layers from the log of the match.** It saves no new field, but a bot gets only the position, and the simulator has no log.
- **Let the hard bot build on `NormalBot`.** The two would then be tied together, and a change to one could change the other.

### Trade-offs

- With four seats, hard wins little more than normal: in the trial 24, 8 and 0% of 50 matches, against 10, 4 and 2%.
- It still loses most matches. It is a better partner, not a perfect one.
- In a solo match all bots play in one request. Three hard bots took about 0.2 s together on average, and could take about 2 s if all had their longest turn. The normal bot has the same worst case today.
- The saved position gets one more field.
- The simulator needs about twice the time for hard bots.

### What can't be undone

Matches saved after the deploy hold the new field, and the code of today cannot read them. A plain revert would stop those matches with an error. A rollback is therefore a small release of its own, with a higher version, that ignores the field and sets every seat with a hard bot to normal, so that matches can go on. To deploy the old version as it is needs `games:sync --allow-downgrade` too. This concerns beta matches only. No data is lost, nothing is sent and no access is widened.

### What's still uncertain

- The final numbers. The table is from 150 matches at each difficulty, and 1,000 come in step 6.
- How long a turn takes on the server. Only this computer has been measured. The limit of 600 can be lowered.
- Whether people like playing with it. Bots always say yes to each other, and the simulator cannot show how a person feels about being asked.

## Review record

Read once by gpt-6.3-astra on 2026-12-31. Each point was checked against the code.

- F1: fixed: the work is in a worktree of its own from `main`, with only this plan in it. The T83 files are untouched.
- F2: fixed: the events get a case of their own in the reason, with a test that moves first and fetches later.
- F3: fixed: the reason comes from the search that chose the action, so there is no second search.
- F4: fixed: the points for meeting do not count between the bot and a player who has said no, in both directions.
- F5: fixed: the simulator also measures processor time, and solo requests with three bots are timed at both levels.
- F6: fixed: the cards below the known layers are sorted as one group, with a test, also for a waiting Forecast.
- F7: fixed: the rollback is a release with a higher version that maps hard seats to normal.
