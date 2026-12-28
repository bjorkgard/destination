# T55: a plain board you can play on

Task T55, issue [#116](https://github.com/bjorkgard/destination/issues/116). Branch `feat/four-fevers-playable-board`.

## ELI5

Four Fevers can be played by the server, but a person only sees a page that says "The board is not drawn yet".

After this step you see the world map with its cities, links, diseases, pawns and stations. Around it lie the players, the tracks, the decks and your cards.

You press a city to travel there, or pick from a list of what you can do now. Things you cannot do stay in the list and say why.

When you have to choose, a slip of paper asks you: play an event, wait, go on, throw cards away or answer a teammate.

It works with a mouse, a finger and a keyboard, and a screen reader hears what happens.

It is drawn with flat shapes. The beautiful map, cards and pieces come in later tasks. Only people with beta access see it.

## Before → after

| Before                                                  | After                                                                                   |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| The match page has four numbers and no way to move      | A whole solo match can be played on the page                                            |
| The front page has no link to start a match             | A "Play" button leads to the start page                                                 |
| The game says that it cannot be played yet              | A real description, in English and Swedish                                              |
| Your turn would need about 21 forced presses in a match | Only "Draw 2 cards" is a press. The other steps go on by themselves when nobody can act |
| City names exist only in English                        | The ten Swedish names that differ are in place                                          |

## Why it matters

This is the first time anyone can play Four Fevers. T56 (checklist and role cards), T61 (the map), T62 (the pieces) and T57 (rooms) all build on this page, and only play can show if the bots' pauses feel right.

## What caused this work

T45 (table design) and T54 (solo match on the server) are merged, so nothing blocks T55. It is the next task of Four Fevers in `TODOS.md`.

## Big decisions

1. **Steps where nobody can choose go on by themselves.** Pick: yes, with about one second between them and a button that skips the wait. The approved table design says so. In 60 trial matches with three seats, one seat met 21 such steps in a match on average and 40 at most, with the draw counted in. "Draw 2 cards" stays a press. The other way is a press for each step.
2. **When you hold an event in a bot's turn, the match waits 20 seconds and then goes on.** Pick: yes. The slip has "Play", "Wait" and "Go on". "Wait", or beginning to play the event, stops the clock until you decide. "Go on" passes this one step. The cross folds the slip: the steps of that turn then go on with one second between them, your card stays lit, and a press on it opens the slip again. One bot turn can have five such stops or more, so doing nothing at all could take 100 seconds. 20 seconds is the least that the accessibility rules (WCAG 2.2.1) allow for a warning. The other way is no clock at all in a solo match: calmer, but then "Wait", which the task asks for, does nothing.
3. **A list "Since your last move" is part of this task.** Pick: yes. The bots play their whole turn in one answer, so without words you see a changed map and not why. The same sentences are read to screen readers, so it costs one sheet. The full log for the whole match stays in T69.
4. **Zoom with buttons, not with two fingers.** Pick: yes. "Close view" and "Whole map" plus ordinary scrolling reach everything, and Destination Göteborg does the same. The table design mentions two fingers but never tried it. It can come with the drawn map (T61).
5. **Four Fevers gets its own copy of small helpers.** Pick: yes. A game may not import from another, and `TODOS.md` (T57) proposes to copy now and move shared parts when both games show what is truly the same. The other way is to move them to the platform now, which also changes Destination Göteborg.
6. **One pull request, with a commit for each step.** Pick: yes. A board that cannot finish a match is not worth merging. It will be large, about 3,000 lines with tests (an estimate from Destination Göteborg's page, which has far more).
7. **Bigger outcome (recommended off): the table teaches you to win.** Before you end your turn it shows which cities would break out next and what each teammate could do about it, so that a new player can win the first evening without reading rules. That would matter more than any drawing. It takes a threat count that the normal bot (T58) needs anyway, a hint line and a switch to turn it off. A task of its own after T58.

## Implementation plan

The server already sends the whole open position, every legal move and what has happened. The page draws none of it. The one idea: **the page knows no rules**. Every button stands for a place in the server's list `legalActions`, and one file sorts that list into rows, cities and choices. Around it come a map drawn as SVG, the parts of the table, one slip and a few sheets. On the server only the price of a move, three fields, the map and the fixed numbers are added. The status page is deleted. No table, route, dependency or rule changes.

### Owner's words

- Nathanael, 2026-12-28: "Create a branch for issue #116 and start a review" → does it

### Day one

The first build is this branch, run locally. After a merge and a deploy it is on the site, for people with beta access.

| Action                       | Frequency        | Source        | Feature              | Route                                 | First build | Check                                                           |
| ---------------------------- | ---------------- | ------------- | -------------------- | ------------------------------------- | ----------- | --------------------------------------------------------------- |
| Start a match                | Each match       | owner words 1 | Front and start page | `/games/four-fevers`, then "Play"     | This branch | From the lobby to the board without typing an address           |
| Travel to a city             | Most turns       | owner words 1 | Map and slip         | A match with two bots                 | This branch | Press a city, then one button. The price shows before the press |
| Treat, build, share and cure | Most turns       | owner words 1 | The six rows         | The same match                        | This branch | A row that cannot be used says why                              |
| Follow the bots              | Every turn       | owner words 1 | Since your last move | The same match                        | This branch | Every change on the map has a sentence in the list              |
| Play an event                | A few in a match | owner words 1 | The slip at a pause  | The same match, with an event in hand | This branch | Play, wait and go on each do what they say                      |
| Play on a phone              | Often            | owner words 1 | The phone's layout   | The same match at 375 x 812           | This branch | A whole match, and the page never scrolls sideways              |

### What exists and is reused

- `MatchResource`, the routes `matches.state.show` and `matches.actions.store`, 409 with the current position for an old version, and 422 for a move that is not possible.
- `map.json` with places, links, curves, edges and name places at four scales. T47 decided that the server sends it with the page.
- `app/Games/FourFevers/docs/table-design.md`: places, sizes, texts, states and keyboard order. This plan does not repeat them. "Section" below means that file.
- Platform: `TableSurface` with its lamp, `lampTarget`, `PaperPanel`, `SheetDialog`, `TactileButton`, `PlayingCard`, `useAnnouncements`, `useFocusFallback`, `useArrival`, `inTime()`, `reloadIfGated()`, `SoundButton`, and the `table-*` variants in `app.css`.
- Pattern: Destination Göteborg's match page for sending, a lost answer and focus, and `renderToStaticMarkup` in its tests.

`useUpdates` is not used: nobody else changes a solo match, and T57 adds it.

### Files on the server

Under `app/Games/FourFevers/`.

| File                                   | Change                                                                                                                                                                                                                                                                                       |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Http/Resources/MatchResource.php`     | Each move also gets `cost`, the card it takes, from `Movement::cardFor()`. A flight's price is otherwise not in the list. And three open facts that the texts need: `infectionCardsLeft` ("Turn card 1 of 3"), `epidemicsLeft` ("Epidemic 1 of 2"), `isStationFlightUsed` ("Used this turn") |
| `Http/Controllers/MatchController.php` | `show` also sends `map` (cities, links, and the name places for the visitor's language) and `rules` (the fixed numbers and the match's number of Epidemic cards). `rules` replaces `totals`                                                                                                  |
| `FourFevers.php`, `CHANGELOG.md`       | 1.8.0 and the final description                                                                                                                                                                                                                                                              |
| `docs/table-design.md`                 | What T55 tried: sizes at 14 px, low laptops, and every place where the page differs                                                                                                                                                                                                          |

The map and the rules are sent once with the page and never with a move.

**Description.** "Hold back four diseases together. The whole team wins or loses against the game." In Swedish: "Håll tillbaka fyra sjukdomar tillsammans. Hela laget vinner eller förlorar mot spelet."

### Files on the page

Under `resources/js/games/four-fevers/`.

| File                                                                       | What it does                                                                                                                                                |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts` (new)                                                           | The position, the map, the 12 kinds of action and the events, as the server sends them                                                                      |
| `lib/choices.ts` (new)                                                     | Sorts `legalActions`: the six rows with their reasons, the ways to each city, treatments, trades, cures, events, discards. Each ends in a place in the list |
| `lib/moment.ts` (new)                                                      | Which slip shows, what the lamp is on, and whether the match goes on by itself                                                                              |
| `lib/events.ts` (new)                                                      | One sentence for each kind of event. Used by the list, the screen reader and the reason for a loss                                                          |
| `lib/map-view.ts` (new)                                                    | Scale, name places, cities near a press, and what must show for a picked city                                                                               |
| `components/world-map.tsx` (new)                                           | The map as SVG: links, cities, counts, pawns, stations, white lines, names and the names at the edge                                                        |
| `components/fever.tsx` (new)                                               | The four shapes with their numbers                                                                                                                          |
| `components/table.tsx` (new)                                               | The grid: where each part lies at each size, from media queries                                                                                             |
| `components/seats.tsx`, `state-of-world.tsx`, `turn.tsx`, `hand.tsx` (new) | Seats, then tracks, decks and fevers, then the three steps with "Actions" and "End actions", then the cards                                                 |
| `components/actions.tsx`, `slip.tsx` (new)                                 | The six rows, and the one slip for every choice and pause                                                                                                   |
| `components/sheets.tsx` (new)                                              | Cities, a player's hand and role name, both discard piles, tracks and fevers, "Since your last move", Forecast and Resilient Population                     |
| `components/result.tsx` (new)                                              | Won or lost and why, "See the board", "Play again"                                                                                                          |
| `use-match.ts` (new)                                                       | Sends a move, handles every failure, and goes on by itself                                                                                                  |
| `pages/match.tsx`                                                          | Replaced: puts the parts together                                                                                                                           |
| `pages/front.tsx`, `pages/play.tsx`                                        | "Play" on the front page. The table's buttons on both                                                                                                       |

Elsewhere: `resources/css/app.css` (the four fever colours, the land tints and the board's colours from section 9, under a class of the game), `lang/sv.json` (the texts of section 14, roles, events and ten city names), `lang/sv/games.php`, `TODOS.md` (T55 ticked), and `graphify-out/`. `README.md` stays, since it never names a beta game.

### From a press to a move

1. Press a city, a card or a row. `choices.ts` gives the legal ways, cheapest first (section 7). One way: the slip has one button. Several ways to travel: radio buttons, with the cheapest chosen. **The card that pays for the Operations Expert's flight, the station that moves and the card for Resilient Population are never chosen for you**, and the button waits until you have.
2. No legal way: the slip has the city's facts and no button.
3. The button sends `version` and the place in the list. For a Forecast also the cards that it shows, in your order: six, or fewer when the deck has fewer.
4. The answer replaces the position. The page says what happened, and the focus goes to the turn's first row that can be used.

A cure is the one choice with several cards: the page finds the entry whose cards are exactly those chosen. A press near two or more cities gives a short list. The nearest is never picked in silence.

### When the match goes on by itself

It does so when the only legal action is `go_on` and the phase is not the draw, and after 20 seconds in a bot's turn when you hold an event that fits. The clock stands still while a sheet is open, a move is being sent, a message about a failure shows, or the browser tab is hidden. It stops for good at that pause when you press "Wait" or begin to play an event, also while you pick a pawn or a city on the map. A folded slip opens again by itself for a question to you, and on the next bot's turn. `go_on` carries the version, so a late one is refused and passes no second pause.

**"Since your last move" survives these steps.** The server counts an automatic `go_on` as your last move, so its answer alone would forget what came before. The page keeps the version of the last move that you chose, adds new events by their number, and empties the list only at your next own move. Only what is new is read out, as one message for each answer, since the shared helper keeps three messages. After a full reload the list starts at the last step that was sent.

### What is left to later tasks

| Left out                                                                    | Task     |
| --------------------------------------------------------------------------- | -------- |
| Ticks and the names of taken actions, role cards with their abilities, undo | T56      |
| Clocks for each player, a live connection, away and taken-over seats        | T57      |
| Drawn land, pieces, cards and pawns                                         | T61–T63  |
| Moving pawns, vehicles, a chain shown step by step                          | T64, T65 |
| Sounds of the game, chat, the whole match's log                             | T67, T69 |

Land is the calm ground with the region's tint. The chain of outbreaks is told in words, in order.

### Steps

Tests first in each step. A commit for each.

1. Server: `cost`, three fields, `map`, `rules`, and the saved answers that the page's tests read.
2. `types.ts`, `choices.ts`, `events.ts`, `moment.ts`, `map-view.ts`.
3. The empty table at every size, measured in the browser before anything is moved in. The 14 px trial happens here.
4. The map.
5. Seats, state of the world, turn and hand.
6. Actions, slip and sheets, with `use-match.ts`. From here a match can be played.
7. Result, front page, start page, description, Swedish.
8. Keyboard, screen reader texts, reduced motion, 200% text, forced colours.
9. Play whole matches, fix, then version, changelog, table design, `TODOS.md`, Pint, the code graph and the whole test suite.

### Failures

| What can fail                                              | What happens                                                                                                                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No answer in 10 seconds, or offline                        | The page fetches the position. If the move was played, it shows. If not, "Try again" sends the same                                                                                                           |
| Old version, such as the same match in two tabs            | 409: the new position shows with "The match had moved on"                                                                                                                                                     |
| The move is not possible (422)                             | The slip stays with the reason, and the position is fetched                                                                                                                                                   |
| Session expired, match gone, beta access lost              | A message with a way on. A 404, which is also the answer when beta access is lost, stops all clocks and retries and leads to the lobby. `reloadIfGated()` handles only the shared password (401)              |
| A double press                                             | The button is busy from the first. A second has an old version                                                                                                                                                |
| The page is closed in the middle of a turn                 | The lobby lists the match, and the page opens at the same position                                                                                                                                            |
| The server sends an action or event the page does not know | TypeScript and the test of saved answers fail first. In a running page an unknown event is left out                                                                                                           |
| The clock runs out while you read                          | That chance to play is gone, and it can matter: the reshuffle can hide the card you wanted out, and the next city can lose the match. So the time left shows in the slip, it is read out, and "Wait" stops it |

### Tests

- **Every legal move can be reached.** The most important one. Saved answers from the server cover all 12 kinds of action. For each, every place in `legalActions` is reached by a path through rows, cities and slips, and no path leads anywhere else.
- **The saved answers are true.** A PHP test builds the same positions and compares the shape of `MatchResource` with the files, so the page's types cannot drift from the server.
- **Reasons:** each row in section 7 that cannot be used gives its text, including the Scientist's 4 cards and the Researcher's trades.
- **Going on by itself:** `go_on` alone goes on, the draw does not, an event in a bot's turn waits 20 seconds, and "Wait", an open sheet, a failure or a hidden tab stops it. So does starting to play Airlift just before the time is out. Folding, opening again, a question and the next turn, over several answers. Fake clock.
- **Failures:** each row above that the page handles, with a faked answer, and beta access lost while a move is being sent.
- **What happened:** a draw, an outbreak and several automatic steps all stay in the list, also after a retry, and an answer with more than three events is read out whole and in order.
- **Choices that cost:** no button before the card or the station is chosen, also for Government Grant. A free link, a direct flight and a Dispatcher's charter flight name the right card. A Forecast of three cards can be ordered and sent.
- **Events:** every type that the engine makes has a sentence in both languages. The list of types comes from the saved answers and a search of the engine's code.
- **Map:** all 48 cities and 90 links are drawn, the three links over the edge have both ends, a press between two cities gives a list, and Swedish names use their own places.
- **Markup:** names and roles of all groups in section 13, a barred row is `aria-disabled` with its reason, and no meaning by colour alone.
- **Server:** `map` and `rules` come with the page and not with a move, `cost` and the three fields are right, and neither the seed nor a deck is in the page. Front page and lobby show the new description.
- **By hand, in the browser:** whole matches at 1440 x 900 and 375 x 812, one of them with only the keyboard. Every state that a match reaches looked at there and at 1024 x 768, 768 x 1024, 1366 x 650, 360 x 640 and 640 x 360, day and evening, in both languages.

Two checks need the owner: a real phone, and a real screen reader (VoiceOver). "Done when a person plays a whole match" is ticked first when the owner has done so.

### Prior art & build-vs-reuse

- **Q1, what exists:** Destination Göteborg's match page in this repository, the approved table design, and the platform's table parts.
- **Q2:** reuse the platform parts, follow the pattern for sending and focus, and build the map, the choices and the slip. No map or gesture package: 48 points and 90 lines are plain SVG, and scrolling is the browser's own.
- **Q3, strongest evidence against:** the layout was measured with flat shapes on a trial page and never with real texts at 14 px. So step 3 measures empty parts at every size first.
- **Q4, what the research changed:**

| Decision                                     | Changed (yes/no) | Origin                   | Note                                                             |
| -------------------------------------------- | ---------------- | ------------------------ | ---------------------------------------------------------------- |
| Steps without a choice go on by themselves   | no               | internal peer/code audit | Unchanged (justified): 21 forced presses for one seat in a match |
| Choices are grouped, never a plain list      | yes              | internal peer/code audit | The longest list had 483 actions, 41 KB, in 60 matches           |
| `cost` and three more fields from the server | yes              | internal peer/code audit | Texts of the design cannot be written from today's answer        |

External decision shifts: 0

- **Q5, where it stopped:** one pass, no outside calls. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the layout is approved and each part has a working model in this repository.

### Alternatives

- **A list of plain buttons, one for each legal action.** Much less code, and every move would work. But several hundred buttons are not a board, and T56 would throw it away.
- **Work out the legal moves in the page.** Quicker answers to a press, but the rules would live in two places and drift apart.
- **Draw the map on a canvas, or with the map package that the city flight uses.** Faster for thousands of things. Here there are few, and SVG can be styled, scaled and tested as markup.
- **Make each city on the map a button.** Simple for the keyboard, but 48 Tab stops, and on a phone the cities are 33 px apart, under the 44 px that a target needs. The sheet "Cities" is the equal way in.
- **Import `map.json` in the page.** T47 decided against it: it would be built into a public file while the game is beta.

### Trade-offs

- The longest list of moves in 60 matches with three seats was 483, 41 KB before compression. It can be longer: an Operations Expert with Airlift, Government Grant and five city cards has 675 of those alone in a match with four. Most positions have far less.
- The page shows the end of a bot's turn at once. You read what happened instead of seeing it, until T64 and T65.
- Helpers for layout and focus exist twice until T57.
- Texts and colours for the beta game are in the site's shared files, as those of T54 are.

### What can't be undone

No stored data changes form, no message is sent, and only beta testers see the page. A revert brings back the status page. Matches in play stay saved, but cannot be played until there is a board again, and are deleted 7 days after their last move. Two things stay:

- **Results of matches that were finished on the board.** They count in the profile and the lobby, also if a fault in the page made someone lose.
- **Version 1.8.0 in the game catalog.** `games:sync` refuses an older one until it is run with `--allow-downgrade`, as after T54.

### What's still uncertain

- Whether 14 px fits on phones: seats, the numbers row and card names are the likely places where it does not. I then ask for an exception, with pictures, and do not decide it myself.
- Whether 20 seconds in a bot's turn feels long. "Go on" skips it, and the number is one constant.
- Whether low laptops (1366 x 650) are good enough without city names on the whole map. If not, I propose a change with pictures.
- How it is on a real phone and with a real screen reader.

## Review record

Read once by gpt-6.3-astra on 2026-12-28. Its claims about the code were checked and are right.

- F1: fixed: beginning to play an event stops the clock, with a test, and the plan says what a missed pause can cost
- F2: fixed: the cross folds the slip and the card opens it again, "Go on" is separate, and folded steps take one second
- F3: fixed: the page keeps the version of the last chosen move and adds events by number
- F4: fixed: one message for each answer, with a test of more than three events
- F5: fixed: the paying card, the station that moves and the card taken out are never chosen beforehand
- F6: fixed: the server sends the price of each move as `cost`
- F7: fixed: a Forecast sends the cards it shows, with a test of three
- F8: fixed: a 404 stops clocks and retries and leads to the lobby, with a test
- F9: fixed: 41 KB is named as the largest that was measured, and the plan says how it can be longer
