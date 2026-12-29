# T56: see what you have done, take it back, and read every role

Task T56, issue [#117](https://github.com/bjorkgard/destination/issues/117). Branch `feat/four-fevers-turn-checklist`.

## ELI5

On your turn in Four Fevers you have four actions. Today four small rings fill up, but nothing says what you did.

After this step the game lists it: "1. You moved to Athens. 2. You treated Moss in Athens." Each finished part of the turn gets a check mark.

If you regret an action you can take it back, one at a time, until you draw cards. Then something hidden has been turned over, and it is too late.

A press on any player shows their role card: what the role can do, what costs an action and what happens by itself. The roles that nobody has are there too.

The slips where a teammate asks you something, where you make the match wait, and where you throw cards away get their finished words.

It is still drawn with flat shapes. Only people with beta access see it.

## Before → after

| Before                                                                   | After                                                                                                    |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Four rings fill up, without words                                        | A numbered list of the actions taken this turn, for you, and for a bot whose turn stops while you decide |
| A wrong press costs an action                                            | "Take back" undoes your last action, again and again, until you draw                                     |
| A press on a seat shows the name of the role and the cards               | It also shows what the role does                                                                         |
| Nobody can see which cities the Quarantine Specialist protects           | The role card names them, and can show them on the map                                                   |
| A question says who asks and what                                        | It also says what happens to your pawn or your hand if you say yes                                       |
| After "Wait" the button goes away, and nothing says that the match waits | The slip says "The match waits for you", and the button that goes on says "Do not play"                  |
| The discard slip counts the cards                                        | It also names the cards that you are about to throw away                                                 |

One fault from T55 goes too: if you stop after one action, all four rings fill. The table design says that the unused ones stay empty.

## Why it matters

A new player should be able to sit down without reading rules. Two things stop that today: you cannot find out what a role does anywhere in the game, and one wrong press is final. T57 (rooms) waits for this task.

## What caused this work

T55, the playable board, is merged and left ticks, role cards and undo to T56. It is the next task of Four Fevers in `TODOS.md`. That task also asks a question that only the owner can answer: may a player undo?

## Big decisions

1. **May you take back an action?** Pick: yes, one at a time back to the start of your turn, until you press "Draw 2 cards". No hidden card is turned over before that press, so taking back gives no secret knowledge. One thing is random: which card a bot throws away when you give it an eighth. Taking back and giving again can change it. The other ways are no undo, or only the last action.
2. **Playing an event card ends the chance to take back what came before it.** Pick: yes. The approved table design says that a spent event is never taken back, and Forecast shows hidden cards. You can still take back actions that you make after the event. The other way is to allow it for the three events that show nothing, which makes the rule harder to explain.
3. **The list of taken actions lies in the sheet behind the rings, and first in the "Actions" slip where that is a button.** Pick: yes, as the approved table design says. On wide screens "Take back" also stands in the checklist itself, where there is an empty place today.
4. **"Show protected cities" for the Quarantine Specialist is part of this task.** Pick: yes. The approved table design puts it on the role card.
5. **Bigger outcome (recommended off): a guided first turn.** The first time someone plays, the game points at one good move for their role, says why, and lets them do it. That is what would let a whole family start without the one who knows the rules. It takes a hint from the bot, a few texts for each role and a memory of who has seen it. A task of its own, after the normal bot (T58) can explain its moves.

## Implementation plan

The page already lists what can be done and why the rest cannot. What is missing is the past of the turn, a way back, and the text of the roles. The one idea: **"take back" is one more entry in the server's list of legal actions**, so it uses the same sending, version check and failure handling as every other move. The server keeps the positions from before each action of the turn, about 2 KB each, beside the position it already saves. No table, route or dependency is added, and the rules engine does not change. The only text deleted is the note "Stop early and go on to the draw", which gives its place to "Take back" once an action is taken.

### Owner's words

- Nathanael, 2026-12-29: "Create a branch for issue #117 and start a review" → does it

### Day one

The first build is this branch, run locally. After a merge and a deploy it is on the site, for people with beta access.

| Action                   | Frequency        | Source        | Feature         | Route                            | First build | Check                                    |
| ------------------------ | ---------------- | ------------- | --------------- | -------------------------------- | ----------- | ---------------------------------------- |
| See what I have done     | Every turn       | owner words 1 | Taken actions   | A match, press the rings         | This branch | Two actions give two numbered lines      |
| Take back an action      | Some turns       | owner words 1 | "Take back"     | The checklist, the sheet or slip | This branch | The pawn, the card and the ring are back |
| Read a role              | First matches    | owner words 1 | Role card       | Press any seat                   | This branch | All seven roles say what they do         |
| Answer, wait and discard | A few in a match | owner words 1 | The three slips | A match with two bots            | This branch | Each says what happens next              |

### What exists and is reused

- `rows()` in `lib/choices.ts` already shows the actions open now, and why the others are not. It stays as it is.
- `tell()` in `lib/events.ts` already has a sentence for every action. The list of taken actions uses it.
- `Rings`, the sheet "Since your last move", the sheet `Player` and the slips `QuestionSlip`, `PauseSlip` and `DiscardSlip`.
- `PlayAction`: the lock, the version check, and its present way to handle a choice that the engine does not know (`GoOn` for another seat).
- `MatchState`: what is saved between two moves. `linksOf()` in `lib/facts.ts`: the neighbours of a city.

### Files on the server

Under `app/Games/FourFevers/`.

| File                                                     | Change                                                                                                                                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Actions/TakeBack.php` (new)                             | An empty action, as `Pass` is                                                                                                                                                                        |
| `MatchState.php`                                         | `earlier`: the positions before each action of the turn, saved as `earlier` in the state. A saved match without it has none. `personActions()`: the engine's list, with `TakeBack` last when allowed |
| `Actions/PlayAction.php`                                 | Reads the list from `MatchState`. `TakeBack` puts back the last earlier position and adds the event `action_taken_back`. After every other move it updates `earlier`                                 |
| `TakenActions.php` (new)                                 | From the events since the last `turn_started`: those that spent an action, without the ones taken back                                                                                               |
| `Http/Resources/MatchResource.php`                       | `taken`: that list. `legalActions` from `MatchState`                                                                                                                                                 |
| `docs/rules.md`                                          | R13.7: what can be taken back, and until when                                                                                                                                                        |
| `docs/table-design.md`, `FourFevers.php`, `CHANGELOG.md` | What was "not laid out" and now is. Version 1.9.0                                                                                                                                                    |

**When `earlier` changes.** The seat has the turn both before and after the move:

| The move                                                                                           | `earlier`                        |
| -------------------------------------------------------------------------------------------------- | -------------------------------- |
| An event card was played in it, by anyone. A bot can play one instead of discarding an eighth card | Emptied. This is checked first   |
| Left fewer actions than before, also through a bot's yes                                           | Gets the position from before it |
| A discard, after a shared card gave an eighth                                                      | Stays                            |
| Taking back                                                                                        | Loses its last one               |
| Anything else: the draw, going on, the end of the match                                            | Emptied                          |

`TakeBack` is legal for the seat that has the turn and that the match waits for, in the phases `actions` and `draw`, while `earlier` is not empty. So "End actions" can be taken back too, if the draw that follows it did not arrive. The actions before it stay, and the button shows also when the list is empty.

**Which events spent an action.** `pawn_moved` and `pawn_moved_by_other` unless the kind is `airlift`, `station_built` unless `event_played` stands right before it, `fever_treated`, `card_shared`, `cure_found` and `event_stored`. `action_taken_back` removes the last one, or the pass if that was last. A pass is not an action: it is not in the list and fills no ring. The rings count the list, and no longer the actions left.

The events are never deleted. The page finds what is new by their number, so a number that comes back would be missed. "You took back your last action" is therefore also what a screen reader hears.

### Files on the page

Under `resources/js/games/four-fevers/`.

| File                                                          | Change                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `types.ts`, `lib/choices.ts`, `lib/events.ts`                 | `taken`, the action `take_back` and the event `action_taken_back`                                                                                                                                                                                                        |
| `lib/roles.ts` (new)                                          | For each role its abilities, each marked "Takes an action", "Changes an action" or "By itself". From R11, in our own words                                                                                                                                               |
| `components/taken.tsx` (new)                                  | The numbered list, and the button "Take back" whenever it is legal                                                                                                                                                                                                       |
| `components/turn.tsx`                                         | The rings count the list. A check mark before a finished step, said as "done". "Take back" in the empty place beside "End actions" and "Draw 2 cards" on wide screens with the list                                                                                      |
| `components/slip-choices.tsx`, `components/sheets.tsx`        | `Taken` first in the "Actions" slip and in the sheet behind the rings. That sheet is then called "This turn", with "Since your last move" as its second part                                                                                                             |
| `components/sheets.tsx`                                       | `Player` begins with the abilities of the role. For the Quarantine Specialist also the names of the protected cities and "Show protected cities". Last, "The other roles": a folded list of the roles that nobody has, so that all seven can be read in a match with two |
| `lib/facts.ts`, `components/world-map.tsx`, `pages/match.tsx` | The protected cities, a dotted mark for them, and a state that the next press or position ends                                                                                                                                                                           |
| `components/slip-pauses.tsx`                                  | The finished question, "Wait" and discard, see below                                                                                                                                                                                                                     |

Elsewhere: `lang/sv.json`, the saved answers, `TODOS.md` (T56 ticked, the decision written down, and a line in T57, see "What is left"), and `graphify-out/`. `README.md` stays, since it never names a beta game.

### The finished slips

- **A question to you.** Title as now. Under it what a yes does: "Your pawn leaves Riga." or "You get the Riga card and have 8 cards. You then discard 1." And always "If you say no, nothing is used."
- **"Wait".** Before: as now. After: "The match waits for you.", without a clock, and "Do not play" instead of "Go on". On your own turn the button still says "Go on", since nobody waits.
- **More than 7 cards.** Title and count as now, then the chosen cards by name: "You throw away Riga and Porto." If a shared card caused it, "Take back" is in the checklist.

### What people see

- **First:** the board is as before. After the first action a ring fills, and "Take back" appears.
- **Nothing taken:** no list and no button. The sheet says "No action taken yet".
- **Sending:** "Take back" is busy, as every button that sends a move. **Failure:** the messages that exist.
- **A bot's turn:** when it stops for you, its taken actions, without a button. Turns that bots finish in one go are told in "Since your last move", which already names whose turn each part is.
- **Finished:** the steps have their check marks until the next turn begins.
- **Words, not only shapes:** the check mark has "done" for screen readers, and an ability says in words if it takes an action. After taking back, the focus goes to the first row that can be used, as after any move.

### Failures

| What can fail                                               | What happens                                                                                              |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| "Take back" pressed twice, or in two tabs                   | The second has an old version: 409 and the newest position. Never two actions back                        |
| No answer                                                   | The page looks at the position, as for every move                                                         |
| A match that was saved before this version                  | It has no `earlier`, so taking back begins with the next action                                           |
| A bot said yes to a shared card and threw one away          | The whole step goes back, in both hands and the discard pile                                              |
| A cure, or the Medic clearing a city                        | Goes back with the action. A fourth cure ends the match and stores the result, so it cannot be taken back |
| The version is rolled back                                  | The old code ignores `earlier`, and its page leaves out events that it does not know                      |
| A move is changed in a way that forgets to update `earlier` | The test that takes back every action of whole matches fails                                              |

### Tests

Written first in each step.

- **Taking back is exact.** For every kind of action that costs one, play it through `PlayAction` and take it back: the position is the same as before, decks and all. Four in a row go back to the start of the turn.
- **Never after something hidden.** Not after the draw, after any of the five events, after a shared card that made a bot play an event, on a bot's turn, during a question or a Forecast, or when the match is over. A stranger gets 404 as now, and a place that is not in the list gets 422.
- **The list is true.** In matches from fixed seeds the number of taken actions equals 4 minus the actions left, after every action and every taking back, until the turn is stopped early. Stopping after no action and after one leaves the list as it was, and taking the stop back too. Airlift and Government Grant take no action, so they are not in the list.
- **Old matches.** The match saved by 1.7.0 loads and is played on to its next action, which can be taken back.
- **Nothing leaks.** `earlier`, the seed and the decks are not in the answer.
- **Saved answers.** Three new ones: after two actions, after taking back, and at the draw. They are played through `PlayAction`, since the present ones come from the engine alone and have no earlier positions. Every place in `legalActions` can still be reached.
- **Page:** rings, check marks and their words, the list, the button only when it is legal, all seven roles to read in a match with two, on anyone's turn and in both languages, the protected cities, and the three slips in each of their forms.
- **By hand, in the browser:** a whole match with taking back, at 1440 x 900, 1024 x 768, 768 x 1024, 375 x 812, 360 x 640 and 640 x 360, by day and evening, in both languages, and one turn with only the keyboard.

The task is done when a tester who has not read the rules can say what they may do and what each role does. I cannot test that. It needs a person that the owner chooses, before the merge.

### Steps

A commit for each.

1. Server: `TakeBack`, `earlier`, `taken`, R13.7 and the saved answers.
2. Page: types, texts, the list and "Take back". Measured at every size before anything else is added.
3. Role cards and the protected cities.
4. The three slips.
5. Swedish, keyboard, screen reader texts, forced colours and 200% text.
6. Whole matches by hand, then version, changelog, table design, `TODOS.md`, Pint, the code graph and the whole test suite.

### What is left

- **T57:** another person's yes, or an event that another person plays in your turn. Whether that can be taken back is written into T57 as an open question. Until then no match has two people.
- **T63:** drawn role cards and symbols. **T69:** the log of the whole match and the button to it.

### Prior art & build-vs-reuse

- **Q1, what exists:** the approved table design, `legalActions` with its version check, and the event texts. Destination Göteborg has no undo.
- **Q2:** reuse all three. Build only the earlier positions, the list and the role texts. No package.
- **Q3, strongest evidence against:** the narrow column and the phone's turn row were measured full in T45 and T55. So the button stands there only where a place is empty, and step 2 measures first.
- **Q4, what the research changed:**

| Decision                              | Changed (yes/no) | Origin                   | Note                                                                               |
| ------------------------------------- | ---------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| Undo until a hidden card is turned    | no               | internal peer/code audit | Unchanged (justified): the engine draws nothing and shuffles nothing before that   |
| An event ends the chance to take back | yes              | internal peer/code audit | The table design says that a spent event is never taken back                       |
| Events are added and never deleted    | yes              | internal peer/code audit | The page finds news by event number, so deleted numbers would hide what comes next |

External decision shifts: 0

- **Q5, where it stopped:** one pass, no outside calls. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because every part has a working model in this repository.

### Alternatives

- **Play the turn again from its start instead of saving positions.** Saves 2 to 9 KB for a match in play, but the actions are not stored today, only what they caused, and every change to the engine could make an old turn come out differently.
- **An action in the engine that reverses each kind of move.** Twelve reversals to write and keep true, against one saved position.
- **A route of its own for taking back.** Would need its own lock, version check and failure messages. As an entry in the list it has them.
- **Confirm each action instead.** The slip already does, and a wrong decision is not a wrong press.
- **Only "start the turn over".** One saved position and one button, but it throws away three good actions for one bad.

### Trade-offs

- Up to four more positions, about 9 KB, in the saved state of a match in the middle of a turn. The draw empties them.
- One more query for each answer, for the events of the turn. Someone who moves and takes back again and again makes that list and the stored events longer, without a limit. Each time is a press by a person and adds a few short rows, which go when the match is deleted. A limit can come if it is ever seen.
- On phones "Take back" is two presses away, in the slip or the sheet, since the turn row has no room.
- Other games get no undo from this. If a second one wants it, it can move to the platform then.

### What can't be undone

No stored data is lost, no message is sent and nobody gets more access. Matches in play can be read by the old version after a revert. Two things stay:

- **Results of matches that were won with the help of taking back.** They count in the profile and the lobby like others.
- **Version 1.9.0 in the game catalog.** `games:sync` refuses an older one until it is run with `--allow-downgrade`.

### What's still uncertain

- Whether "Take back" fits beside "Draw 2 cards" in the 296 px column in Swedish. If not, it stands only in the sheet there, and I say so.
- Whether a tester finds "Take back" on a phone. The test with a person shows it.

## Review record

- F1: fixed: an event card played by anyone in the same request empties the earlier positions, and this is checked first. A test covers it, beside a plain discard by a bot
- F2: fixed: a pass is not in the list and fills no ring, the rings count the list, and the button shows whenever it is legal. This also mends a fault from T55
- F3: fixed: the player sheet ends with the roles that nobody has, so all seven can be read
- F4: fixed: the plan says that only a bot's turn that stops for you has a list. Finished turns are told in "Since your last move"
- F5: fixed: the new saved answers are played through `PlayAction`, and the old match is played on to its next action
- F6: fixed: the cost is in the trade-offs. The list still comes from the events, since a second copy in the state could disagree with them
