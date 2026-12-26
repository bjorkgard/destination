# One table for the whole match

Task T33, issue [#34](https://github.com/bjorkgard/destination/issues/34). Branch `feat/cohesive-game-screen`.

## ELI5

Today the match page is a map with a white panel beside it. The panel has tabs, and you switch between them to draw, claim, see your trips or see the others.

After this there is one wooden table. The board lies in the middle, the players sit along the top, the cards lie beside the board and your hand lies at the bottom edge. The tabs are gone.

When you pick something, a small slip of paper appears with the price and one button. A lamp shines on what matters now: your hand, the player whose turn it is, or the route you picked.

Things you need less often, such as the list of routes and what happened since your last move, open as a sheet on top and close again.

On a phone everything has the same order from top to bottom, and the board gets more than half the height.

No rules change. The guide still works, step for step. Only people with beta access see it.

## Before → after

|                            | Before                               | After                                                                       |
| -------------------------- | ------------------------------------ | --------------------------------------------------------------------------- |
| The page                   | Board and a white panel with tabs    | One table, no tabs                                                          |
| Whose turn and time        | A navy bar at the top                | A status line on the table, with a menu button                              |
| The other players          | A list in the panel, a tab on phones | Seats along the top, always in view. Press one for avatar, bot level, trips |
| Claiming a route           | The tab "Routes"                     | A slip beside the route, the cards that pay are lit, the rest is shaded     |
| Drawing or keeping trips   | A question or a list in the panel    | Tickets and a slip on the table                                             |
| List of routes, log, trips | Tabs                                 | Sheets that open and close                                                  |
| Points                     | A number                             | Also a score track on the board's edge, on wide screens                     |
| A claim outside your view  | You have to look for it              | A marker at the board's edge and "Show move"                                |
| Evening                    | The match page is always light       | Table, felt and sheets go dark. Board and cards stay the same               |

## Why it matters

The design rules say "never ship a dashboard", and this page is the last one that is. T28 to T32 made the board, routes, pieces and cards. They still lie in the old frame. The release (T35) waits for this and for the effects (T34), which need the table to happen on.

## What caused this work

T33 is next in `TODOS.md`. Its blockers T27 (the layout), T29 (the routes) and T32 (the cards) are done.

## Big decisions

1. **One pull request, built in ten steps with a commit each.** Pick: yes. The old panel and the new table cannot both be on the page, so half of it would be a worse screen than today's. The other way is two pull requests: first everything that does not show (data, logic, tests), then the table. That is easier to review and takes one more round.
2. **Avatars show when you press a seat, not on the seat itself.** Pick: yes, as T27 decided. `TODOS.md` lists the avatar first among what a seat shows, but a seat is 64 px wide on a phone, and marker, score, cars and cards fill it. The other way is avatars on the seats from 1024 px, where long names then get cut sooner.
3. **People at your table see your avatar also when your profile is private.** Pick: yes. They already see your handle, and the text when you choose an avatar says that others see it. The privacy page only mentions the name you play under, so both languages get the word avatar. Nobody outside the match sees it.
4. **The result lies on the table, not in a dialog.** Pick: yes. The lamp only finds things that lie on the table, and a dialog lies outside it. It also lets you look at the board without a layer in between.
5. **The sheet "Routes" also shows the time you have left.** Pick: yes. T27 does not say it, but on a phone the sheet covers the clock, and time can then run out unseen.
6. **This is version 1.13.0, not 2.0.0.** Pick: 1.13.0. T35 is the release and makes it 2.0.0.
7. **Bigger outcome (recommended off): the table calls you when it is your turn.** Someone who has put the phone away gets a notice, "Your turn", and comes back to the same place. For friends who play over an evening that would matter more than any layout. It takes permission from the player, web push with a service worker, a job per turn, and a setting to turn it off. It is a task of its own.

## Implementation plan

The problem: the page is a map with a panel, and what a player needs is spread over five tabs. The one idea: keep all the logic for moves, the connection and the guide as it is, and replace what is drawn around it with the table that T27 laid out. Added: a layout from the window's size, a status line, seats, one slip, sheets, the lamp's rules for this game, the score edge, the edge marker and one field from the server. Deleted: the tabs, the panel, the header, the recap line and the player list. No new packages and no change to stored data or rules.

### Owner's words

- Nathanael, 2026-12-25: "Create a branch for issue #34 and start a review" → does it

### Day one

The first build is this branch, run locally. After a merge and a deploy it is on the site, for people with beta access.

| Action               | Frequency   | Source        | Feature             | Route                       | First build | Check                                                          |
| -------------------- | ----------- | ------------- | ------------------- | --------------------------- | ----------- | -------------------------------------------------------------- |
| See whose turn it is | Every turn  | owner words 1 | Status, seats, lamp | A match against three bots  | This branch | It can be said from a screenshot, also in grey                 |
| Draw a card          | Most turns  | owner words 1 | Piles               | The same match              | This branch | One press, no tab, no scrolling                                |
| Claim a route        | Often       | owner words 1 | Board, slip         | The same match              | This branch | Press the route, then the button. The route stays in view      |
| Choose trips         | Start, then | owner words 1 | Offered tickets     | The same match              | This branch | Tickets, their pins and the button show at once                |
| Look at the others   | Often       | owner words 1 | Seats               | The same match              | This branch | Points, cars and cards of all five show without a press        |
| Play on a phone      | Often       | owner words 1 | The phone's layout  | The same match at 375 x 812 | This branch | Board at least 45% of the height, nothing needs page scrolling |
| Learn the game       | Once        | owner words 1 | The guide           | "How to play"               | This branch | All nine steps, by mouse and by keyboard                       |

### Prior art & build-vs-reuse

- **The design exists.** `app/Games/DestinationGoteborg/docs/table-design.md` has places, sizes, texts, states and keyboard order for every part. This plan does not repeat it. Where the plan says "section", it means that file.
- **Reuse, on the platform:** `TableSurface` with its lamp, `lampTarget`, `PaperPanel`, `SheetDialog`, `TactileButton`, `PlayingCard` with `isShaded`, `trackPlaces`, `PlayerAvatar`, `Avatars::shownTo`, the dropdown menu that the player's menu uses.
- **Reuse, in the game:** `Hand`, `Ticket`, `TicketStack`, `RouteSlip`, `Board`, `CardBack`, `useCardFlight`, `usePieceDrop`, and the whole of `useUpdates`, `lib/live.ts` and `lib/guide.ts`.
- **Pattern:** `components/table/preview-scene.tsx` (at `/dev/table`) already plays a turn with a lamp, seats, a slip and a refusal.
- **Strongest evidence against:** T27's sizes were laid out before the pieces and cards existed, and two window sizes were only calculated. So step 2 lays out empty shapes at every size and measures before anything is moved in.
- Nothing was searched for outside the repository: layout, look and behaviour were decided in T14 and T27.

### What was found in the code

Checked 2026-12-25 on `5ac3a6f`.

| Finding                                                                                                                                                                             | What the plan does                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| An open dialog hides the rest of the page from screen readers, except what has `aria-live`. The announcements only have `role="status"`, so "Your turn" would be lost under a sheet | `aria-live="polite"` on both hidden status texts                                                       |
| The lamp looks for its target inside `TableSurface`. Dialogs are drawn outside it                                                                                                   | Slip, message and result lie on the table. Only the log, routes, trips, seat and leaving are dialogs   |
| The lamp's layers lie at the bottom of a surface, and the board's picture would cover them                                                                                          | The board gets a surface of its own, with the picture under the lamp's layers and the routes over them |
| `trackPlaces` stops at the last space. The board's track goes round again after 99                                                                                                  | A small function of the board's own                                                                    |
| `GameSeat` has no link to its user, and the page's data has no avatar                                                                                                               | The link, and one field                                                                                |
| `.game` forces light colours and Instrument Sans, and nine other places use it                                                                                                      | The match page stops using it. The board's own colours move to a class that both have                  |
| `short:` means under 1024 px wide and 560 px high. T27 also wants that layout on wider low windows                                                                                  | The table asks its own layout function. `short:` stays as it is for the others                         |
| The chosen payment lives inside the slip, so the hand cannot light the cards that pay                                                                                               | It moves up to the page                                                                                |

### Files

In `resources/js/games/destination-goteborg/` unless it says otherwise.

| File                                                                                           | Change                                                                                                                       |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `lib/table-layout.ts`, `components/game/use-table-layout.ts`                                   | New: window size to one of `wide`, `wide-low`, `tablet`, `tablet-low`, `side`, `phone`. Replaces `useIsDesktop` on this page |
| `lib/table-moment.ts`                                                                          | New: from the game and what is picked, which slip shows and what the lamp is given (section 8)                               |
| `lib/score-edge.ts`, `components/game/score-edge.tsx`                                          | New: 100 spaces round the board, and the markers                                                                             |
| `lib/off-view.ts`, `components/game/edge-marker.tsx`                                           | New: whether a claimed route is outside the picture and at which edge, the marker, "Show move" and "Back to my place"        |
| `components/game/status-line.tsx`                                                              | From `game-header.tsx`: title, second line, time, menu                                                                       |
| `components/game/seats.tsx`                                                                    | From `PlayerList`: the seats and the sheet of one seat                                                                       |
| `components/game/table-menu.tsx`, `log-sheet.tsx`                                              | From `EventLog`: the menu, and "Since your last move"                                                                        |
| `components/game/slip.tsx`                                                                     | New: the paper that route, trips, passing and messages lie on. `RouteSlip` moves here                                        |
| `components/game/message.tsx`                                                                  | From `recap.tsx`: errors, lost connection, a seat a bot holds, notices, the end                                              |
| `components/game/draw-panel.tsx` → `piles.tsx`                                                 | Only the piles. The question and "Pass" become slips                                                                         |
| `components/game/trip-chooser.tsx`                                                             | Tickets on the table, or rows on the slip                                                                                    |
| `components/game/routes-panel.tsx` → `routes-sheet.tsx`, `trips-panel.tsx` → `trips-sheet.tsx` | The same lists in a `SheetDialog`                                                                                            |
| `components/game/results-panel.tsx`, `coach.tsx`, `leave-game.tsx`                             | A result sheet on the table, a guide card on paper, and leaving as a `SheetDialog`                                           |
| `components/game/board.tsx`, `board-ground.tsx`                                                | Its surface, the score edge, first view and buttons per layout, the board that moves up for the slip                         |
| `components/game/hand.tsx`                                                                     | Cards that pay stay clear, the others are shaded. Scrolls to the first that pays                                             |
| `pages/games/show.tsx`                                                                         | What is drawn. `tab` becomes one open sheet or none                                                                          |
| `components/game/panel-tabs.tsx`                                                               | Deleted                                                                                                                      |
| `resources/js/lib/guide.ts`                                                                    | The pointer marks "Routes", the cross of an open sheet, a ticket or a move, not tabs                                         |
| `resources/js/components/game/board-shapes.tsx`                                                | `data-lamp` on the picked route. Pins that share a station                                                                   |
| `resources/css/app.css`                                                                        | The board's colours in a class of their own, without `.game`                                                                 |
| `app/Models/GameSeat.php`, `Http/Resources/GameResource.php`, `GuideController.php`            | `user()`, `seats.*.avatar` through `Avatars::shownTo`, and null in the guide                                                 |
| `lang/sv.json`                                                                                 | The strings marked "new" in section 9 and 10                                                                                 |
| `resources/markdown/privacy.en.md`, `privacy.sv.md`                                            | Others in the game see your avatar                                                                                           |
| `table-design.md`, `TODOS.md`, `README.md`, `docs/images/match.webp`                           | What was built and measured, a new picture with invented players. "What is coming" gets T34 instead of T33                   |
| Manifest and both changelogs, `VERSION`, `package.json`                                        | Destination Göteborg 1.13.0, Game Room 0.5.24.0                                                                              |

### Steps

1. **Data.** `GameSeat::user()`, loaded once for all seats, and `avatar` on each seat. A test that a guest, a bot and a deleted account give null, that an avatar the viewer may not see gives null, and that the number of queries does not grow with the seats. The list of public fields in `GameResourceTest` gets the field.
2. **Empty table.** The layout function with its limits from sections 3 to 5, and a grid with flat shapes. Measured at all the window sizes under "Tests" before the parts move in. A size in `table-design.md` that is wrong is changed there, not worked around.
3. **What shows now.** `table-moment.ts`: one slip at most, in the order message, keeping trips, a picked route, drawing trips, passing. A message lies on top of an open slip. The same function gives the lamp its state by the table in section 8. Written with its tests first, since most mistakes would hide here.
4. **Status line, seats, menu.** Texts and order from section 9. The status title is the page's `h1` and takes the focus after your own move. "Skip to your moves" goes to the offered tickets, the slip or the piles.
5. **Piles, hand, tickets.** Moved from felt in the panel to felt on the table, 96 px cards from 1024 px. The hand shades what does not pay.
6. **Board.** Its own surface with the lamp, the score edge from 1435 px, buttons and first view per layout, room for the slip, the edge marker and "Show move". The board never moves by itself for another player's move.
7. **Slips and messages.** Route, draw trips, keep trips, pass. After a move without an answer the button is "Check the table": it fetches the position, and if the move was not made the choice is open again. Nothing is ever sent twice by itself.
8. **Sheets.** One open at a time: routes with the time left, trips, log, a seat, leaving. A new position keeps the sheet open, as the tabs do today. Closing gives the focus back, or gives it to the status title if the button is gone.
9. **Guide and result.** The guide's card between seats and board, its pointer, the card's text inside "Routes" in steps 5 and 6, and the two open tickets in step 7. The result on the table with "Look at the board".
10. **Finish.** Evening, the panel code deleted, documents, picture, versions, Pint, `graphify update .`, all suites.

### What can fail

| Failure                                                 | What happens                                                                                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Your turn ends while a slip is open                     | A route slip stays and says why it cannot be claimed. The slip for drawing trips closes, as the question does today                     |
| The picked route is claimed by someone else             | The slip stays with the reason, the shade goes up, the paying cards go back                                                             |
| Your turn starts while a sheet is open                  | The sheet stays, the turn is announced, and "Routes" shows the time                                                                     |
| A button appears under the pointer                      | `quietSince` and `isStrayPress` stay in front of every move, also for the new slips                                                     |
| The answer to a move is late or lost                    | The same as today: ask for the position, and only the player sends again. A late move that did arrive gives 409 and the latest position |
| The window changes size or a phone turns                | The layout changes. What is picked, the open sheet and the place on the board stay                                                      |
| The first drawing is made on the server, without a size | Places come from CSS media queries, so nothing jumps. Only what differs in kind waits for the browser, as today                         |
| The lamp's target is missing                            | No lamp moves, and the console says so in development. Brass ring and text already say the same                                         |
| Larger text, up to 200%                                 | Seats and piles wrap and the page scrolls. The board keeps 180 px                                                                       |
| A user's avatar is retired, or belongs to a hidden game | `shownTo` gives null and the first letter of the name shows                                                                             |
| An old page is open during the deploy                   | It ignores the new field. No field is taken away                                                                                        |

### Tests

- **`table-layout.test.ts`:** both sides of every limit: 559/560, 639/640, 1023/1024 px wide, 559/560, 661/662 and 833/834 px high.
- **`table-moment.test.ts`:** every row of the lamp's table in section 8, each slip, their order, a message over a slip, a move being sent, the last ten seconds, and the guide.
- **`score-edge.test.ts`:** the corners, 0, 29, 30, 99, 100 and a final score under 0, and five markers on one space.
- **`off-view.test.ts`:** inside, outside each side, only the newest claim, and nothing while something is picked.
- **`guide.test.ts`:** the pointer for each step, with the right sheet open, the wrong one, and none.
- **Parts:** names, order and states of seats, status, menu, slip, message and result. The hidden status texts have `aria-live`. The existing tests of hand, tickets, piles and routes move with their files, and none is dropped without its case being kept.
- **PHP:** avatar cases from step 1, `GuideTest`, `GameResourceTest`, module boundary, version guard, language files.
- **By eye, in Chromium and WebKit:** 1440 x 900, 1440 x 789, 1366 x 768, 1280 x 720, 1024 x 768, 1024 x 600, 960 x 600, 768 x 1024, 640 x 360, 375 x 812 and 360 x 640. Two and five seats, nine types, day and evening, Swedish and English. Then keyboard only, 200% text, reduced motion, forced colours, and the whole guide at 1280 and 360 px.
- **Squint test** (blurred and grey) at 768 x 1024 and 640 x 360, where section 12 says it does not pass yet.
- **A real match** against three bots from start to result, which T32 left untried.
- **Done when:** in screenshots at 375, 768 and 1440 px it can be said whose turn it is, what each player has and what can be done, without a press; the board has at least 45% of a phone's height; no panel or tab is left; and the guide can be played to its end by keyboard.

### What it won't do yet

- Effects for turns, claims and points, cards of other players flying, sounds: T34.
- Turning beta off, 2.0.0 and the full visual check: T35.
- New looks for the pages where you create or join a room.

### Alternatives

- **Keep the panel and restyle it as paper.** A tenth of the work. Not chosen: the task says no dashboard panels, and the tabs would still hide the players on a phone.
- **Two pull requests.** See decision 1.
- **One set of parts per window size.** Each layout would be simple alone. Not chosen: the parts would drift apart, and focus and scrolling would be lost when a phone turns.
- **Split the logic out of `show.tsx` first.** The file is 1032 lines, about 500 of them logic. Not chosen: the panel code goes away, so it shrinks anyway, and moving logic that works in the same change makes mistakes hard to find.
- **Every slip as a dialog.** Focus would come for free. Not chosen: a dialog hides the board, and you need the board to decide.

### Trade-offs

- A large change to review, in one go unless you choose otherwise in decision 1.
- The list of routes is one press further away on a computer than today, where the tab was always in view.
- At 1024 to 1274 px the first view is the whole board without names, as T27 decided.
- One more small question to the database each time a position is sent, for the avatars.
- Six layouts to check each time this page changes.

### What can't be undone

Nothing: no stored data changes, nothing is sent to anyone, no money is spent, and a revert brings the panel back. While it is live, people in a match see each other's avatars, also those with a private profile. That stops with a revert, but what someone has seen they have seen.

### What's still uncertain

- Whether the parts fit in windows 560 to 661 px high and when choosing trips from 1024 px. T27 only calculated them. Step 2 shows it before the rest is built.
- Whether the lamp follows smoothly while the board scrolls on a slow phone. It measures once per frame. If not, it stands still during scrolling.
- Where the slip's payment field goes on phones and tablets when there are several ways to pay.
- Whether "Show move" and the edge marker collide with the slip or the board's buttons at 360 px.
- How it feels on a real phone, and with a real screen reader. Only browsers on this Mac can be tried here.

## Review record

- No other model read this plan. The reader (`gpt-6.3-astra` through Codex) has reached its usage limit until 2026-12-28, 11:16.
