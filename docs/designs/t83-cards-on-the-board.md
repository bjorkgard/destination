# Destination Göteborg: cards on the board, in 3D piles

## ELI5

On a large screen the two decks and the five open cards move onto the board, in places printed for them in the lower right corner.
A thick deck looks thick and a thin one looks thin, so you can see how far the match has come.
The players' seats move from above the board to the right side. That gives the board more height.
The board itself gets a little wider: a strip of land on the right, so that the cards cover no route.
On a normal laptop the window is too low for this. There the cards stay beside the board, but the board still shows more of itself.
Phones and tablets look as they do today.
If you zoom in on the board, the cards on it slide out of view. Small piles then show on the right, so you can always draw.
No rule, route, station or trip changes.
The look is the one you approved on 2026-12-30. This plan is how to build it.

## Before → after

| What                         | Today                               | After                                                                 |
| ---------------------------- | ----------------------------------- | --------------------------------------------------------------------- |
| Cards at 1440 x 900          | Beside the board, 96 px wide        | On the board, 70 px wide                                              |
| Decks                        | One edge under the top card, always | From 1024 x 662: at least five edges when full, one when nearly empty |
| Seats, from 1024 x 720       | A row above the board               | In the right column, which is 296 px wide                             |
| Map scale at 1440 x 900      | 0.757                               | 0.811                                                                 |
| Map seen at 1366 x 768       | 78% of its height                   | 90%, at the same scale                                                |
| Map scale at 1920 x 1080     | 1.14, 85% seen                      | 1.06, all seen                                                        |
| Board, with the cards on it  | 1256 x 856 units                    | 1331 x 856 units                                                      |
| Phones, tablets, low windows | Cards beside or under the board     | The same                                                              |

## Why it matters

Shared cards on the board is your rule 11 for every game, and Four Fevers follows it already. The release of Destination Göteborg (T35) waits for this task.

## What caused this work

Issue #170 is T83 in `TODOS.md`. Its blockers, T79 and T82, are merged. The look, the places and the sizes were approved with `t81-destination-board-plan.md`. Checking that plan against today's code found four things it did not see. They are decisions 1 to 4.

## Big decisions

1. **The limit is 1359 x 814 px, not 1358 x 814.** Pick: yes. At 1358 px the board gets scale 0.7498. Names and score numbers show from 0.75, so in exactly that window they would all disappear. One more pixel gives 0.7506.
2. **A full trips deck counts as 28 cards.** Pick: yes. `CardPile` calls a pile full at 56 cards, but the game has only 38 trips and some are dealt at once. With room for five edges, a deck of 30 trips would show three. The pile gets a setting for how many cards are full. Four Fevers does not change.
3. **The picture of the map becomes 1275 units wide for all windows.** Pick: yes. Windows without the strip show the left 1200 units of the same file. The other way is a second set of four files, which can drift apart. The cost is a picture with 6% more surface on phones, inside the same file size limits.
4. **Offered trips are tickets from 960 px of height, and rows on the slip below that.** Pick: yes, for windows with the cards on the board. The approved plan says "rows when the tickets do not fit". Five seats, three tickets and the button need 960 px, or more with larger text. In the guide, and after a message has come, they are always rows until the choice is made. A fixed limit is simple and never jumps while you tick trips. The other way is to measure on the page, which shows tickets in a few more windows but can change form in the middle of a choice.
5. **"Routes" is a button in the right column, and moves to the board while trips are offered and in the guide.** Pick: yes, as in the approved pictures at 1440 and 1358 px. It holds in windows with the cards on the board.
6. **Bigger outcome (recommended off): one board kit for all games.** A new game would give a map, places and tracks, and get the frame, piles, zoom and layout for free. It takes moving both games to one shared board part, with new checks of both. You asked to decide this after T83. My advice is to decide after T84, when the solid pieces are also in both games.

## Implementation plan

