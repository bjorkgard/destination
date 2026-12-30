# T57: play Four Fevers together, with bots

Task T57, issue [#118](https://github.com/bjorkgard/destination/issues/118). Branch `feat/four-fevers-rooms`.

## ELI5

Today you can only play Four Fevers alone with bots. After this step you open a room, send the link to your friends, fill empty chairs with bots and play the same match, each in your own browser.

Everyone sees every move at once. If a teammate must answer you, your clock stops and theirs starts. If they do not answer, it counts as a no.

If you hold an event card on someone else's turn, you can press "Wait", and the match waits for you for a short time.

If you lose your connection or close the page, the match does not stop. When your time runs out a bot finishes your turn. After two missed turns in a row the bot keeps your chair until you press "Take back my seat".

You can also leave on purpose. A bot sits down, and you can come back with the same link.

Only people with beta access see any of it. This ends the playable core of the game.

## Before → after

| Before                                                                                                | After                                                                                  |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| One person and one to three bots                                                                      | Two to four seats, any mix of people and bots, at least one person                     |
| The browser decides when a pause is over                                                              | In a room the server does, so a closed browser stops nobody. A solo match is as before |
| No time limits                                                                                        | A clock for the turn, and one of their own for whoever the turn waits for              |
| A question to a person has never been possible                                                        | Sharing, Airlift and the Dispatcher ask a real person                                  |
| A bot that takes over a seat would crash: it asks for the level normal, which this game does not have | It plays at the easy level until T58 brings the normal bot                             |
| The profile and the lobby say "Against bots", also for a team                                         | They say "Bots only", which is true for every game                                     |

## Why it matters

A co-op game is made to be played with others. T58, T69, T73 and T77 (the release) all wait for this.

## What caused this work

It is the next task of Four Fevers in `TODOS.md`, and T56, its only blocker, is merged.

## Big decisions

1. **Copy the room pages, or move the shared parts to Game Room?** Pick: copy now, as `TODOS.md` proposes. The room pages of Destination Göteborg are about 1,070 lines and the server's part about 600, and most of it would be the same. The other way is to move them first. That saves the copy and a third one later, but it changes a released game in the same work as a new one. With the copy, nothing in the released game changes but one wording. Afterwards both games show what is the same, and the move can be a task of its own.
2. **Is leaving for good, or can you come back?** Pick: you can come back until the match ends. `TODOS.md` says "leave and come back". Destination Göteborg does not allow it: there the seat is gone. The cost of this pick: a match you left stays among your open matches in the lobby until it ends. If the bot still has your seat at the end, the match counts as left early for you and never as a win, as Game Room does today. The page says so before you leave.
3. **The times.** Pick: 3 minutes for a turn, 60 seconds to answer, discard or order a Forecast, 30 seconds after "Wait", and 20 seconds to press "Wait" on a bot's turn, as today. Destination Göteborg has 90 seconds for a turn, but here a turn is four actions that a team talks about. They are four constants in one file. If you let the 20 seconds run out, the rest of that bot's turn does not stop for you again, but you can still press "Wait".
4. **May "Take back" undo what another person said yes to?** Pick: yes, also with a card that they discarded because of it. That is what R13.7 already says. All hands are open, so nobody learns a secret, and the others see in the log that it was taken back. The other way is that a yes closes what came before it, as an event card does. That protects a teammate's choice, but one yes then locks your whole turn so far.
5. **May a bot join as an extra player after the start?** Pick: no, as `TODOS.md` proposes. A bot takes over a seat at any time, but the number of seats is fixed at the start, because the cards are dealt by it.
6. **"Against bots" becomes "Bots only" (Swedish: "Bara datorn") for every game.** Pick: yes. **This changes Game Room and needs your yes**, since it also shows for Destination Göteborg. The numbers on the profile add up all games, so one text must fit both kinds. The other way is a text for each kind of game, which cannot work for the total.
7. **Two pull requests.** Pick: first the clocks, the takeover and what a room can do, with tests but without addresses. Then the addresses and the pages together. Each can be read on its own, and nobody can reach a room before the second one. The issue closes with the second.
8. **Bigger outcome (recommended off): sit down in a match that has begun.** A friend opens the link in the middle of a match and takes the chair of a bot, with its role and cards. In a co-op game that is fair, and a family could come and go during an evening. It takes a way in to a started room, a rule for which bots can be replaced, and an answer to whose result it is. A task of its own, and it would build on the takeover made here.

## Implementation plan

Today the browser of the one person keeps the match going. With several people no browser can be trusted with that. The one idea: **after every change the server works out from the position alone whom the match waits for, and sets one clock for them or lets a bot act.** All the cases (a turn, an answer, a discard, a Forecast, "Wait", a pause for an event, a bot) go through that one function. Added: that function, two small jobs, the room actions and pages after Destination Göteborg's pattern, and some fields in the saved match. No table, column or dependency is added, and the rules engine does not change. Nothing can be deleted.

### Owner's words

- Nathanael, 2026-12-30: "Create a branch for issue #118 and start a review" → does it

### Day one

The first build is this branch, run locally. After a merge and a deploy it is on the site, for people with beta access.

| Action                                         | Frequency        | Source        | Feature               | Route                       | First build    | Check                                      |
| ---------------------------------------------- | ---------------- | ------------- | --------------------- | --------------------------- | -------------- | ------------------------------------------ |
| Open a room and share the link                 | Every game night | owner words 1 | Rooms                 | Four Fevers, "With friends" | Pull request 2 | A second browser joins by the link         |
| Fill seats with bots and choose the difficulty | Most rooms       | owner words 1 | The lobby             | The room page               | Pull request 2 | The others see both change at once         |
| Play a turn together                           | Every turn       | owner words 1 | Live match and clocks | The match                   | Pull request 2 | A move shows in the other browser          |
| Answer a teammate, or press "Wait"             | A few in a match | owner words 1 | Questions and pauses  | The slip in the match       | Pull request 2 | The turn's clock stands still meanwhile    |
| Leave and come back                            | Some matches     | owner words 1 | Takeover by a bot     | The same link               | Pull request 2 | A bot plays, and "Take back my seat" works |

### Prior art & build-vs-reuse

- **Q1, what exists:** Destination Göteborg has rooms, jobs for bots, deadlines, takeover and live updates. The platform has room codes, `Game::changeRoom()`, `RemoveSeat`, `GameChanged`, the channels, `useUpdates`, `useSecondsLeft`, the rate limits, the sweep `game:play-overdue`, and the columns `deadline_at`, `missed_turns`, `held_by_bot`. Four Fevers has questions, events and "go on" in its engine.
- **Q2:** reuse all platform parts. Adapt Destination Göteborg's room actions, controllers and pages. Build the clock, since the other game knows one deadline for each turn and here the turn's clock must stop (R13.5). No outside package was considered.
- **Q3, strongest evidence against:** the copy in decision 1. A fault in a room page must then be fixed twice.
- **Q4, what the research changed:**

| Decision                                               | Changed (yes/no) | Origin                   | Note                                                                                      |
| ------------------------------------------------------ | ---------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| `AdvanceMatch` of Destination Göteborg is not copied   | yes              | internal peer/code audit | It has one deadline for each turn                                                         |
| The game has its own list of bot levels for seats      | yes              | internal peer/code audit | `Game::botLevels()` gives `normal`, and `LevelBots::for()` throws for it here             |
| `ShareLink` is used, not `ShareRoom`                   | yes              | internal peer/code audit | `ShareRoom` in the platform has the address of Destination Göteborg in it                 |
| The platform's sweep and channels are used as they are | no               | internal peer/code audit | Unchanged (justified): the sweep reads only `deadline_at`, `updated_at` and the room code |

External decision shifts: 0

- **Q5, where it stopped:** one pass, no outside calls. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because every part but the clock has a working model in this repository.

### Pull request 1: what a room can do, without addresses

**1. Whom the match waits for.** A new pure class `Waiting` in the module. It gets the match and which seats a bot plays, and answers with the first that fits:

| The match waits for                                                       | Clock                   | When time is up                                                                                       |
| ------------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Nobody, it is over                                                        | None                    |                                                                                                       |
| A person who is asked                                                     | 60 s                    | It is a no                                                                                            |
| A person with a Forecast                                                  | 60 s                    | The order stays as it was                                                                             |
| A person over the hand limit                                              | 60 s, for all cards     | The game discards what the bot would, until the hand fits. Only discards are offered to it, no events |
| A bot in one of those three                                               | None, a job after 1.5 s |                                                                                                       |
| A person who pressed "Wait", the first in turn order from the active seat | 30 s                    | The turn goes on                                                                                      |
| A person whose turn it is                                                 | What is left of 180 s   | A bot finishes the turn, see 3                                                                        |
| A bot whose turn it is, while a person holds an event that fits           | 20 s                    | The bot goes on, and does not stop again for those people this turn                                   |
| A bot whose turn it is                                                    | None, a job after 1.5 s |                                                                                                       |

The first five are `GameState::seatToAct()` when that is not simply the turn. The same order decides what each person can choose, so the clock and the buttons can never disagree.

While the match waits for someone else, a bot too, the seconds left of the turn are saved, and the turn's clock starts again with them. A clock stays when the same person is still waited for by the same kind, so two discards share one.

**2. The saved match.** `MatchState` gets fields with defaults, so matches in play load as they are:

- `waits`: seats that have pressed "Wait".
- `passes`: seats that said "Do not play" at this pause. Emptied when the position changes.
- `silent`: seats whose 20 seconds ran out in this bot's turn. Emptied when the turn changes.
- `botTurn`: the seat whose turn a bot finishes. Emptied when the turn changes.
- `pauseVersion`: the version in which the position last changed, see 4.
- `forecastDraft`: the order that a Forecast has while it is being laid, for the others to see. When time is up it is dropped.
- `clock`: whom it is for, which kind, and the seconds left of the turn.

`deadline_at` holds the clock that runs. It is null while a bot is to act, which is what the platform's sweep expects.

**3. Seats that a bot plays.** One function: the bot's own level, or else easy for a seat with `held_by_bot` or `botTurn`. `LevelBots::TAKEOVER` is the one line that T58 changes. When the time of a turn runs out, `missed_turns` goes up and `botTurn` is set. The bot then plays the rest step by step through the same job as any bot, with the same pauses for the others. After two in a row `held_by_bot` is set. Any move by the person sets `missed_turns` to 0. The seat keeps role, hand, pawn and stored event, because only who plays it changes (R12.8).

**4. What a person can choose.** `MatchState::personActions()` in a room:

- Nothing for a seat that a bot plays.
- A question, a Forecast or a hand over the limit goes first, also when the event that led to it was played after "Wait". Then only that seat has something to choose.
- While someone has "Wait", only that person has their events. When they play one they leave `waits`. After a no the event is still theirs, the turn goes on, and they can press "Wait" again.
- Otherwise the seat whose turn it is has its actions, and others their events.

"Wait" and "Do not play" are not moves in the list, since two people can press at the same moment and both must count. They go to an action of their own, `ChangePause`, with the version. It accepts any version from `pauseVersion` on, so the second press counts although the first made a new version. Once the match has gone on it is refused. Those who wait are taken in turn order, whoever pressed first. The bot goes on when everyone who holds an event has said "Do not play". A solo match keeps its "go on" as today.

**5. Taking back (R13.7).** `withEarlierOf()` today looks at the seat that acted. It must look at whose turn it is, since a yes and a discard now come from another person in a later request:

- Fewer actions left: remember the position before, without its question.
- A question, an answer or a discard that spends no action: keep what was remembered. Today a question to a person would empty it.
- An event that was played, or a new phase or turn: empty.

**6. Saving and going on.** `SaveMatch` in a room first lets asked bots say yes, so step 2 of a question is skipped for them. Then it asks `Waiting`, sets `deadline_at`, saves, and after the commit starts one job: `LetBotAct` (match, version) or `EndTimeAtDeadline` (match, deadline). Both lock the match, look again, and do nothing if it has moved on. That is what makes a turn go on exactly once (R13.6). A move counts up to 1 second after the time that shows, as in Destination Göteborg. `PlayAction` and `ChangePause` check that themselves under the lock: a later one first carries out what the time led to, and then gets the answer for an old position. So a late yes never counts, also when the job is late or lost. In a solo match nothing here runs.

**7. `FourFeversRules`.** `playOverdue()` does the work of a lost job: with a deadline, what its job would do, and without one, bot steps up to the next stop. `resumeAfterSeatTakeover()` saves a room as a new version, so the others see the new name. Solo stays as it is.

**8. Room actions,** after Destination Göteborg's: `CreateRoom`, `JoinRoom`, `AddBot`, `StartRoom`, `LeaveMatch`, `TakeBackSeat`, and `SetDifficulty`. `StartRoom` and `CreateSoloMatch` share how a match begins. Leaving sets `held_by_bot` and not `left_at`, so `Game::seatOf()` still finds the seat. A person who takes the seat back in their own turn plays from the next one, and `botTurn` finishes this.

**9. Difficulty.** The host chooses it in the lobby and everyone sees it. A change is a new version, so it shows at once. Before the start it lies in `state` as `{"difficulty": "introductory"}`, the same first choice as on the solo page, which only this game reads. The comment on `Game::$state` says "null until the game starts" and is corrected.

### Pull request 2: the addresses and the pages

- **Addresses.** The same as Destination Göteborg's under `games/four-fevers/`, with the same limits (`new-rooms`, `room-codes`, `game-state`), and three more: the difficulty (`PATCH rooms/{code}`, only the host), "Wait" and "Do not play" (`POST matches/{game}/pause`), and the order of a Forecast while it is laid (`PUT matches/{game}/forecast`, only its player). With them come `RoomController`, `RoomSeatController`, `MatchSeatController`, their requests and `RoomResource`.
- **Only this game's rooms.** `EnsureOwnMatch` looks only at `game` today. It must look at `room` too, or a code from Destination Göteborg would open here. Such a code is answered as an unknown one.
- **What the page gets.** For a room, `MatchResource` adds `channel`, `serverTime`, `clock` (seat, kind, end), `holders` (people who can play an event now), `canWait`, `forecastDraft`, `missedTurns`, and `heldByBot` for each seat. A solo match gets exactly the fields of today.
- **Start page.** "With friends" and "With bots" beside each other, as in the other game.
- **Room page.** Create, find by code, join, the lobby and why a room is closed. In the lobby two groups with a heading each: "Match difficulty" with the epidemic cards, the same words as on the solo page, and "Players" with the button "Add an easy bot". The two are never beside each other, so they are not mixed up. People without the host's rights see the difficulty as text. The link is shared with `ShareLink`.
- **The match, live.** `useMatch` follows the match with `useUpdates` when there is a channel. A position from others plays its effects as an own one does, and after a lost connection only the end position shows, as the table design says. What you have picked stays when others change something and your choices are the same.
- **Clocks.** The time of whoever is waited for shows in the slip and on their seat, from the server's clock. It is read out at 30 and 10 seconds. In a room the browser's own 20 seconds are off. Your own steps after the draw still go on by themselves, but not while `holders` has someone else: then you press "Go on", so that they have time to press "Wait".
- **Slips,** by the approved table design, sections 7 and 8: "Waiting for Alexandra" with her time, "No answer is a no.", "Alexandra said no. Nothing was used.", "Waiting for Alexandra to discard", "The answer came too late.", "Maximilian orders the infection cards" with "See the cards", where the others see the order as it changes and cannot change it, and the slip when the match begins, which that document leaves to T57.
- **Seats.** Away or held by a bot: the shape lies flat with a bot sign. On your own: "A bot plays for you" and "Take back my seat". "Leave the match" with a question first: "A bot plays for you. You can come back with the same link. If the bot still has your seat at the end, the match does not count as a win for you." The notice on a held seat and the result say the same.
- **Wording.** "Against bots", "All games were against bots." and "No games against bots" in `split-numbers.tsx`, `game-box.tsx` and `lib/profile.ts`, with their Swedish. Texts inside Destination Göteborg stay.

What people see when it is not as usual: an empty lobby says to share the link or add a bot. Without a connection there is a banner, and the page asks again every 5 seconds. A full, started, closed or unknown room each says so. A finished match shows the result to everyone.

### Failures

| What can fail                          | What happens                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Two people act at once                 | One counts. The other gets 409 with the new position and "The match has moved on"                                  |
| An answer after the time               | The time's result is carried out first, also when the job is late. Then as above, with "The answer came too late." |
| A job is lost or runs twice            | The sweep takes over within about 75 seconds. A second run sees another version or deadline and stops              |
| The queue stands still                 | The sweep plays on, slowly                                                                                         |
| Someone is gone and holds an event     | At most 20 seconds in each bot's turn, until the seat is held after two missed turns                               |
| The receiver of an eighth card is gone | After 60 seconds the game discards for them, and the turn goes on where it stopped                                 |
| All people leave                       | The bots play to the end, and the result counts as left early for them                                             |
| The live connection is refused or lost | The page asks every 5 seconds                                                                                      |
| A match from before this version       | Loads with the new fields empty. A test keeps one that was saved by 1.7.0                                          |

### Tests

Seen to fail first. The names begin with the rule number where there is one, and `RULES_OF_T57` in `RuleCoverageTest` becomes empty and goes.

- Unit, `WaitingTest`: every row of the table in 1; the turn's clock stops and goes on with what was left; two discards share a clock; two "Wait" in turn order; a bot that gets an eighth card, after which the person's clock goes on once with what was left; "Wait" and then Airlift, with a yes and with a no, and "Wait" and then Forecast; `passes`, `silent` and `botTurn` are emptied when they should be.
- Unit, R12.8, R13.5 and R13.6. Taking back over a yes, over a no, and over a yes with a discard.
- Feature, `RoomTest`: create, join, a full room, a code that is wrong or in small letters, only the host adds bots, removes, sets the difficulty and starts; `normal` and `hard` are refused; a guest and a player without beta access get 404 on every address and are refused on the channel (403); a tester without a seat can open a room and join by its code, but gets 404 for the match and every move in it; a code from Destination Göteborg is unknown on every room address, and leaves that room's seats, state and version as they were.
- Feature, `PlayTogetherTest`, the "done when" of the task: two browsers in one match; a guest, with the game set to released in the test since guests cannot see a beta game; a lost connection that comes back to the current position; the receiver of an eighth card who is gone; a late answer; a missed turn, and the second one that gives the seat to a bot; a bot that takes over at the level easy during the match, and the person who takes the seat back; a match that every person leaves is played to its end.
- Feature, `TurnTimeTest`: the same job twice changes the match once; a job for an older version or deadline does nothing; a match where every job is lost is finished by the sweep.
- `SimultaneousMovesTest`: an answer and its deadline at the same moment.
- Feature, `PauseTest`: two people press "Wait" with the same version, in both orders, and both get their time in turn order; a press after the match has gone on is refused.
- A late yes with the right version, before any job or sweep has run: nothing is spent, and the time's result is carried out once.
- `MatchResultsTest`: a team win with one seat held by a bot and one that was taken back. Only the second counts as a win on the profile.
- The solo match gets exactly the fields of today, and a room those and the new ones. Neither has the seed or the order of a deck.
- Page: the order of a Forecast in two browsers; what each slip says to the asker, the asked and the others; the clock; picks that stay; no step by itself while another person holds an event; the lobby for a host and for others.
- Unchanged and green: all tests of the solo match, and all of Destination Göteborg but the changed wording.
- By hand before the second pull request: a whole match in two browsers at 1440 and 375 px with one bot, a tab closed in the middle, and the keyboard alone.

Before this work 961 tests of these two games pass and 1 is skipped (Four Fevers all, Destination Göteborg only its room and time tests).

### Documents and versions

`rules.md` (the times in R13.5, and the yes in R13.7), `table-design.md` (the times, what was "not built" and "not laid out"), the game's `CHANGELOG.md` with 1.13.0 and 1.14.0, `lang/sv.json`, `TODOS.md` (T57 ticked, the decisions written down), and `docs/adding-a-game.md` where it says how bots take over. The README stays, since it never names a beta game. No new source of art or data.

### Alternatives

- **Let the browsers keep the match going, as today.** The first one to answer would win. When the only browser left is closed, the match stops.
- **One deadline for each turn, as in Destination Göteborg.** The simplest, and it can be copied. But a teammate who thinks would use up your time, against R13.5.
- **A clock for each seat in a table of its own.** Easier to query, but only one clock runs at a time, and one column already holds it.
- **Play a whole turn at once when the time is up.** What the other game does. Here it could not ask a person or stop for an event, so it would need rules of its own.
- **Send the difficulty with "Start".** No new address, but the others would not see it before the match begins.
- **Give Four Fevers the level normal now, as easy with another name.** It hides the crash, and T58 would then change what a level means.

### Trade-offs

- Up to 1,700 lines exist twice until the shared parts move.
- A pause for an event makes a room slower than a solo match: with someone else holding one, you press "Go on" for each infection card.
- A bot's turn in a room takes some 10 to 20 seconds, since each step is a job.
- A solo match and a room have different ways to go on by themselves. One way for both would need a queue for solo matches.

### What can't be undone

Unfinished matches can be lost if this is taken back while people play in rooms. The code of today would still let them in to a room that has begun, but it knows no clocks, and the first move there would throw away who waits and who a bot plays for. So first stop new rooms, let the running ones end, and then revert. Matches without a move for 7 days are deleted for good, as always. Only beta testers can have rooms.

Nothing else: no table or column changes, results that are already stored stay, solo matches load as before, and nothing is sent to anyone.

### What's still uncertain

- Whether the four times feel right. Only play with people shows it.
- Whether pressing "Go on" for each infection card is tiresome when a teammate holds an event for a long time.
- Safari and a real phone. The tests and the check by hand use Chromium.

## Review record

Read once by gpt-6.3-astra on 2026-12-30: 11 points, all checked against the code and all fixed.

- F1: fixed: `EnsureOwnMatch` also checks the room, with a test that another game's code is unknown and leaves that room as it was. The middleware of today looks only at `game`.
- F2: fixed: a bot that must discard, answer or order goes before the turn in the table, and the person's time stands still meanwhile.
- F3: fixed: one order decides both the clock and the choices, and a question or a Forecast goes before "Wait".
- F4: fixed: "Wait" and "Do not play" have an action of their own that accepts every version of the same pause.
- F5: fixed: the time is checked under the lock when a move arrives, and a late move first carries out what the time led to.
- F6: fixed: "What can't be undone" was wrong. It now says how to revert without losing matches in rooms.
- F7: fixed: the addresses moved to the second pull request, together with the pages.
- F8: fixed: the others see the order of a Forecast as it changes. When time is up the first order counts.
- F9: fixed: leaving, a held seat and the result say that the match does not count as a win while a bot has the seat.
- F10: fixed: the tests tell a tester without a seat from someone without beta access, and expect 403 for a channel.
- F11: fixed: the new fields are sent only for rooms.
