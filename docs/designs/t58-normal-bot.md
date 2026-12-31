# T58: a normal bot that plays with its team

Task T58, issue [#119](https://github.com/bjorkgard/destination/issues/119). Branch `feat/four-fevers-normal-bot`.

## ELI5

Today the only computer teammate in Four Fevers is easy. It treats the sick city next to it and does not think about the team, so the team nearly always loses.

This adds a normal one. Before each action it tries everything it may do, looks at how the world would then stand, and takes what helps the team most.

It sees dangerous cities, who is close to a cure, and who should meet to hand over a card. It uses its role without special rules, because it tries the role's own actions like all others.

It also says why in a few words, such as "Elsa moved to Cairo. To cure Ember."

You choose easy or normal when you start a match or add a bot to a room.

A trial version won about four times as many matches as the easy bot at the lowest difficulty, and more at the other two. It still loses most matches. A stronger one is the next bot task, T60.

## Before → after

| Before                                                          | After                                                                      |
| --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Only easy bots                                                  | Easy or normal, in a solo match and in a room                              |
| A solo match says "Easy" and gives no choice                    | A choice between Easy and Normal, with Normal chosen from the start        |
| A room has one button, "Add an easy bot"                        | Two buttons, "Add easy bot" and "Add normal bot"                           |
| The list of what happened says what a bot did                   | For a normal bot it also says why                                          |
| An easy bot takes over when a person leaves or runs out of time | A normal bot does                                                          |
| The simulator plays easy bots only                              | It plays the level you ask for, on the same shuffles, roles and difficulty |
| We cannot judge the map, since the easy bot is too weak         | The table for the normal bot stands beside the one for the easy bot        |

## Why it matters

A solo player has only bots on the team. With easy ones that person must carry everyone. The normal bot is also the first fair measure of our own map, and T60 (the hard bot) is compared with it.

## What caused this work

It is the next bot task in `TODOS.md`. Its only blocker, T57, is merged.

## Big decisions

1. **How does the bot think?** Pick: it tries each legal action once with the game's own rules, gives the position after it a score, and takes the best. A list of "if this, then that" rules, as in the easy bot, would need a rule for each role, and a test forbids role names outside `Roles.php`. Trying the actions makes roles work by themselves.
2. **How far ahead does it look?** Pick: one action. Distances in the score make it walk towards a goal over several turns. Looking several moves ahead is what T60 asks for.
3. **Which bot takes over the seat of a person who leaves or runs out of time?** Pick: normal. The team should not be punished because someone lost the connection. This is one line, but it also changes what a hand over the limit discards when time runs out (R13.5). Matches in play change too, from the next step on.
4. **What is chosen from the start in a solo match?** Pick: normal. The easy bot lost 92 of 100 matches at the lowest difficulty.
5. **One level for all teammates, or one each?** Pick: one for all in a solo match. A room can mix them, one button press for each bot.
6. **Where does the reason show?** Pick: after the text of the move, everywhere that text already shows: the slip, the list of what happened and the screen reader's message. No new place on the screen. The easy bot gives no reasons, since it has no plan to tell.
7. **How is "clearly more often" shown?** Pick: 1,000 matches with each bot at each difficulty by hand, saved in `simulation.md`, and a small fixed comparison in the test suite. The full run takes about half an hour, too long for every test run.
8. **Version 1.16.0.** Pick: yes. A new feature, and no rule changes.
9. **Extra (recommended off): count outbreaks for each city in the simulator.** It would show which links make a city dangerous, now that a bot is good enough to tell. About 25 lines. It was off in T52 too.
10. **Bigger outcome (recommended off): a teammate you can talk to.** You say "I take Ember, you hold Asia", and the bots follow. That would make solo play feel like a team, more than a higher win rate does. It takes a way to say it on the screen, a saved plan for each match, and a bot that weighs your wish. It fits after T60 and builds on the score from this task.

## Implementation plan

The game can list and carry out every action, but the only bot does not weigh them against each other. The one idea: score the position after each action, take the highest, and tell the part of the score that grew most as the reason. New parts are one bot, one small type for the reason and one interface for bots that give reasons. Everything outside the turn's actions, such as the order of a Forecast and events at a pause, is handed to the easy bot, which does it already. Nothing old can be deleted except the text "Add an easy bot".

### Owner's words

- the owner, 2026-12-30: "Create a branch for issue #119 and start a review." → does it

### Day one

The first build is this branch, run locally. After the merge and a deploy it is on the site, for people with beta access.

| Action                                                     | Frequency                       | Source        | Feature                    | Route                                             | First build | Check                                                                          |
| ---------------------------------------------------------- | ------------------------------- | ------------- | -------------------------- | ------------------------------------------------- | ----------- | ------------------------------------------------------------------------------ |
| Start a solo match with normal teammates                   | Every solo match                | owner words 1 | The choice of bot level    | `/games/four-fevers`, then a new match with bots  | This branch | Normal is chosen from the start, and the match begins with that level          |
| Read why a teammate did something                          | Every turn of a bot             | owner words 1 | The reason after the move  | The same match                                    | This branch | The slip and the list of what happened give a reason that is true for the move |
| Answer a teammate who asks for a card or to move your pawn | Some matches                    | owner words 1 | The reason in the question | The same match                                    | This branch | The question says why, and a no is respected                                   |
| Add an easy or a normal bot to a room                      | Every room with bots            | owner words 1 | Two buttons                | A new room with friends                           | This branch | The seat shows the level that was pressed                                      |
| Compare the two levels                                     | When the bot or the map changes | owner words 1 | `--level` in the simulator | `php artisan four-fevers:simulate --level=normal` | This branch | Normal teams win more than easy ones on the same seed                          |

### Files

Under `app/Games/FourFevers/` unless a path says otherwise.

| File                                                        | Change                                                                                                                                                                           |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Bots/NormalBot.php` (new)                                  | See "How it chooses"                                                                                                                                                             |
| `Bots/GivesReasons.php` (new)                               | Interface: `reasonFor(GameState $seen, int $seat, Action $action): ?Reason`                                                                                                      |
| `Bots/Reason.php` (new)                                     | A kind (`danger`, `cure`, `spare`, `event`, `nothing-better`) with a city or a fever, and `toArray()`                                                                            |
| `Bots/LevelBots.php`                                        | The level normal, and `TAKEOVER` is normal                                                                                                                                       |
| `Actions/RunBots.php`                                       | Asks a bot that gives reasons for one, and passes it on                                                                                                                          |
| `MatchState.php`                                            | `play()` takes an optional reason and puts it in the first event of the action, as `why`. `withoutDeclined()` leaves out every question to a player who has said no in this turn |
| `Console/SimulateMatches.php`                               | `--level=easy`, any level that the game has. Prints the level and the longest time for a turn                                                                                    |
| `Simulation/*`                                              | Measures the longest time that a bot spends on one turn                                                                                                                          |
| `docs/simulation.md`                                        | A table for each level, how to read them, and what they say about the map                                                                                                        |
| `FourFevers.php`, `CHANGELOG.md`                            | 1.16.0                                                                                                                                                                           |
| `resources/js/games/four-fevers/types.ts`, `lib/events.ts`  | `why` on an event, and its text after the move in `tell()`                                                                                                                       |
| `resources/js/games/four-fevers/pages/play.tsx`             | The level as a choice, with the existing `Choices`                                                                                                                               |
| `resources/js/games/four-fevers/components/rooms/lobby.tsx` | Two buttons, with the texts that Destination Göteborg has                                                                                                                        |
| `resources/js/games/four-fevers/components/slip-pauses.tsx` | The reason in the question to a person, and in the slip when the action made several events                                                                                      |
| `lang/sv.json`                                              | The new texts in Swedish. "Add an easy bot" goes                                                                                                                                 |
| `docs/adding-a-game.md`                                     | The section on takeover, and the command table                                                                                                                                   |
| `TODOS.md`, `graphify-out/`                                 | T58 ticked, and the code graph rebuilt                                                                                                                                           |

`AddBot`, the request classes and the room already follow `LevelBots::levels()`, so they need no change. `README.md` stays as it is, since it never names a beta game.

### How it chooses

1. **A cure can be found:** find it.
2. **A question, a Forecast to order, or a pause:** as the easy bot. It says yes to a teammate (R13.4).
3. **Its actions, and a hand over the limit:** try each legal action with `Engine::apply()`, and count a question to a teammate as a yes. Score the position. Take the highest, and let chance decide between equals. An action must score higher than to stop, or else the bot stops. That does not hold for a hand over the limit, where it must choose something. A Forecast, One Quiet Night and Resilient Population are not tried in the actions, since the pauses are the time for them.

The score adds up:

- **Danger:** each city with pieces costs points, much more for 3 than for 1, less when its infection card is already in the discard pile, and less when a pawn is near. A city with 3 pieces that `Roles::isProtected()` says is protected costs less, so the Quarantine Specialist does not walk away from cities about to break out. How much less is set by trial, see "What's still uncertain".
- **Cures:** many points for each cure found. For each fever without one, points for the seat that is closest to it: its cards against what its role needs, and when it has them, how near a station is.
- **Meeting:** points when a teammate has a card for that seat, more the nearer both are to the place where it can change hands. The bot finds that place by asking `Roles::cardsToGive()` as if the giver already stood with the receiver: a card that can be given there can be given anywhere, as the Researcher's, and any other only in its own city. Both journeys count, also when both are far away.
- **Cards and events in hand** are worth a little, so a flight or a discard has a price. An event stored on the role card is worth as much as one in hand, so there is a reason to fetch it.

It gets the position without its secrets, as every bot. None of the actions it tries turns a card, so it cannot look into a deck by trying. A test holds this.

### The reason

The score is kept in parts, one for each city and one for each fever. The part that grew most by the action is the reason. A cure needs none.

| Kind                    | English text after the move     |
| ----------------------- | ------------------------------- |
| `danger` with a city    | To help :city.                  |
| `danger` without a city | To slow the fevers down.        |
| `cure` with a fever     | To cure :fever.                 |
| `spare`                 | The team needs that card least. |
| `event`                 | To save the event for later.    |
| `nothing-better`        | Nothing else would help now.    |

An event at a pause gives `danger`, with the city for Resilient Population. An answer and "go on" give none. The reason is stored with the event in the log, so it is the same for everyone and after a reload. Older matches have none, and the page then shows the move alone.

### What people see

- **First:** a new solo match has "Bot level" with Easy and Normal side by side, in the same style as the difficulty. The two keep their own headings, so they are not mixed up.
- **During a bot's turn:** the move and its reason in the slip, and in the list of what happened.
- **Full room, busy, error:** as today. Both buttons are off when the room is full, and the same text says why.
- **A question to you:** "Elsa asks for your Cairo card. To cure Ember." This is where a reason helps most. The question has a text of its own on the page, so the reason is added there too, from the request in the log. A question from a person or an easy bot has none and reads as today.

### Steps

Tests first in each step: see them fail, then write the code.

1. `NormalBot` and its score.
2. The level, the takeover and the tests that hold them.
3. `--level` and the time for a turn in the simulator.
4. The reason, from the bot to the event.
5. The reason on the page, the choice in a solo match and the buttons in the room, with Swedish.
6. The full runs, and `simulation.md`. The three difficulties can run at the same time on different cores.
7. A look at a solo match and a room at 375, 768 and 1440 px in both languages.
8. Version, changelog, documents, Pint, the code graph, `games:sync --check`, `games:check-versions`, PHPStan and the whole test suite.

### Failures

| What can fail                                                          | What happens                                                                                             |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| The bot picks an action that is not legal                              | It only picks from the list. The simulator reports it with its seed                                      |
| Two bots pass a card back and forth                                    | Each share costs an action, and it must raise the score. The simulator stops a match after 2,000 actions |
| A person says no to a trade                                            | The bot asks that player nothing more in this turn                                                       |
| No action raises the score                                             | It stops its turn and says so                                                                            |
| A reason has a kind that an open page does not know, as after a deploy | The page leaves the reason out                                                                           |
| The new bot turns out weaker with the final code                       | The comparison in the test suite fails                                                                   |

### Tests

- **Choice:** one position for each: finds a cure, treats 3 before 1, walks to a station with the cards in hand, walks to a teammate to hand over a card, takes a card for the seat that is closest to a cure, does not pay a card that the team needs, and stops when nothing helps.
- **Roles:** each of the seven uses its own ability in a position where it is best. The Quarantine Specialist stays when a move would leave two cities with 3 pieces unprotected.
- **Meeting:** a giver and a receiver who are both several links from the card's city walk towards it, and a Researcher walks straight to the teammate.
- **Stopping:** with a free move that changes nothing, it stops.
- **No peeking:** two positions that differ only in seed and deck order give the same choice.
- **After a no:** without the declined trade it chooses something else. After a no, or no answer in time, the bot asks that player nothing more until its next turn, and it can still ask another player.
- **Reason:** each kind, a question to a person shows it for a card and for a pawn, a move with several events shows it in the slip, it survives a save and a reload, and an old event without it reads as before.
- **Takeover:** at the normal level (R12.8), and the discard when time runs out (R13.5). Existing tests that swap out the easy bot for a takeover are changed to swap the normal one.
- **Levels:** solo and room accept easy and normal, and refuse hard.
- **Simulator:** the normal bot plays matches at each difficulty without a failure. On one fixed seed its teams win more than easy ones, on the same shuffles. `--level` refuses a level without a bot.
- **Pages:** the level that is chosen is sent, both room buttons work and are off in a full room, and each reason has its text in both languages.

No test measures time, since a busy computer would make it fail. The simulator prints the longest turn instead: all choices and reasons of one turn together, the last turn of the match too. It is time by the clock, so a busy computer makes it longer, and the full runs were measured again as processor time. The task is done only when that is under a second. The pause of 1.5 seconds between a bot's steps in a room is not part of it.

### Prior art & build-vs-reuse

- **Q1, what exists:** the easy bot, the simulator and the engine here. Destination Göteborg has a normal bot that scores routes. No outside source was looked up.
- **Q2, disposition:** easy bot, simulator and engine: reuse. Destination Göteborg's bot: skip, since one game may not import another and its score is about points.
- **Q3, strongest evidence against:** two smarter bots tried in T52 reached 3.5% at best. They had direct flights and meeting, but as rules in order and not weighed against each other. The trial below shows that the score does better.
- **Q4, what the research changed:**

| Decision                         | Changed (yes/no) | Origin                   | Note                                          |
| -------------------------------- | ---------------- | ------------------------ | --------------------------------------------- |
| Score positions, not rules       | yes              | internal peer/code audit | Role names are forbidden outside `Roles.php`  |
| No points for how stations lie   | yes              | internal peer/code audit | The trial did as well without them            |
| Fetching a used event is allowed | yes              | internal peer/code audit | As good within chance, and needs no exception |

External decision shifts: 0

- **Q5, where it stopped:** one pass, inside this repository. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the engine is our own and the trial shows that the idea works.

**The trial.** A throwaway version, outside the repository, played 210 matches at each difficulty against the same shuffles and roles as the easy bot, on 2026-12-30. No match failed.

| Measure                 | 4 Epidemic cards | 5 Epidemic cards | 6 Epidemic cards |
| ----------------------- | ---------------- | ---------------- | ---------------- |
| Easy, matches won       | 8.1%             | 1.4%             | 0.5%             |
| Normal, matches won     | 28.6%            | 11.0%            | 10.0%            |
| Easy, cures per match   | 1.55             | 0.87             | 0.69             |
| Normal, cures per match | 2.81             | 2.09             | 1.71             |

By chance alone, 29% of 210 matches can be off by about 6 percentage points, and 10% by about 4. The longest turn of 2,121 took 0.39 s on this computer, and half of them took 3 ms or less (measured before the last changes to the score, and without reasons). Without the points for being near danger, or without those for meeting, the bot did clearly worse in a smaller trial of 30 matches at each difficulty.

### Alternatives

- **More rules in the easy bot's style.** Fast, but T52 tried it and reached 3.5%, and each role would need its own.
- **Look through the whole turn, four actions deep.** Stronger, but that is T60, and it would leave little between normal and hard.
- **Let the bot return its reason together with the action.** Tidy, but it changes the interface for every bot, and about ten tests that have a small bot of their own.
- **An event of its own for the reason.** The page's timing, "Take back" and the list of actions all read the events, and each would have to skip it.

### Trade-offs

- It still loses about 7 of 10 matches at the lowest difficulty, and more with four seats: 13% of 70 matches were won there in the trial.
- One look ahead misses plans that need a step back first.
- The numbers in the score are chosen by trial. They fit this map and may need another look if the map changes.
- A simulation is about 30 times slower than with easy bots.
- The reason names the biggest gain, though an action can have several.

### What can't be undone

Little, and only in beta matches. No data changes shape, nothing is sent and no access is widened. What a normal bot did stays after a revert:

- A card that it discarded, or a turn that it played, for a person who was away.
- The result of a match that ended meanwhile. A win does not count for a person whose seat a bot has at the end, as today.

A revert also needs two steps. Matches in play and rooms that have not started, with a normal bot in a seat, must be ended or have those seats set to easy, since the game then has no bot for that level. `games:sync` needs `--allow-downgrade` once.

### What's still uncertain

- The final numbers. The table above is from the trial, and 1,000 matches at each difficulty come in step 6.
- How much protection should count. At half the danger, for all pieces, the bot won 26.2, 7.6 and 6.7% of the same matches, against 28.6, 11.0 and 10.0% without. That can be chance. So only cities with 3 pieces count, and the strength is set by trial. If every strength that keeps the Quarantine Specialist in place costs wins, you are told before the pull request.
- How often a bot asks a person for a card or to move a pawn. After a no it asks that player nothing more in the turn, but after a yes it may ask again. Bots always say yes, so the simulator cannot show whether this annoys.
- Whether move and reason fit in the slip's two lines at 375 px, above all in Swedish. Step 7 shows it.
- How long a turn takes on the server, which may be slower than this computer. The margin is more than double.

## Review record

Read once by gpt-6.3-astra on 2026-12-30.

- F1: fixed: protection by the Quarantine Specialist counts for cities with 3 pieces, with a test. A trial with a broader version did slightly worse, so the strength is set by trial
- F2: fixed: the plan says how the meeting place is found when both are far away, with a test. The trial already did it this way
- F3: fixed: the question to a person shows the reason, and so does the slip after a move with several events
- F4: fixed: after a no, the same pawn is not asked to go to the same city by another way until the position changes. Replaced while building: a bot could still ask about one city after another, 88 times in one turn. A no now holds for the rest of the turn, for every question to that player
- F5: fixed: the bot stops unless an action scores higher. The same matches gave the same strength within chance
- F6: fixed: a stored event counts in the score, with a reason and a test
- F7: fixed: the time covers choices and reasons for a whole turn, and must be under a second in the full runs
- F8: fixed: the plan lists what stays after a revert, and rooms that have not started