The cards lie beside the board and take width, and the seats lie above it and take height. The one idea is to give the page one more answer to "which board is this" (no frame, frame, frame with strip) and let the piles be drawn in one of two places by that answer. Added are a layout for the cards on the board, a layout with seats in the column, seven printed places, and a strip on the map. `useFrame`, with a media query of its own, and the private one-edge `Deck` on the board can go. The engine, database, map data, routes, translations and dependencies do not change.

### What the code says

Checked against `d73c44d`:

- `lib/board-view.ts` passes `frame: number` through 10 functions. The strip changes only `shownSize`. What maps a point to a pixel uses the left and top side, where nothing moves.
- `lib/score-edge.ts` has 30 spaces of 40 units along the top. With the strip they are 42.5 (1275 / 30). The sides keep 40.
- The sleepers in `board-ground.tsx` are one dashed line that fits 514 times. The longer way round is 4262 units, which is 532.75 times, so there would be a seam. `pathLength` makes it fit.
- `board.py` draws land past x = 1200 already (`past_frame` leads it to 1300), and T82 left the lower right free of hills. The flat map (`lib/land.ts`) stops at 1200 and is shared with the profile, so the strip under it is a rectangle in `board-ground.tsx`.
- `data-pile`, `data-action`, `data-lamp`, `#piles` and `#open-routes` are found with `querySelector`, which takes the first match. Two sets at once would send cards from the wrong place.
- All stations and routes are at least 54 units from the seven places (measured on `goteborg.json`). Pins and names are checked by `board.py` in step 1.
- `fly()` scales a card by its width only. A card from a deck that lies on its side would start twice as large as the deck.
- The guide has three seats, so its card fits in the column.

### Layouts

Limits are written as pixels for the board plus rem for the rest, so a larger text size in the browser needs a larger window. At normal text size:

| Name in `TableLayout`  | Window                                     | Seats                        | Cards                         | Board                           |
| ---------------------- | ------------------------------------------ | ---------------------------- | ----------------------------- | ------------------------------- |
| `board` (new)          | From 1359 x 814                            | Column, two by two, 64 px    | On the board                  | Frame and strip, whole at first |
| `column` (new)         | From 1024 x 720, when `board` does not fit | Column, three and two, 52 px | Column, 80 px, three in a row | Frame from 1435 px              |
| `wide`                 | From 1024 x 662, lower than 720            | As today                     | As today                      | As today                        |
| `wide-low` and smaller | As today                                   | As today                     | As today                      | As today                        |

The limits are `calc(999px + 22.5rem)` by `calc(642px + 10.75rem)` for `board`, and 1024 px by `calc(548px + 10.75rem)` for `column`. They stand in `app.css` and `table-layout.ts`, as today, and a test compares the two.

In `column` the first view keeps 15 px free on the right for a scrollbar, also in browsers that lay the scrollbar over the page. Otherwise the map there gets scale 0.838 at 1366 x 768 and shows only 89% of its height.

### Printed places, in board units

| Place      | Box (x, y to x, y)     | Holds                                                             |
| ---------- | ---------------------- | ----------------------------------------------------------------- |
| Cards deck | 1084, 283 to 1272, 405 | A card on its side, 119 x 85, with name and number to the right   |
| Trips deck | 1084, 411 to 1272, 533 | The same                                                          |
| Open cards | 966, 537 to 1275, 800  | Five upright cards, 85 wide but never under 64 px, three over two |

### Steps

**1. The picture.** `resources/art/destination-goteborg/board.py`: the canvas is 1275 x 800, and files are 1275 and 2550 px wide, renamed `board-1275.*` and `board-2550.*`. Waves are still strewn over the first 1200 units, so the known part of the map stays the same. The script claims the three places as it claims the sign, and stops if a route, station, pin or name is there. Limits for bytes and contrast stay. It runs with the Python named in `SOURCES.md`. `BoardMapTest` and `SOURCES.md` follow. The result is compared with the approved picture before step 2.

**2. Which board.** In `lib/board-view.ts` a type `Edge = { frame: number; strip: number }` takes the place of `frame: number`. `lib/table-layout.ts` gets the two layouts and `edgeOf(layout, isAtLeast)`. `use-frame.ts` is deleted, and `useTableLayout` answers both. `score-edge.ts` and `board-ground.tsx` read the width from it. The picture keeps its own size and is cut at the map's edge when there is no strip.

**3. The table.** `table-grid.tsx`: with `board` and `column`, the right column is status, seats, guide, then piles or "Routes" with the slip at the bottom; the board takes the height down to the hand. The guide moves to the column in `board` only, where a test plays every step. In `column` it stays over the board as today, since three rows of cards leave it no room beside them. The narrow column also stacks the payment field over the button on the slip at every width: today `slip.tsx` puts them in a row from 1435 px, which is only right for the 414 px column of `wide`. `seats.tsx` gets the two arrangements. Order in the page, and so for the keyboard, stays status, seats, guide, board, piles, hand.

**4. The piles.** `piles.tsx` keeps all logic (reasons, moves, one Tab stop) and gets a third way to lie: in the printed places, inside the board but outside the drawing that takes taps.

- `CardPile` gets two settings: `fullCount` (56 when not given), and where its name stands: over the pile, beside it, or not at all. The decks on the board have it beside.
- In `column` and `wide` the decks use `CardPile` without a name, since the back has the number. The top card is 10 px narrower than its slot, so that five edges stay inside it and nothing meets the next card. Tablets, `wide-low` and phones keep the one edge.
- `card-back.tsx`: blue for cards, sepia for trips, in every layout. On the board the number is beside the deck, so the back has none.
- The number is read once by a screen reader, as part of the button's name, as today.
- An empty deck shows its place with "No cards left" or "No trips left".

**5. Zoomed in.** The board tells the page if it shows whole. In `board` layout:

| Board                          | Cards on the board                               | Right column                           |
| ------------------------------ | ------------------------------------------------ | -------------------------------------- |
| Whole                          | In use                                           | "Routes" and the slip                  |
| Zoomed in, no trips offered    | Pictures only: `inert`, no IDs, no `data-` names | Compact piles of 44 px, in use         |
| Trips are offered, at any zoom | Pictures only                                    | Trips and the slip. No piles, as today |

The trips go first: while they are offered no card can be drawn, "Routes" is on the board, and what is ticked stays through every zoom. Both sets follow one value in the page, so they change in the same render. If the focus was on a card when the set changes, it goes to the same card in the other set. The guide marks its target after every render, so it follows by itself. A picked route that fits on the whole board does not zoom, so the usual turn never leaves the first row.

**6. Flying cards.** `fly()` in `lib/motion.ts`: when the thing it leaves lies on its side and the card stands, it starts turned a quarter and scaled by the short side. Other uses do not change.

**7. Documents.** `table-design.md` (sections 2 to 4, 6, 8, 10 and 11), the lines on this board in `design-language.md`, `SOURCES.md`, the README picture of a match, and T81's limit in `TODOS.md` (1358 becomes 1359). The game goes from 1.19.0 to 1.20.0 with a changelog entry. T83 is ticked, and the pull request closes #170. `graphify update .` runs last.

### What can fail

| Failure                                                   | What happens                                                                                         |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| The picture is slow or missing                            | Flat land, strip and printed places show. All cards can be drawn                                     |
| Both sets of piles are in use at once                     | A test counts one `#piles` and one of each `data-pile` in every layout and zoom                      |
| CSS and script disagree on the layout                     | A test compares the limits. The first HTML is the phone layout, as today, until the page has started |
| The window is resized or turned in the middle of a choice | The slip, the picked route and ticked trips are kept by the page, not by the piles                   |
| A press on a card also reaches the map                    | The places lie beside the drawing, not in it. A test presses a card and expects no tap on the map    |
| Trip pins or names under a place                          | `board.py` stops, and a test checks the same places                                                  |
| The map file is too large with more surface               | `board.py` stops at the limit. Then the paper texture is made calmer                                 |
| Long names or large text do not fit the column            | The slip scrolls, as today. Larger text raises the limits, so the cards go back beside the board     |
| More contrast, or forced colours                          | No picture. Places, names and numbers use the colours that the board has there today                 |
| Less motion                                               | Cards do not fly. They are in the hand at once, as today                                             |

### Tests

Written first, and red before the change where they concern behaviour.

- `table-layout.test.ts`: both sides of 1359, 1024, 1435 px and of 814, 720, 662 px, also with a text size of 150%. The limits in `app.css` are the same.
- `board-view.test.ts`: scale at least 0.75 at 1359 x 814 and at least 0.81 at 1440 x 900. At least 90% of the height at 1366 x 768 at 0.826, with a scrollbar of 0 and of 15 px. The same station under the pointer before and after a zoom, with and without the strip. All places inside the board, and clear of stations, routes, pins and names.
- `score-edge.test.ts`: 100 spaces on both framed boards, corners and shared scores.
- `card-pile.test.ts`: five edges for a full deck of 28 with room for five, fewer for ten, one for one, none for zero. The default is as before.
- `table-layout.test.ts` also: tickets and rows on both sides of 960 px, at 150% text, in the guide, and after a message.
- `slip.test.ts`: several ways to pay are stacked in the 296 px column, also at 1440 x 900.
- `piles.test.ts`: every layout has one Tab stop, the same names for a screen reader, and one set in use, also zoomed in and while trips are offered. While trips are offered no set is in use, at any zoom; a ticked trip stays ticked through a zoom, and after it is kept one set works. An empty deck. The focus follows the card.
- `board.test.ts`, `board-ground.test.ts`: the strip and places are there only with `board`. No seam in the sleepers.
- `motion.test.ts`: a card from a deck on its side starts at the deck's size.
- Every step of the guide at 1359 x 814, 1280 x 720 and 1366 x 768, in both languages: the text, the hint, the marked target and the hand can all be seen. In steps 2 to 4 also: keep trips, zoom in and out, draw an open and a hidden card, "Skip to your moves".
- `BoardMapTest`: new sizes, same limits, contrast on the wider picture.
- `php artisan games:check-versions`, Pint, `vp check`, `tsc`, build. Then the frontend and PHP suites once, at the same time.

In the browser at 1920 x 1080, 1536 x 864, 1440 x 900, 1440 x 789, 1366 x 768, 1359 x 814, 1358 x 814, 1280 x 720, 1024 x 768, 768 x 1024 and 375 x 812: two and five seats, day and evening, full decks at 1024 x 662 without overlap, a route paid with taxis, Swedish and English, first trips, a picked route, zoomed in, a nearly empty deck, keyboard only, more contrast, forced colours and less motion.

### How it is built

On `feat/cards-on-board`, from `origin/main`. Bucket `t83-cards-on-board`.

1. One developer does step 1 and stops with the picture. You see it before the rest is built.
2. The same developer does steps 2 to 6, then step 7.
3. A reviewer and a refuter check it, each on their own.

### Owner's words

- Owner, 2026-12-31: "Create a branch for issue #170 and start a review" → does it

### Day one

| Action                                  | Frequency   | Source                                                                | Feature                         | Route                                                        | First build | Check                                                                |
| --------------------------------------- | ----------- | --------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------ | ----------- | -------------------------------------------------------------------- |
| Look at the wider map and say yes or no | Once        | owner words 1                                                         | The picture from `board.py`     | Sent in the chat                                             | Step 1      | Every route and name can be read, and the known part looks as before |
| Draw a card from the board              | Every turn  | T83 in `TODOS.md`: "Move the decks and the open cards onto the board" | Printed places with real cards  | A match of `/games/destination-goteborg`, from 1359 x 814 px | T83         | At 1440 x 900 all seven places lie on the board and can be pressed   |
| See how much of a deck is left          | Every turn  | T83 in `TODOS.md`: "which pile is thick and which is thin"            | `CardPile`                      | The same match                                               | T83         | A full deck shows five edges or more, a nearly empty one shows one   |
| Draw a card while zoomed in             | Some turns  | T83 in `TODOS.md`: drawing works as today                             | Small piles in the right column | The same match, zoomed in                                    | T83         | One press draws, without zooming out first                           |
| Play on a laptop                        | Every match | T83 in `TODOS.md`: 90% of the height at 1366 x 768                    | Seats in the right column       | The same match at 1366 x 768                                 | T83         | At least 90% of the map's height shows at scale 0.826                |

### Prior art & build-vs-reuse

- **Q1, what exists:** everything needed is in this repository. `CardPile` and `PlayingCard`, the cards on the board of Four Fevers (`board-places.tsx`), its limits that grow with the text, and the approved T81 pictures. Nothing outside was searched: no new dependency is allowed without your yes.
- **Q2:** reuse `CardPile` and `PlayingCard`. Adapt the piles, the grid and the map script. Skip `BoardPlaces` of Four Fevers as shared code: its places open sheets, and these cards are pressed to draw.
- **Q3, the strongest case against:** the cards get smaller (70 px, not 96) and the map gets smaller at 1920 x 1080. You accepted both with the T81 plan.
- **Q4:** what the check changed.

| Decision                      | Changed (yes/no) | Origin                   | Note                                               |
| ----------------------------- | ---------------- | ------------------------ | -------------------------------------------------- |
| Limit 1359 px                 | yes              | internal peer/code audit | 1358 gives 0.7498                                  |
| Full trips deck is 28         | yes              | internal peer/code audit | 38 trips never reach 56                            |
| One picture for all windows   | yes              | internal peer/code audit | T82 left it open                                   |
| Places and sizes of the cards | no               | brief/baseline           | Unchanged (justified): approved in T81, still free |

External decision shifts: 0. Overlay on existing design: yes.

- **Q5:** one pass, in this repository only. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the look is approved and no outside code is used.

### Alternatives

- **Cards beside the board everywhere.** Larger cards, and one layout less. You chose the board in T81, and it goes against rule 11.
- **Only move the seats, and keep the cards beside the board.** Gives most of the extra height with half the work, but not what T83 asks for.
- **Zoom in without piles in the column.** Less code, but you could not draw a card without zooming out first.
- **Piles drawn inside the map's drawing.** They would follow the zoom for free, but cards could not be real buttons with focus, reasons and pictures.

### Trade-offs

- Cards on the board are 70 px wide at 1440 x 900, not 96.
- At 1920 x 1080 the map is a little smaller than today, but all of it shows.
- Many laptops have under 814 px inside the browser. They keep the cards beside the board, 80 px wide and not 96.
- Two more layouts to test for each later change of this page.
- Every device downloads a picture with 6% more surface.

### What can't be undone

Nothing for good: it is only how the page looks, and no rule or saved match changes. Going back takes one more step than a revert. The site has then stored version 1.20.0 and refuses a lower one, so the old look ships as a new, higher version, or `games:sync --allow-downgrade` is run on that deploy.

### What's still uncertain

- If the wider picture still fits its size limits. The script answers that in step 1.
- If Swedish and English labels fit beside the decks at 0.75. "Kort", "Resor", "Cards" and "Trips" are short, but they are not measured in the browser yet. If they do not fit, the limit goes up.
- If the longest guide text and the slip fit together at 1359 x 814. The text scrolls if they do not.
- How it feels on a real touch laptop and in Safari. Nobody has tried it.

## Review record

- F1: fixed: the first view beside the cards always keeps 15 px free, and the test runs with a scrollbar of 0 and 15 px.
- F2: fixed: the guide stays over the board in the laptop layout, as today, and moves to the column only with the cards on the board. Every step is tested at 720, 768 and 814 px.
- F3: fixed: the limit for tickets grows with the text, and the guide and messages always give rows until the choice is made.
- F4: fixed: offered trips go first at every zoom. No pile is in use then, and exactly one set works after.
- F5: fixed: the payment field and the button are stacked wherever the column is 296 px.
- F6: fixed: the top card of a deck beside the board is 10 px narrower, so its edges stay in its slot. The number shows once.
- F7: fixed: going back needs a higher version or `games:sync --allow-downgrade`.
