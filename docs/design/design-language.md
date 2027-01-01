# Game Room design language

Status: approved 2026-12-21, for T14 ([#15](https://github.com/bjorkgard/destination/issues/15)).
Applies to every page of the platform and every game module. The rules in `.ai/rules/design-quality.md` still apply; this document gives them values.

Three kinds of content, with different weight:

- **Fixed rules.** The idea, what materials mean, the light rules, what players can always see and do, motion that never delays a move, section 15, and every accessibility limit: contrast, 44 px targets, smallest text, keyboard use, reduced motion. Only the owner changes them, here.
- **Starting values.** Colours, sizes, radii, shadows and preferred times. T15 may tune them when they are seen in a real screen, as long as the fixed rules and the contrast test hold. After T15 the values in `resources/css/app.css` are the truth, and this document is updated in the same pull request.
- **Left to the task.** Composition of each page, artwork, and a game's own interaction details. A game task keeps the behaviour the game has today unless its own brief changes it.

When beauty and playing collide, playing wins.

Section 12 is provisional until a second game has been built with it.

## 1. The idea: one table, one lamp

Game Room is a table in a room, with one lamp above it. Every page is a view of that table. Games come and go in their boxes; the table and the lamp stay.

**The lamp is the interface.** It shines on the one thing that needs you now: your move, the game about to be opened, the form to fill in. When nothing needs you, it shows who the table is waiting for. When attention moves, the light moves. **When you pick something, the lamp comes down**: your choice stays lit and everything else on the table steps back into the shade until you confirm or let go. This is the one thing people should remember about how Game Room looks, so it gets the boldness. Everything around it stays quiet.

A cardboard box cannot do that, and a dashboard would not think of it.

### Three tests for any screen

1. **Squint test.** View the screen blurred and in greyscale. The thing the player should act on still stands out. Do it on the busiest state the page has, on a phone and on a desktop: for a game that is the middle of a full game, not the first turn.
2. **Hand test.** For every object, you can say what your hand would do with it: read it, press it, pick it up, or leave it alone.
3. **Box test.** Remove the logo. It still could not be a settings page from another product.

### A picture of a table, not a simulator

- The camera never moves by itself during play. A showpiece (section 8) is the only exception, and it plays after the game. The player may zoom and pan a board that does not fit; section 7 has the two board views. No free 3D camera, no physics the player has to fight.
- A move without a choice, like drawing a card, takes one tap. A move with a choice, like claiming a route, is select, then one enamel button that says what will happen. Dragging is an extra, never the only way.
- State a player needs in order to choose a move is always visible: whose turn it is, scores, cards left, their own hand, a deadline. Only details move to selection.
- Where paper would be slower or less clear than pixels, use pixels. A list of routes may be a plain list on a sheet.

## 2. Materials have meanings

Material tells the player what a thing is for. Never pick a material for decoration.

| Material                  | Means                            | Used for                                    | Never used for                                  |
| ------------------------- | -------------------------------- | ------------------------------------------- | ----------------------------------------------- |
| **Wood** (the table)      | The ground. Nothing happens here | Page background, the edge around a board    | Buttons, panels, body text                      |
| **Felt** (the playmat)    | Play happens here                | The play area, drop zones, a hand of cards  | Forms, settings, reading                        |
| **Sheet** (paper)         | Read or fill in                  | Forms, rules, results, menus, dialogs       | Anything that is dragged                        |
| **Card** (card stock)     | Pick up                          | Playing cards, tickets, trip cards          | Page sections. A page section is never a "card" |
| **Enamel** (sign plate)   | Press                            | Buttons, toggles, tabs, number badges       | Static decoration                               |
| **Brass**                 | Earned, or your turn             | Turn marker, winner, record, completed trip | Buttons, borders, headings, icons               |
| **Painted wood** (pieces) | Belongs to a player              | Pieces, seat markers, score markers         | Platform controls                               |

Enamel comes from street and stop signs: a flat colour, a thin white line just inside the edge, a soft shine at the top. The white line also keeps the button visible on dark wood, where the blue alone has too little contrast.

Brass is rare. There is one brass turn marker for each player the table is waiting for, normally one. Other brass marks something a player has earned: a completed trip, a record, the winner. Nothing else.

### Textures

- Wood, felt and paper textures are **rendered or photographed seamless tiles**, never CSS gradients or SVG noise. We tried generated grain; it looked cheap and hurt the text on it.
- Every surface has a flat colour that is complete on its own. The texture is laid over it, so a slow or failed download changes the feel and not the layout or contrast. In forced colours, or when the player asks for more contrast, there is no tile.
- One tile per material, in `public/materials/`: `wood`, `felt` and `paper`, 1024 px, at most 33 KB as AVIF and as the WebP fallback. Wood is laid at 768 CSS px, felt and paper at 512. No texture on a sheet behind form fields.
- A tile is true greyscale, opaque and without a seam, and is laid over the flat colour with `background-blend-mode`: `soft-light` for wood and felt, `hard-light` for paper. Text keeps its contrast on these greys, from 0 to 255: wood 109 to 198, felt 0 to 133, paper 107 to 141. The script and the test measure the contrast itself, not the greys. By evening the paper grain is faint, and that is accepted.
- Text on a tile keeps its contrast (section 14) by day and evening: without a lamp, in the lit centre, in the shaded edge and with the lamp down. The worst single pixel counts, not an average. A tile that fails gets less contrast. The limit does not move.
- Original or licensed for commercial use, listed on the credits page. `resources/art/materials/make.py` makes the tiles, and `SOURCES.md` beside it names the scans. `TableSurface` lays the wood and felt tiles. No component uses the paper tile yet.

## 3. Light

- The lamp hangs above the top left. Light falls to the lower right. Highlights are on top and left edges. Cast shadows fall right and down, 1 across to 2 down.
- **Lamp pool:** one soft ellipse of light per screen, centred on the thing that matters now. Two pools on one screen is an error.
- **What the lamp shows, in order.** The first that applies wins:
    1. Something is wrong or running out: connection lost, a seat to recover, the last seconds of a deadline when nothing is picked. The lamp stands on the message or the control that solves it.
    2. You have something to decide, also when others are choosing at the same time. Each player's screen has its own lamp.
        - Nothing is picked yet: the lamp stands on **your own place**, meaning your hand and your seat. It says "you, now" and leaves every legal move open. What can be played is shown by its own mark, not by light.
        - Something is picked: the lamp comes down on it (see below).
    3. Someone else is acting. The lamp stands on their seat. If several are, such as when others still choose trips, it stands on the status line that says so, never on several seats.
    4. Nobody is acting. The lamp stands on what just happened or on the result.
- **The lamp comes down.** From picking until confirming or cancelling, everything that is not part of the choice is shaded with `shade-down`: other cards, piles, routes and pieces, and the ground of the board. The picked object, the cards that pay for it, the slip with the button, the seats and all text on the ground stay clear.
    - This is the one time light covers objects. Checked in a full five-player game, blurred and grey: without it the pale cards and pieces win over the choice; with it the choice wins.
    - **The order of drawing decides, not one cover over the page.** On a board there are two orders, from the bottom. Normally: ground, the lamp's shade and light, routes and pieces, names. With the lamp down: ground, the lamp's shade, routes and pieces, `shade-down`, the lamp's light, the picked route, names. Each route's casing is one bed, drawn just before the slots of that route. Beside the board, each card and pile that is not part of the choice carries its own shade, and wood and felt keep their normal lamp. Text on the ground is drawn above every shade, so its contrast never falls.
    - Numbers on shaded cards stay readable (4.80). At this strength route colours fall to as little as 2.0 against the bed they lie on. This is a named exception to the contrast rule, in section 17: it lasts only while the player is choosing, and one tap outside ends it. A game may shade its board less: Destination Göteborg uses 0.25 there, and its weakest route colour keeps 3.15. With `prefers-contrast: more` the shade is 0.25.
    - It uses `light` (section 8). With reduced motion it switches at once.
    - The shade lifts as soon as there is no choice left: done, cancelled, no longer legal, not confirmed, or time up. A refused move that is still legal keeps its choice and its shade, and the slip says why.
- **How the lamp is built.** The rule is the result: the centre, the reach and the strengths below, on every surface but a printed board that takes no lamp (below), with no unshaded edge wherever the lamp stands. The code is `components/table/lamp.tsx`, tried on a phone in T15.
    - **Two full layers for each surface**, one for the old place and one for the new, each as large as the surface. The new one fades in with `opacity` while the old one fades out, over the time of `light`. Both pools may be seen faintly meanwhile; that is the only exception to one pool. A single gradient that is moved and scaled does not work: scaling changes its reach, and a smaller one no longer covers the surface.
    - **Shade and light are two parts**, `LampShade` and `LampLight`, and each has its own two layers. A board draws other things between them. All parts on all surfaces of a table follow one state, so they change together.
    - **The shade's gradient ends in its full colour**, and the last colour of a gradient goes on for ever. That is why no edge is left unshaded, also on a surface that the pool does not reach.
    - **An interruption.** The script reads how visible both layers really are. The one that is seen most becomes the old place. The other fades out for 60 ms, takes the new target while nobody can see it, and fades in. If the new target is the one the kept layer already stands on, that layer comes back from where it is.
    - **The fades are made from script**, with `element.animate()` from the opacity that was read. A CSS transition keeps its old pace when it is interrupted late, and turns back in a single frame when it is interrupted early.
    - With reduced motion the script makes no fade, and the lamp switches at once. The layers never intercept pointer events and are hidden from screen readers.
    - **The place is measured, not given.** An object carries `data-lamp="hand"` on a wrapper that never lifts or turns, and the outermost `TableSurface` finds it. It measures again when something scrolls, changes size, or is added or removed, at most once per frame. The surfaces inside it draw the same place from their own corner.
- What the lamp points at is decided by one small function that takes the state and returns a target. It is separate from the drawing, so the order above and the table below can be tested without a browser.
- When several things happen at once, the lamp goes straight to the last target. It never visits the seats in between, and a new target ends the old movement.
- Light is never the only signal. Every seat the table waits for also has the brass turn marker and a text: "Your turn", "Anna's turn" or "3 players are choosing".
- On a board full of colour the lamp shows the area, and the selected mark of section 4 shows the exact object. A board needs both.

| Surface                 | Light at the centre, day  | Shade around it, day   | Light, evening            | Shade, evening       | Lit to shaded, day / evening |
| ----------------------- | ------------------------- | ---------------------- | ------------------------- | -------------------- | ---------------------------- |
| Wood                    | `rgb(255 255 255 / 0.15)` | `rgb(30 20 10 / 0.28)` | `rgb(255 196 120 / 0.25)` | `rgb(4 9 14 / 0.55)` | 1.93 / 2.40                  |
| Felt                    | `rgb(255 255 255 / 0.06)` | `rgb(4 9 14 / 0.45)`   | `rgb(255 196 120 / 0.20)` | `rgb(4 9 14 / 0.55)` | 1.95 / 2.17                  |
| A game's own dark board | `rgb(255 196 120 / 0.25)` | `rgb(4 9 14 / 0.45)`   | as day                    | as day               | 1.97 on `#0d1a33`            |

- **The lamp must be seen.** On any surface but a printed board that takes no lamp (next rule), the lit centre is at least 1.8 times as light as the shade (the WCAG ratio between the two results), and all text on it stays above 4.5 in both. A game that brings its own surface chooses its two values by that rule. A dark board is an object with its own colour, so its lamp is warm in both appearances; white light on navy cannot be seen in the day.
- **A printed board may take neither light nor shade from the lamp,** so that the print keeps its colours. The boards of Destination Göteborg and Four Fevers do so. The lamp then shows on the table round them, and a choice shades the board by itself.
- **Colours on a board.** Route colours do not show enough against every ground: on the pale board of Destination Göteborg the weakest, line 1, has 1.19 on land and 1.10 on the sea. So every free slot has a casing at least 2 px wide in a dark colour that the board brings, `#2a2320` there, drawn above the ordinary light. Against that casing the weakest line has 4.67. The casing has at least 3 against every pixel of the drawn map beside it, also in the shade of a choice.
- **Three sizes of pool.** Size is measured from the lit object's edge, so the lamp fits what it points at.

    | Pool   | Lights                                   | Light reaches            | Full shade from   |
    | ------ | ---------------------------------------- | ------------------------ | ----------------- |
    | Object | A seat, a card, a route, a button's slip | 48 px outside the object | 120 px outside it |
    | Area   | Your hand, a box in the lobby, a sheet   | 80 px outside            | 200 px outside    |
    | Page   | Landing and result                       | 46% of the table's width | The table's edges |

    The light is strongest at the object's centre and fades evenly to nothing at its reach. The shade starts at the object's edge. Compare the lit object with its neighbour, not with the far corner. Where neighbours stand closer than the reach, such as seats on a phone, the light cannot separate them; there the brass ring does it, and the lamp only adds mood.

- **When the lit object covers its own light.** A sheet or card hides the ground under it, so the pool must show outside it: leave at least 24 px of table on two sides. Where that is impossible, such as a full-width sheet on a phone, the lamp is only atmosphere, and place, size and enamel do the pointing. Log in, settings, rules and admin on a phone are such pages. A control inside a sheet is never pointed out by the lamp.
- The lamp makes a place stand out mostly by **shading what is around it**, not by adding light. More light than this makes white text on felt unreadable (2.67 at 0.45 in the day).
- Light and shade fall on wood, felt and a board's ground only. Routes, pieces and all text lie above them. They never cover a sheet, a card or the room, except when the lamp comes down.
- Cast shadows do not follow the lamp pool. They always fall to the lower right, so objects do not flicker when the turn changes.

**The lamp through a game**

| Moment                                                                                                                   | Lamp on                                                  | Pool              |
| ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------- |
| Everyone picks their first trips                                                                                         | Your trip cards                                          | Area              |
| Your turn opens                                                                                                          | Your hand and seat                                       | Area              |
| You pick a route                                                                                                         | The route, the cards that pay, the slip                  | Object, lamp down |
| You have drawn one card and may draw another                                                                             | The piles                                                | Area              |
| The server has not answered yet                                                                                          | Stays where it was                                       | Unchanged         |
| Anna's turn                                                                                                              | Anna's seat                                              | Object            |
| You are done, several others still choose                                                                                | The status line: "3 players are choosing"                | Object            |
| Ten seconds left on your turn, nothing picked                                                                            | The time, in the status line                             | Object            |
| Ten seconds left, something picked                                                                                       | Stays on the choice. The time gets its ring and its text | Object, lamp down |
| Connection lost, by the same rule as today (`isLost`: off the channel and a question has failed). Never for a short drop | The message with its button                              | Object            |
| The game is over                                                                                                         | The result                                               | Page              |

### Two appearances: day and evening

The settings keep the names Light and Dark. In the design they are the same table at two times of day.

- **Day** (light): cool window light over pale soaped ash. The pool is white, and is seen because the table around it is shaded.
- **Evening** (dark): the room is dusk blue, the table is dark, worn wood and the lamp is warm.

**Objects keep their colour, sheets follow the light.** Cards, pieces, enamel and box lids look the same in both. Sheets, the table, the felt and the room change. A card must be the same card at noon and at midnight; a form must not glare at midnight.

The landing page is always evening, because the hero is a picture of the lamp. Section 13 says how, so that neither the first paint nor a stored choice turns it back to day. Destination Göteborg's front page is always evening too, because its text lies on dark navy over the city. So is Four Fevers' front page, because its picture is of a table under the lamp.

Log in, register and the password pages belong to the same entrance, so they are also evening, unless the player has chosen Light. The way from the landing page to a form must not flash from night to day.

## 4. Colour

Colours are named after what they are, not where they are used.

| Token                      | Day                   | Evening               | Use                                                           |
| -------------------------- | --------------------- | --------------------- | ------------------------------------------------------------- |
| `room`                     | `#d5dee2`             | `#0f1b26`             | The bar at the top and what shows before the table has loaded |
| `table`                    | `#cdb693`             | `#3d2a1e`             | Wood ground                                                   |
| `felt`                     | `#1f5a60`             | `#123c42`             | Play area. A game may replace it                              |
| `on-felt` / `on-felt-soft` | `#ffffff` / `#c8dcdc` | `#ffffff` / `#b9d2d3` | Text on felt                                                  |
| `sheet`                    | `#fcfcfa`             | `#1b2a36`             | Paper                                                         |
| `sheet-soft`               | `#e9eae9`             | `#2c3a45`             | Hovered row, disabled plate, quiet fill on a sheet            |
| `ink` / `ink-soft`         | `#14212b` / `#4b5a65` | `#f2f4f3` / `#b0bec8` | Text on room, wood and sheet (`ink-soft` not on wood)         |
| `line`                     | `#677682`             | `#7a8b98`             | Input borders, meaningful rules                               |
| `link`                     | `#0052bd`             | `#8cc4ff`             | Links on sheet and room                                       |
| `success`                  | `#006640`             | `#6fdca8`             | Success text on sheet                                         |
| `danger-text`              | `#b31a26`             | `#ff9d97`             | Error text on sheet                                           |

The same in both appearances:

| Token                | Value                 | Use                                                                      |
| -------------------- | --------------------- | ------------------------------------------------------------------------ |
| `ivory`              | `#f1e6cb`             | Dice                                                                     |
| `card-stock` / `key` | `#fcfcfa` / `#14212b` | Card faces, and the dark print on cards, brass and pieces                |
| `enamel`             | `#0059cc`             | Main action. White text                                                  |
| `enamel-white`       | `#fcfcfa`             | Second action. `key` text and inner line                                 |
| `enamel-red`         | `#b31a26`             | Destructive action. White text                                           |
| `brass`              | `#d3a03c`             | Turn and win. `key` text, always with a `key` outline                    |
| `shade-down`         | `rgb(4 9 14 / 0.5)`   | On objects outside the choice (section 3), and one cover behind a dialog |

**Text, lines and icons take their colour from what they stand on**, never from the page:

| Stands on                                          | Text and icons                    | Soft text      | Lines          |
| -------------------------------------------------- | --------------------------------- | -------------- | -------------- |
| Room, sheet                                        | `ink`                             | `ink-soft`     | `line`         |
| Wood                                               | `ink`, only `display` and `title` | None           | None           |
| Felt                                               | `on-felt`                         | `on-felt-soft` | `on-felt-soft` |
| A game's own board                                 | `on-board`                        | None           | `board-line`   |
| Card stock, white enamel, brass, a piece, the slip | `key`                             | None           | `key`          |
| Blue and red enamel                                | White                             | None           | White          |

A game that brings a board must also bring `on-board` and `board-line`. Destination Göteborg's pale board uses `#33241a` for both. Without this rule `ink` on that board in the evening would be 1.34, which is invisible. The print on the blue backs of its cards uses `#ffffff` and `#9db0cf`, and the print on the sepia backs of its trips uses white and white at 60%.

### Seats

Five seats, the same in every game. The colours are all pale, with almost the same lightness (1.04 to 1.45 between any two), so in greyscale they cannot be told apart. Therefore the colour is never alone: each seat has a shape (as today) and a pattern on its pieces, both in `key`. Pieces placed on a board are the exception: they are plain, and the seat's marker names the owner.

- Every piece and seat marker has a `key` outline, at least 1.25 px on a piece and 2 px on a marker. Without it a white piece disappears on a pale table (1.96).
- A placed row of pieces also carries one seat marker at its middle. On parallel routes the markers are moved apart along the route, as `board-shapes.tsx` does today. Where they would still touch in the overview, they shrink to a plain dot with the seat's shape at 16 px, and if that does not fit either, only the pieces' colour is shown there and the detail view has the marker. On a board only the colour and the marker name the owner, so in the detail view every placed row has its marker, and trip pins and the like move aside for it where there is room.
- On a board your own pieces are at full strength and those of others at 60%, on a bed that is not dimmed. Dimmed, the five colours have a contrast of 4.77 to 6.46 against that bed, `#2a2320` in Destination Göteborg (needs 3).
- Off the board, pattern and shape must be told apart in greyscale at the smallest size the game uses, 10 px wide pieces and 24 px markers. T15 shows them at that size on its preview page. If two patterns cannot be told apart there, pieces under 14 px wide are drawn plain with the outline, and the seat marker alone names the owner.
- A game for more than five players adds seats with a new shape and pattern here before it is built. It does not invent its own.

| Seat | Colour    | Shape    | Pattern on pieces |
| ---- | --------- | -------- | ----------------- |
| 0    | `#ffffff` | Disc     | Plain             |
| 1    | `#ffd9b3` | Triangle | Diagonal stripes  |
| 2    | `#b3f2cc` | Square   | Dots              |
| 3    | `#e6ccff` | Diamond  | One wide band     |
| 4    | `#f2f299` | Cross    | Checks            |

### Checked contrast

Computed with the WCAG 2.2 formula from the hex values above.

| Pair                                                                    | Day                                   | Evening                            | Needs   |
| ----------------------------------------------------------------------- | ------------------------------------- | ---------------------------------- | ------- |
| `danger-text` on `sheet`                                                | 6.61                                  | 7.35                               | 4.5     |
| `ink` on `room` / `table` / `sheet`                                     | 11.99 / 8.35 / 15.94                  | 15.77 / 12.28 / 13.28              | 4.5     |
| `ink-soft` on `room` / `sheet`                                          | 5.21 / 6.93                           | 9.17 / 7.72                        | 4.5     |
| `line` on `room` / `sheet`                                              | 3.42 / 4.55                           | 4.96 / 4.17                        | 3       |
| `link` on `room` / `sheet`                                              | 5.23 / 6.95                           | 9.51 / 8.00                        | 4.5     |
| `on-felt` / `on-felt-soft` on `felt`                                    | 7.81 / 5.48                           | 11.99 / 7.55                       | 4.5     |
| White on `enamel` / `enamel-red`                                        | 6.36 / 6.79                           | same                               | 4.5     |
| `key` on `brass`                                                        | 6.91                                  | same                               | 4.5     |
| `success` on `sheet`                                                    | 6.87                                  | 8.72                               | 4.5     |
| `ink` in the brightest lamp light on `table`                            | 9.33                                  | 6.63                               | 4.5     |
| `on-felt` / `on-felt-soft` in the brightest lamp light on `felt`        | 6.70 / 4.70                           | 7.77 / 4.89                        | 4.5     |
| `ink` in the lamp's shade on `table`                                    | 4.83                                  | 15.91                              | 4.5     |
| `on-felt` / `on-felt-soft` in the lamp's shade on `felt`                | 13.04 / 9.15                          | 16.85 / 10.61                      | 4.5     |
| `on-board` / `board-line` on Destination's sea `#bccfda`                | 9.29 / 9.29                           | same                               | 4.5 / 3 |
| `on-board` / `board-line` on Destination's land `#e6d2a8`               | 10.05 / 10.05                         | same                               | 4.5 / 3 |
| `on-board` / `board-line` on Destination's park `#e3d4a4`               | 10.10 / 10.10                         | same                               | 4.5 / 3 |
| `on-board` over the shade of a choice there, weakest of the three (sea) | 5.37                                  | same                               | 4.5     |
| `on-board` on the pale edge of Destination's names `#f3e6c8`            | 12.05                                 | same                               | 4.5     |
| `on-board` on Destination's printed plates `#efdfb8`, shaded            | 11.30, 7.08                           | same                               | 4.5     |
| Copper `#b5541c` on them (large letters), shaded                        | 3.75, 3.19                            | same                               | 3       |
| White on the discs of Destination's score track `#1f4f6b`               | 8.79                                  | same                               | 4.5     |
| `on-board` / `board-line` on Destination's card backs `#204f7a`         | 8.53 / 3.88                           | same                               | 4.5 / 3 |
| White / white at 60% on the backs of Destination's trips `#8f5a36`      | 5.70 / 3.16                           | same                               | 4.5 / 3 |
| Line colour on its casing `#2a2320`, weakest (line 5)                   | 4.67                                  | same                               | 3       |
| The same in the shade of a choice                                       | 3.15                                  | same                               | 3       |
| `key` on `enamel-white`                                                 | 15.94                                 | same                               | 4.5     |
| `key` on a shaded card                                                  | 4.80                                  | same                               | 4.5     |
| `key` on seat colour 0 / 1 / 2 / 3 / 4                                  | 16.38 / 12.34 / 12.86 / 11.27 / 13.99 | same                               | 4.5     |
| Seat colour 0 / 1 / 2 / 3 / 4 on `felt`                                 | 7.81 / 5.88 / 6.13 / 5.37 / 6.67      | 11.99 / 9.04 / 9.42 / 8.25 / 10.25 | 3       |

A mark on a piece or token that `shade-down` covers is a shape and not text, so there it needs 3 (WCAG 1.4.11) instead of 4.5.

Objects with one colour in both appearances cannot reach 3:1 against every surface: enamel blue and red against dark surfaces, brass against pale ones. They are handled by construction, not by a new colour. Enamel always has its inner line (white, or `key` on white enamel), and brass always has its `key` outline.

### Focus

One focus ring for every surface, because one colour cannot work on wood, felt, paper and enamel. From the object outwards: 2 px gap, 3 px white, 3 px `key`. One of the two rings is always visible. In forced-colours mode it is the system outline. Focus never depends on the lamp.

A mark for "selected" or "last move" can lie on more than one surface too, so it uses the same two colours in its own shape: 2 px `key` and 2 px white, tight against the object with no gap. The focus ring goes outside it, so both show at once. On a pale board a dark line goes outside the white one, or the white would have 1.48 against the land of Destination Göteborg. It is 1.5 px there.

## 5. Typography

**Familjen Grotesk**, weights 400, 500, 600 and 700, from Bunny Fonts through the existing Vite font loader. It replaces Instrument Sans. It is a Swedish typeface with real character at large sizes, full å ä ö, and digits of equal width by default, so scores do not jump. One family for the whole platform keeps the "one strong sans-serif" of the approved direction.

| Style     | Size / line                            | Weight | Tracking | Use                                                                                                               |
| --------- | -------------------------------------- | ------ | -------- | ----------------------------------------------------------------------------------------------------------------- |
| `display` | `clamp(2.75rem, 6.2vw, 5.5rem)` / 0.96 | 700    | -0.035em | One per page: landing, game front page, result                                                                    |
| `title`   | `clamp(1.75rem, 3vw, 2.5rem)` / 1.1    | 700    | -0.02em  | Page heading                                                                                                      |
| `heading` | 1.375rem / 1.2                         | 600    | -0.01em  | Sheet heading                                                                                                     |
| `body`    | 1.0625rem / 1.55                       | 400    | 0        | Text, at most 68 characters wide                                                                                  |
| `label`   | 0.9375rem / 1.35                       | 600    | 0        | Field labels, buttons, tabs                                                                                       |
| `small`   | 0.875rem / 1.45                        | 400    | 0        | Help text. The smallest size on a page, sheet or control                                                          |
| `count`   | 0.75rem / 1                            | 600    | 0        | Only numbers in a seat, a count badge, and names on a board. Nothing is smaller, as seen on the screen after zoom |
| `score`   | 1.75rem / 1                            | 700    | -0.02em  | Points and counts. 1.25rem on a phone                                                                             |

- Digits that change (`score`, `count`, the time) also set `tabular-nums`, in case the fallback font shows.
- Sentence case everywhere. No letter-spaced capitals, except place names printed on a game map.
- Only `display` and `title` may stand directly on wood. All other text stands on a sheet, felt, or the room.
- Headings are left aligned. Centring is kept for the winner.

`label` on a 48 px button and `body` in a field are the control sizes. The font is loaded with Swedish characters included.

**Games bring their own lettering** for their box lid and board. It is delivered as artwork or as one font file of at most 30 KB, and is never used for controls.

## 6. Shape and depth

A corner belongs to its object. There is no general corner radius.

| Object                          | Corner                                                                      |
| ------------------------------- | --------------------------------------------------------------------------- |
| Sheet, dialog, menu             | 3 px (cut paper)                                                            |
| Input                           | 4 px                                                                        |
| Piece                           | 4 px                                                                        |
| Die                             | 18% of its width                                                            |
| Box lid                         | 5 px                                                                        |
| Enamel button                   | 10 px                                                                       |
| Card                            | 7% of its width, written `7% / 5%` for a 5:7 card, or the corner turns oval |
| Felt                            | 28 px, or none when it reaches the screen edge                              |
| Token, seat marker, turn marker | Round                                                                       |

Height is how far an object is from the table. An object has exactly one height at a time.

| Height            | Objects at rest                | Rises to                                                  |
| ----------------- | ------------------------------ | --------------------------------------------------------- |
| 0 Printed         | Text, map, felt, printed track |                                                           |
| 1 Resting         | Sheet, card, button, token     | Card: 2 on hover, focus or selection, if it can be picked |
| 2 Raised          | Piece, die, box                | Box and die: 3 on hover, focus or while rolling           |
| 3 Held            | A card or piece that is moving |                                                           |
| 4 Above the table | Dialog, menu, toast            |                                                           |

The shadow tokens are `shadow-rest`, `shadow-raised`, `shadow-held` and `shadow-above` for heights 1 to 4.

In the evening a shadow is hard to see on dark wood, so sheets, dialogs and menus also have a 1 px `line` edge there (3.86 against the table, 4.17 against another sheet).

An object touching the table has a tight contact shadow straight under it and a softer cast shadow. When it rises, the contact shadow fades and the cast shadow moves away and softens, so `shadow-held` has no contact layer.

## 7. Layout

- The table fills the page below the bar, edge to edge. Objects lie on it, with space between them. Do not split a page into boxes.
- **The bar** (T16) stands on the room: 56 px high on a phone, 64 px on wider screens, with no shadow. Logo to the left, then Lobby, language and the player's menu to the right. The current page is marked with a white enamel plate, as a tab. On a phone only the logo and the player's menu are left; the menu holds the rest. In a game the bar is gone and one 44 px menu button remains in the status line.
- Text starts from one left edge. The object the page is about sits to the right of the text on wide screens and follows the rule for narrow pages below.
- Spacing steps: 4, 8, 12, 16, 24, 40, 64, 96 px. Inside an object use 24 or less. Between objects use 40 or more on wide screens, 24 or more on phones.
- Smallest width 360 px. Touch targets are at least 44 × 44 px.
- Sizes: button and field 48 px high, small button 44 px. Card 5:7, 64 to 160 px wide (44 px in the compact form on a phone), and at least 96 px wide where its art should be seen. Die 56 px. Token and seat marker 32 px, 24 px on a board. Piece length follows its slot, at least 10 px wide on a phone.
- A card in a fanned hand is known by the strip that shows: number or symbol in its top left corner, and the count badge on that same corner. Nothing the player needs is printed only on the right side or the bottom.
- The corner holds, from the left: count, number or symbol, colour. On a card the symbol is printed on card stock, and its colour is a dot beside it, because a symbol in the colour itself falls below 3 when shaded. The check mark for a picked card stands in the opposite corner. When a card rises, its neighbours move apart, so that it never covers their corner.
- Cards may be turned up to 9 degrees. Sheets, buttons and anything with a form are never turned.

```
Landing, wide                              Landing, phone
+----------------------------------+       +----------------+
| Game Room              SV  Log in|       | Game Room   SV |
|                      ,-----.     |       |    ,------.    |
|                    /  lamp   \   |       |   / table  \   |
| Play board        |  cards    |  |       |   \ still  /   |
| games online      |  ticket   |  |       | Play board     |
|                    \ pieces  /   |       | games online   |
| [Play as guest]     `-----'      |       | [Play as guest]|
| [Log in]                         |       | [Log in]       |
+----------------------------------+       +----------------+

Lobby, wide                                In a game, wide
+----------------------------------+       +----------------------------------+
| Game Room      Lobby     Anna  v |       |   seat     seat (lamp)    seat   |
| Hi Anna                          |       | +------------------------+ pile  |
|  +--------+  +--------+          |       | |         board          | [ ][ ]|
|  | box    |  | box    |   sheet: |       | |                        | [ ][ ]|
|  | (lamp) |  |        |   your   |       | +------------------------+       |
|  +--------+  +--------+   stats  |       |      / your hand, fanned \       |
+----------------------------------+       +----------------------------------+

In a game, phone (360 x 640)               Waiting room, phone
+------------------+                       +----------------+
|(Your turn)  0:42=|  status, 44 px        | Room K7M2P8    |  sheet
|[o31][^24][#18]...|  five seats, 44 px    | [Copy the link]|  (lamp while you are alone)
|+----------------+|                       |                |
||     board      ||  all height that is   | (o) You        |  seats on felt
||  detail view   ||  left, at least 45%   | /^\ Anna       |
||                ||                       | ( ) empty      |  empty place
|| slip [Claim]   ||  the choice stays     |                |
|+----------------+|  visible above it     | [Start]        |  (lamp when you can start)
|[c][t][ ][ ][ ][ ][ ]  seven of 44 px    +----------------+
|/ hand, fanned  \ |  scrolls sideways
+------------------+

In a game, phone on its side
+----------------------------------------+
|(Your turn) 0:42 [o31][^24][#18][<>27] =|
|+-------------------------+ [c][t][ ][ ]|
||                         | [ ][ ][ ]   |
||         board           | hand, two   |
||                         | rows        |
|+-------------------------+ slip [Claim]|
+----------------------------------------+
```

The drawing of a game on a wide screen shows the piles beside the board. That is the layout of windows where a card on the board would be under 64 px wide. In larger windows the shared cards lie on the board, and the seats or the hand give up room to it, so that the board grows:

```
In a game, wide, with cards on the board
+----------------------------------+
| +----------------------+ status  |
| | [deck][used]  track  | seats   |
| |                      |         |
| |        board  [deck] | what    |
| | track         [used] | you can |
| +----------------------+ do      |
|      / your hand \       tools   |
+----------------------------------+
```

**Sizes in between**

- Up to 639 px: phone. 640 to 1023 px: the wide layout with the piles in a row under the board. From 1024 px: the wide layout.
- The landing page is an exception, because its picture has two stills. Its layout follows the shape of the window, by the same media queries for the picture and the CSS:
    - `(max-aspect-ratio: 7/10) and (min-width: 22em) and (min-height: 35em)`: the tall still, with the text over its lower part.
    - Otherwise `(min-aspect-ratio: 7/10) and (min-width: 40em) and (min-height: 22em)`: the wide still, with the text on its left.
    - Everything else: the wide still as a band on top, with the text on the flat table below it.
    - The tall still in a window narrower than 40em is only given 720 px wide, also on a sharp screen, because it loads faster.
- Lower than 560 px, 560 to 1023 px wide: the phone on its side, as above. Narrower and lower, such as 360 x 540 with a keyboard open: the upright phone layout, and the page scrolls.
- What gives way first when room runs out: empty space, then artwork, then soft text, then card size. Never the main action, a seat, the time or the size of a target.
- Buttons, tabs and fields grow with their text. Swedish labels are long; nothing is cut with dots except a player's name.
- On a narrow page the text and main action come first, then the picture. On the landing page the picture comes first, but the action must be visible without scrolling at 360 x 640.

**A game on a phone**

- The status line always says what the table waits for, and the time left when there is a limit. Nobody or several may be active: "Choose your trips", "3 players are choosing", "Anna's turn", "The game is over". Without a limit the place of the time is empty.
- A seat shows marker and score, and under them cars left and number of cards in `count`, each with its small symbol. The active seat has a brass ring. Five such seats fit in 360 px (65 px each, 44 px high). A tap shows the name and the rest.
- The row of piles holds everything that can be drawn. For Destination that is two decks (cards `c`, trips `t`) and five face-up cards: seven of 44 px with 6 px between them and 8 px at the edges is exactly 360 px. Drawing trips commits the player to keep at least one, so it is a move with a choice and goes through the slip.
- Compact cards show symbol and number, art as background only. A long press or the detail button shows the full card.
- The slip with the button never covers the object it is about. If it would, the board moves up by that much; this is the player's own action, so it does not break the camera rule.

**Two board views**

| View     | Shows                                                                                                     | Used                                     |
| -------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Overview | The whole board. Owners, routes and marks. No place names smaller than `count`; they are left out instead | At the start, and through one button     |
| Detail   | Names, slots and all actions, at the place and zoom the player last chose                                 | When the player zooms or picks something |

When another player does something outside the picture, a marker appears at that edge and a "Show move" button. The board does not go there by itself, and after "Show move" one tap returns to where the player was.

**Touch and small objects.** The 44 px target is the smallest distance a finger is given, not the size of the drawing.

- In a fanned hand, at least 44 px of every card is uncovered. With more kinds of cards the hand scrolls.
- On the board a tap searches within 22 px. One route found: it is picked. Several found: a short list with their names, colours and lengths. The nearest is never picked in silence.
- Pieces and markers on the board are not targets of their own. Their route is.

## 8. Motion

Things on the table have weight. They are quick to answer and slow to settle.

| Token     | Time                                    | Curve                             | Use                                                        |
| --------- | --------------------------------------- | --------------------------------- | ---------------------------------------------------------- |
| `press`   | 90 ms                                   | ease-out                          | Button goes down                                           |
| `lift`    | 160 ms                                  | ease-out                          | Card or box rises on hover, focus or selection             |
| `move`    | 320 ms                                  | ease-in-out                       | Card travels, panel opens                                  |
| `settle`  | 420 ms                                  | One small bounce, 4% past the end | Piece, die or card lands                                   |
| `light`   | 700 ms, 200 ms when the lamp comes down | ease-in-out                       | The lamp moves to the next seat, or comes down on a choice |
| `moment`  | 1200 ms at most                         | Composed                          | A completed trip, the winner                               |
| Showpiece | 12 to 45 seconds                        | Composed by the game              | The flight over the finished board. See below              |

- **Input comes first.** A player can act at once. Motion never delays a legal move; a new action finishes the old animation immediately.
- Several events at once play in order, 60 ms apart, in at most 1200 ms in all. After that, jump to the final state.
- Animate `transform` and `opacity` only. Never animate a blurred shadow; fade between two.
- Nothing moves by itself. On the landing page the lamp is on from the start, and the table answers the visitor. A wooden tram rolls a quarter of its length when it is pressed and back at the next press, a card lifts under the pointer, and the lamp leans at most 4% towards the pointer. On touch only the trams answer. Its trams and its lamp move with `ease-out` and not the curves above: they answer a hand and should start at once. Moving scenery (the 3D city) has a visible pause button.
- One `moment` at a time.

**A showpiece** is a film the player chooses to watch, like the end-of-game flight. It starts from a button, or by itself only after the game is over and with the result already on screen. It can always be skipped and paused, it never holds back a result or another player, and with reduced motion it is replaced by a still picture with the same content.

### Five beats of a game

Everything else in a game stays calm so that these can be felt. Points for a claimed route are given at once, and simply travel to the seat with `move`, after the pieces have landed. A card that another player draws travels to their seat, face up from the row and face down from the deck.

| Beat                | What happens                                                                                                                                                                                                                                                                                                                                                                                         | In text                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| A player joins      | Their piece drops on the empty place and settles. Not built yet in Destination Göteborg                                                                                                                                                                                                                                                                                                              | "Anna is here"                                                              |
| Your turn           | The lamp comes to your place, the brass marker lands on your seat, your hand rises 6 px once. The marker lands on any seat that gets the turn                                                                                                                                                                                                                                                        | "Your turn". The page title changes too, for a player in another tab        |
| A trip is completed | Brass lands on your own trip card and lamp light lies on that card. If a stack hides the card, the light is on the number that stands for it ("+2"). The text is a toast that never takes a press. Only you see it: other players' trips are secret until the end. Look only at trips you hold: at the end `completedTripIds` lists everyone's. No points move, because trips are counted at the end | "Trip completed. 10 points when the game ends"                              |
| Last round          | The lamp takes in the whole table for one `moment`                                                                                                                                                                                                                                                                                                                                                   | "Last round. Everyone has one turn left"                                    |
| The result          | The lamp opens to the page. Winner first, with brass. Every other player gets their own best thing in the same size: most points for trips, longest route, most routes, or else their best trip or their number of routes. A personal record waits for data from the server. The scores are final from the start, and copies of the trip points travel into them here, and only here                 | Place, points and that one thing. Everyone who shares first place has brass |

While waiting, a player can do everything except move: look around the board, plan, read trips and sort the hand. The lamp on someone else never locks anything.

### Reduced motion

With `prefers-reduced-motion: reduce` the end state appears at once. No travel, bounce, roll, tilt or cursor-following light. A fade of at most 120 ms is allowed where it helps the player notice a change. What moves is never the only message. CSS cannot stop motion made in JavaScript or three.js, so every helper asks for the preference itself. A busy sign must still be seen: the spinner becomes a still clock symbol.

Screen readers hear what the game already announces today, including its choice not to read out every bot turn. A game that adds an event adds its text.

## 9. Primitives and their states

The components of T15. Every state differs by more than colour.

| Primitive        | Material and colour                                                                                                                                                                                                                                                                                                                                                                                                                           | Corner, height     | States                                                                                                                                                  | Motion                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `TableSurface`   | Wood, `table`. Holds the lamp                                                                                                                                                                                                                                                                                                                                                                                                                 | None, 0            | Day, evening, plain (settings, admin and legal: lamp but no texture)                                                                                    | `light`                                                                   |
| `PaperPanel`     | Sheet, `sheet`                                                                                                                                                                                                                                                                                                                                                                                                                                | 3 px, 1            | Resting, open topic (the lamp is on the table behind it)                                                                                                | Fades in and slides up 16 px in the time of `move`, by its own transition |
| `TactileButton`  | Enamel: blue, white or red                                                                                                                                                                                                                                                                                                                                                                                                                    | 10 px, 1           | See below                                                                                                                                               | `press`                                                                   |
| `PlayingCard`    | `card-stock` with `key` print                                                                                                                                                                                                                                                                                                                                                                                                                 | 7%, 1              | See below                                                                                                                                               | `lift`, `move`, `settle`                                                  |
| `Piece`          | Painted wood in the seat's colour and pattern                                                                                                                                                                                                                                                                                                                                                                                                 | 4 px, 2            | Placed, just placed, last move (the mark of section 4)                                                                                                  | `settle`                                                                  |
| `CardPile` (T79) | Cards on top of each other in a printed place with cut corners, its name and number at the top, beside the pile, or not at all where the card has them. Visible edges down to the right, each 2 px: a light card and a thin dark line. One for each four cards, 1 to 14. Where fewer have room, each stands for more cards, and a page may say that fewer than 56 cards are a full pile. Used cards lie slightly turned, the top one as given | 7%, 1 to 2         | Full, thin, empty (the place with 0, no cards). The number stands on it as text. The page says how many edges have room                                 | None of its own                                                           |
| `Die`            | `ivory` with `key` pips                                                                                                                                                                                                                                                                                                                                                                                                                       | 18%, 2             | Resting, rolling, result (pips, and the number as text), cannot be rolled now (does not rise, keeps the focus, and the reason stands in text beside it) | At most 900 ms, then `settle`                                             |
| `Token`          | White enamel with `key` symbol. Brass if earned, then `shade-down` at 85% so that the symbol keeps 3.06                                                                                                                                                                                                                                                                                                                                       | Round, 1           | Resting, selected (the mark of section 4), spent (outline only, no fill)                                                                                | `settle`                                                                  |
| `ScoreTrack`     | Printed on felt or a sheet, never on wood, with the line and text colour of that surface (section 4). Seat markers in painted wood                                                                                                                                                                                                                                                                                                            | 4 px, 0. Markers 2 | At rest, moving, shared space (markers fan out so each shape shows)                                                                                     | `move`                                                                    |

Effect helpers in `resources/js/lib/motion.ts`: `lift` (rises), `move` (travels), `settle` (lands), `fly` (a copy travels to where the thing lies), `flyAway` (something made for the flight travels and is taken away), `nudge` (up a little and back), `turn` (a card turns over), `roll` (a die rolls) and `glow`. `startsInTurn` gives several movements their starts. **Glow is lamp light on one object**: the evening lamp colour, spread 24 px around it, for at most one `moment`. Where other things lie close, the light stays on the object, multiplied so that its text stays dark. It is not a permanent state. With reduced motion glow shows nothing.

**`TactileButton`**

| State    | Looks like                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| Resting  | Flat enamel, inner line, `shadow-rest`                                                                      |
| Hover    | Top highlight brightens. The button does not rise                                                           |
| Pressed  | Moves 1 px right and 2 px down, loses its cast shadow                                                       |
| Focus    | The focus ring                                                                                              |
| Busy     | Keeps its size and label, adds a spinner before the label, ignores presses                                  |
| Disabled | Flat, no shadow or inner line, `ink-soft` text on a `sheet-soft` plate. The reason stands in text beside it |

**`PlayingCard`**

| State          | Looks like                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| Resting        | `shadow-rest`                                                                                                |
| Can be played  | A 2 px `enamel` line just inside the card edge, on the card stock, and named as playable to screen readers   |
| Hover or focus | Rises 18 px (height 2) with `lift`, when it can be picked. On touch there is no lift before the tap          |
| Selected       | Stays raised, with a check mark in the corner                                                                |
| Not playable   | Stays on the table and stays readable. Never faded below the contrast limits. Never rises, not even on focus |
| Face down      | The game's card back                                                                                         |
| Turning over   | 320 ms around the vertical axis. A fade with reduced motion                                                  |

**Choices**

| Control          | Off                                                                | On                                                                                                    |
| ---------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Checkbox, radio  | `line` outline on the sheet                                        | Blue enamel plate with a white mark                                                                   |
| Switch           | Track filled with `line`, white knob with a `key` edge to the left | Blue enamel track, knob to the right, "On" as text for screen readers                                 |
| Tabs             | Text on the sheet, `label` style                                   | White enamel plate with its full `key` line all around. The plate alone cannot be seen on a day sheet |
| Select, menu row | Text on the sheet                                                  | Check mark at the row, `sheet-soft` fill                                                              |

**One of a few** (`SheetChoice`), such as appearance, language and how your numbers are split: tabs side by side on a sheet. The chosen one also has a check mark, so it can be told without colour. On screens under 20rem the tabs stand on top of each other and the check mark is left out, and the `key` line around the plate tells it instead.

**Form fields on a sheet:** resting (`line` border), focus (ring), error (2 px `danger-text` border, an icon and the message under the field), disabled (no border fill, `ink-soft`).

**The slip** is the strip that shows what will happen and holds the one button. It is `card-stock` with `key` text in both appearances, because it must win over the table when the lamp is down. Height 4, corner as a sheet.

**The chat of a match** has two parts, in `resources/js/components/chat/`. The game chooses their places.

- `ChatButton` is a white enamel plate, at least 44 x 44 px. The number of new messages stands on its corner, on blue enamel with a white line.
- `ChatPanel` is a sheet at height 1, with the messages over the field. It is not a dialog, so the match goes on beside it. The game gives its height, down to 100 px. Under 11rem the heading is only for screen readers. Each name stands beside a dot in the colour of the seat, so the colour is never alone. Three dots pulse while someone is writing, and stand still with reduced motion. What went wrong stands in text over the field, and what was written stays.

**Sound** has two parts, in `resources/js/components/sound/`. The game chooses their places, by the rules in section 10.

- `SoundButton` is a white enamel plate, at least 44 x 44 px, with a loudspeaker that is crossed when sound is off. It is a switch named "Sound", so a screen reader says whether it is on. One press turns sound on or off.
- `SoundVolume` is a group of rows for the game's menu: "Volume" with low, medium and high, each at least 44 px high. The level in use has a check mark and the `sheet-soft` fill. Picking one leaves the menu open. While sound is off, the level is only saved.

### From picking to done

The same for every move with a choice, in every game:

1. **Pick.** The object gets the selected mark and the lamp comes down.
2. **See.** The slip says what it costs, what it gives and what is left to choose, such as which cards to pay with.
3. **Confirm** with one button named after the move: "Claim the route", never "OK".
4. **Waiting for the server.** The choice stays lit, the button is busy, nothing else can be picked.
5. **Done** or **not done**. Done: the piece lands and the lamp goes up. Not done: the choice is still there if it is still legal, and the slip says why.

A tap on the empty table, Escape or the slip's cross cancels in steps 1 to 3. A move that takes effect at once, such as drawing a card, says so on the object before it is pressed when it costs more than usual, such as "Whole turn".

### States of a page and of a game

| State                                                              | On the table                                                                                | Words                                                           | Way out                                     |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------- |
| Loading                                                            | The flat shapes of the objects at their final size. No shimmer. No lamp                     | Announced to screen readers                                     |                                             |
| Partly loaded                                                      | What has arrived can be used. The missing object is its flat shape                          | None for art. "Statistics could not be loaded" for facts        | "Try again" on that object only             |
| Empty                                                              | An empty place                                                                              | One line that says what goes there                              | One action                                  |
| Failed                                                             | The object stays                                                                            | A sheet beside it says what happened                            | One action                                  |
| Saved                                                              | A green check and text on the same sheet, beside the button, for 4 seconds                  | "Saved"                                                         |                                             |
| Move not confirmed (no answer within the time the game uses today) | The board as it was, with the attempted move as an outline                                  | "We do not know if your move was received"                      | "Check the table". Never "Send again" first |
| Move refused                                                       | The objects return with `move`                                                              | The reason                                                      | The choice is open again if it is legal     |
| Out of date                                                        | The true board replaces the old. A choice that is no longer legal is let go                 | "The table has changed"                                         |                                             |
| Connection lost                                                    | The last known board, shaded. It can still be explored, and what can be pressed is as today | "Connection lost. Trying again"                                 | "Try now"                                   |
| A player is away                                                   | Their piece lies down at the seat                                                           | "Anna is away"                                                  | What the game does next                     |
| Seat to recover                                                    | The seat stands empty with your marker                                                      | "This is your seat"                                             | "Take your seat"                            |
| Time running out                                                   | From 10 seconds: the time in `score` size with a `danger-text` ring                         | "10 seconds left" once, then "Time is up" and what the game did |                                             |

### Things above the table

| Object  | Place                                                             | Behind it                    | Leaves                                                                                                                                   |
| ------- | ----------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Dialog  | Centre. On a phone at the bottom edge, full width                 | `shade-down` over everything | Its button, Escape, a tap outside. Not by a tap outside if something typed would be lost                                                 |
| Menu    | At its button                                                     | Nothing                      | Choice, Escape, a tap outside                                                                                                            |
| Toast   | Bottom centre, above the hand. One at a time, the newest replaces | Nothing                      | After 5 seconds, or a press. A toast that can lie over something that takes a press takes none itself. Never the only place for an error |
| Tooltip | At the object, `sheet`, `small`                                   | Nothing                      | Shown on hover and focus. Never holds something that is only there                                                                       |

A dialog never opens another dialog. On the table it is `SheetDialog`, a sheet whose content scrolls inside it when the screen is low. The game table uses it since T33.

Light, shade and disabled looks only show what is allowed. The server decides what is allowed, as today.

### Keyboard

A whole turn can be played without a pointer.

- Tab moves between groups: status, seats, board, piles, hand, slip. Arrow keys move inside a group. Enter or Space picks, Escape lets go and returns the focus to where it was.
- The board has an equal way in as a list of routes and places, with the same actions.
- The lamp, another player's move or a new turn never moves the focus. A new turn is announced.
- The focused card rises above its neighbours, and no edge cuts its ring.
- The game screen has one main heading and landmarks for board, hand and players.

## 10. Art

All art shares the lamp: lit from the top left, warm highlights, shadows with colour in them and never pure black.

- **Stills of the table** (T17): photographic, taken from a seated player's eye, 28 to 45 degrees above the table. Shallow focus on one object. Real wear on the wood and card edges. No people, no text in the picture except the number on the tram card, and an empty dark area for the heading: on the left in the wide still, below the objects in the tall one.
- **Card art** (T31): ink line with watercolour, as on the approved mockup cards. One subject, seen from the front at an angle, filling two thirds of the picture, on a pale wash that fades to `card-stock`. A 6% border. The number or symbol is set in type outside the picture, never painted into it.
- **Avatars** (T26): drawn as painted wooden pieces, front on, at most four flat tones plus one highlight, on a round `card-stock` disc. Must be recognisable at 24 px. The seat's colour, when needed, is a ring around the disc.
- **Box lids:** the game's name at the top, as text until the game brings its own lettering. Below it a square drawing in the room that the name leaves, whole and never behind the name. It fades to `card-stock` at every edge, is cropped tight to its subject and has no text in it. A thin light edge at the top and left, and 6 px of box side visible at the right and bottom.
- **One screen, one drawing style per kind of object.** Ground is photographed or rendered (wood, felt). Printed things are drawn: card art and box lids in ink and watercolour. What lies on a board is a 3D object: rendered pieces, pawns, buildings and markers, and piles of cards that show how thick they are. What is printed on a board is flat. Avatars, signs and the marks of players outside the board are flat shapes with one highlight. A photograph is never printed on a card, and a drawing never stands on the table as if it were an object. The photographic stills are used on the landing page only. A card in a still is a real printed card carrying our own drawn art, so picture and game show the same card.
- **Icons:** the Lucide set already in use, 2 px line, in the text colour of what they stand on.

### Sound

- **No design may depend on sound.** Every sound follows something that is also seen or written.
- **On from the start, at a low volume.** Nothing plays before the visitor has pressed something. The choice is kept in the browser and is the same for every game.
- **A game with sounds always has the switch in view in a match**, and the volume in its menu. A game without sounds shows neither.
- **A sound plays when its event is seen, or not at all.** It is never saved for later, and it never holds up a move.
- **One player for all games**, `resources/js/lib/sound.ts`, which a game reaches through `useSounds()`. A game never makes its own, and never overrides a phone's silent switch.
- **Reduced motion does not turn sound off.** They are two choices.
- **The licence must allow the file in a public repository**, and each source goes in the credits.

### Logo

A hanging lamp whose light forms a game pawn: the shade is the head, the light the body and the pool the foot. The drawings and the script that exports them are in `resources/art/logo/`.

| Drawing    | Use                                                 | Smallest size |
| ---------- | --------------------------------------------------- | ------------- |
| Mark       | App icons and other places with room                | 48 px         |
| Small mark | The bar (28 px), log in (36 px) and the browser tab | 16 px         |
| Lockup     | Mark and name together, outside the app             | 48 px high    |

- **Colours:** tile `#0f1b26`, shade `#fcfcfa`, light `#ffc478`, pool `#ffe3bd`. The same in day and evening. The name in the lockup is `#0f1b26` on light and `#fcfcfa` on dark.
- **Clear space:** at least a quarter of the mark's width on every side.
- **In the evening room** the tile has the colour of the room and disappears, so the lamp hangs in the bar itself. This is meant: no outline.
- **The logo is not the lamp of the screen.** It never moves or lights up, and it does not count as the one lamp pool of section 3.
- **Never** recolour, turn, stretch or cut it, take away the tile, or add brass, a gradient, a glow or a shadow. In the bar the name is text beside the mark, not the lockup.

## 11. Mood per page

| Page                               | On the table                                                                                                                                     | Lamp on                                                                                                                            | Notes                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing                            | Objects from our own games: a tram card, a ferry card, a ticket, a piece of route board and a painted wooden tram. Never a general deck of cards | The objects                                                                                                                        | Always evening. The boldest page. Every new game brings a version of this page with its own objects, and a visit shows one at random (rule 7 in `.ai/rules/game-modules.md`). The objects named here are Destination Göteborg's. The number on the tram card is the only text in it. The table answers, see section 8. That is decoration: no action depends on it, and without it the picture is whole |
| Lobby                              | Game boxes. One sheet with your statistics, once there are any                                                                                   | First that applies: a game with a match you have not finished, a room that waits for you, the game last played, the first game     | Boxes, not a grid of equal tiles. The lit box is largest. With one game it stands alone, large. A guest's sheet says that an account keeps the statistics. A player with an unconfirmed email gets the sheet with a link to confirm it                                                                                                                                                                  |
| Game front page                    | The open box with the game's own art                                                                                                             | The way to start                                                                                                                   | The game decides the picture. The platform decides the controls. Destination Göteborg shows its city in 3D instead of a box, and is always evening. Four Fevers shows a picture of its open box on the dark table, and is always evening too                                                                                                                                                            |
| Log in and register                | One sheet                                                                                                                                        | The sheet                                                                                                                          | Fast and calm. A die beside it from 1024 px, nothing in front of the fields                                                                                                                                                                                                                                                                                                                             |
| Settings                           | Sheets, one per topic                                                                                                                            | The open topic                                                                                                                     | Flat table colour, no texture. The menu lies on a sheet of its own. The open topic is the one with the keyboard focus: the first sheet on arrival, or the one that the address names by its hash. A focus elsewhere, also in a dialog, leaves the lamp where it is                                                                                                                                      |
| Admin                              | One wide sheet, a ledger                                                                                                                         | The sheet                                                                                                                          | Flat table colour, no texture. Dense rows, no turned objects. Speed over mood                                                                                                                                                                                                                                                                                                                           |
| Room and join (an invitation link) | One sheet with the host's name, the game's box and one field                                                                                     | The sheet                                                                                                                          | Shows the host's display name and nothing more about them. A guest's first meeting with Game Room. From link to seat in one screen, no account needed, with the checks the server has today                                                                                                                                                                                                             |
| Waiting room                       | The game's felt with the seats around it. Empty places are visible                                                                               | The invitation link while the host is alone, then the start button. For a guest: the seat of the host, with "Anna starts the game" | Arriving players put their piece down with `settle`                                                                                                                                                                                                                                                                                                                                                     |
| In a game                          | Felt or board, seats, hand, piles                                                                                                                | See the order in section 3                                                                                                         | No panels. Details appear on selection                                                                                                                                                                                                                                                                                                                                                                  |
| Replay after your own game         | The finished board as a showpiece                                                                                                                | The result                                                                                                                         | For those who played                                                                                                                                                                                                                                                                                                                                                                                    |
| Shared flight                      | The owner's own route, as a showpiece                                                                                                            | The owner's score                                                                                                                  | Open to anyone with the link, so it shows only the owner's handle, avatar, score, route and date, and a link to the profile only when the owner made it public. Never another player, the winner or the room. Tests guard this today                                                                                                                                                                    |
| Share image                        | The box lid's lettering, the owner's route and score                                                                                             | The route                                                                                                                          | A still made on the server, under the same limit as the shared flight. Readable at 600 px wide. The server cannot use the web font: the task adds a font file with a licence for it                                                                                                                                                                                                                     |
| Profile and results                | Score sheet and the seat's pieces                                                                                                                | The result                                                                                                                         | Brass for what was earned                                                                                                                                                                                                                                                                                                                                                                               |
| Rules, legal and credits           | One sheet for reading                                                                                                                            | The sheet                                                                                                                          | At most 68 characters a line                                                                                                                                                                                                                                                                                                                                                                            |
| Not found and errors               | An empty box insert                                                                                                                              | The way back                                                                                                                       | Say what happened and offer one action                                                                                                                                                                                                                                                                                                                                                                  |

## 12. What a game may change

| A game module may set                                               | A game module may not change                                                       |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Felt colour, and the board, which follows the game's printed board  | Light direction and height scale                                                   |
| Box lid art and lettering                                           | Meaning of the materials                                                           |
| Card fronts and backs, tickets                                      | Enamel, brass and focus ring                                                       |
| Its own type colours, with symbols, and `on-board` and `board-line` | Seat colours, shapes and patterns                                                  |
| Its own `moment` effects                                            | Motion times, reduced-motion rules, type scale, and the steps from picking to done |

**Exceptions.** A game that truly needs something from the right column (a sixth seat, a second lamp, another motion time) gets it by a decision in section 17 of this document, with the reason. It is not done silently in the game module.

A game sets its values on one wrapper element, in one CSS file of its own that the contrast test also reads. A felt it chooses must carry the fixed `on-felt` colours at 4.5 or more, in lamp light too.

A wrapper reaches only what CSS draws. The 3D city reads colours from the root of the page, and the picture made on the server has its own copy in `DrawFlightPreview.php`. Colours used there stay global, as `--color-type-*` is today, and a change is made in both places.

Destination Göteborg keeps its line colours and symbols, and brings a pale board, the same by day and in the evening: sand-coloured land `#e6d2a8`, pale blue sea `#bccfda`, ink `#33241a` and a dark bed `#2a2320` under every route. They are in `.goteborg-board` in `app.css`. Its `shade-down` is 0.25 there and not 0.5, so that routes and names can be read while a player chooses. The backs of its cards are blue (`#204f7a`) and those of its trips sepia (`#8f5a36`). Its navy (`#0d1a33`) is left on the maps of the profile and on the picture of a flight.

## 13. Tokens for the code

For T15. Names are Tailwind 4 theme names; `:root` holds day and `.dark` holds evening.

```css
/* Static, because boards, games and three.js read tokens by name at run time. */
@theme static {
    --font-sans: 'Familjen Grotesk', ui-sans-serif, system-ui, sans-serif;

    /* From :root and .dark, with the names and values of section 4. */
    --color-room: var(--room);
    --color-table: var(--table);
    --color-felt: var(--felt);
    --color-on-felt: var(--on-felt);
    --color-on-felt-soft: var(--on-felt-soft);
    --color-sheet: var(--sheet);
    --color-sheet-soft: var(--sheet-soft);
    --color-ink: var(--ink);
    --color-ink-soft: var(--ink-soft);
    --color-line: var(--line);
    --color-link: var(--link);
    --color-success: var(--success);
    --color-danger-text: var(--danger-text);

    /* The same in both appearances. */
    --color-card-stock: #fcfcfa;
    --color-key: #14212b;
    --color-ivory: #f1e6cb;
    --color-enamel: #0059cc;
    --color-enamel-white: #fcfcfa;
    --color-enamel-red: #b31a26;
    --color-brass: #d3a03c;
    --color-shade-down: rgb(4 9 14 / 0.5);

    /* A game with its own board sets these on its wrapper. */
    --color-on-board: var(--on-felt);
    --color-board-line: var(--on-felt-soft);

    --text-display: clamp(2.75rem, 6.2vw, 5.5rem);
    --text-display--line-height: 0.96;
    --text-display--letter-spacing: -0.035em;
    --text-display--font-weight: 700;
    /* title, heading, body, label, small, count and score follow the same pattern with the values of section 5. */

    --radius-sheet: 3px;
    --radius-field: 4px;
    --radius-piece: 4px;
    --radius-box: 5px;
    --radius-enamel: 10px;
    --radius-felt: 28px;
    --radius-card: 7% / 5%;
    --radius-die: 18%;

    --shadow-rest:
        0 1px 1px rgb(var(--shade) / calc(var(--shade-strength) * 1.4)),
        1px 2px 3px rgb(var(--shade) / var(--shade-strength));
    --shadow-raised:
        0 1px 1px rgb(var(--shade) / var(--shade-strength)),
        4px 8px 10px rgb(var(--shade) / var(--shade-strength));
    --shadow-held: 9px 18px 24px rgb(var(--shade) / var(--shade-strength));
    --shadow-above:
        0 2px 3px rgb(var(--shade) / var(--shade-strength)),
        14px 28px 48px rgb(var(--shade) / var(--shade-strength));

    --ease-settle: cubic-bezier(0.2, 0.9, 0.25, 1.15);
}

:root {
    --shade: 62 38 16;
    --shade-strength: 0.2;

    /* The lamp, section 3. A game with its own board sets the two felt values on its wrapper. */
    --lamp-light: 255 196 120;
    --lamp-wood: rgb(255 255 255 / 0.15);
    --lamp-wood-shade: rgb(30 20 10 / 0.28);
    --lamp-felt: rgb(255 255 255 / 0.06);
    --lamp-felt-shade: rgb(4 9 14 / 0.45);

    --time-press: 90ms;
    --time-lift: 160ms;
    --time-move: 320ms;
    --time-settle: 420ms;
    --time-light: 700ms;
    --time-moment: 1200ms;
}

.dark {
    --shade: 0 0 0;
    --shade-strength: 0.42;

    --lamp-wood: rgb(var(--lamp-light) / 0.25);
    --lamp-wood-shade: rgb(4 9 14 / 0.55);
    --lamp-felt: rgb(var(--lamp-light) / 0.2);
    --lamp-felt-shade: rgb(4 9 14 / 0.55);
}
```

`cn()` in `resources/js/lib/utils.ts` must know the new names. Without this, `tailwind-merge` takes `text-display` for a colour and drops it beside `text-ink` (tried with the installed version; the setup below fixes it):

```ts
const twMerge = extendTailwindMerge({
    extend: {
        theme: {
            text: [
                'display',
                'title',
                'heading',
                'body',
                'label',
                'small',
                'count',
                'score',
            ],
            radius: [
                'sheet',
                'field',
                'piece',
                'box',
                'enamel',
                'felt',
                'card',
                'die',
            ],
            shadow: ['rest', 'raised', 'held', 'above'],
        },
    },
});
```

The seat colours keep their names, `--color-player-0` to `--color-player-4`. A game that sets its own felt overrides `--color-felt` on its wrapper, not `--felt`.

The existing `components/ui` components keep working because their variables point at the new tokens:

| Existing variable                              | Takes                                                                                                                                                                                                                                                                            |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--background`, `--foreground`                 | `room`, `ink`                                                                                                                                                                                                                                                                    |
| `--card`, `--popover`, and their `-foreground` | `sheet`, `ink`                                                                                                                                                                                                                                                                   |
| `--primary` and its `-foreground`              | `enamel`, white                                                                                                                                                                                                                                                                  |
| `--secondary`, `--muted`, `--accent`           | `sheet-soft`                                                                                                                                                                                                                                                                     |
| Their `-foreground`, except muted              | `ink`                                                                                                                                                                                                                                                                            |
| `--muted-foreground`                           | `ink-soft`                                                                                                                                                                                                                                                                       |
| `--destructive`                                | `enamel-red`, for fills with white text only                                                                                                                                                                                                                                     |
| `--destructive-foreground`                     | `danger-text`, for text. Code that uses `text-destructive` or `border-destructive` (also as `aria-invalid:border-destructive` in six `components/ui` files) changes to the `-foreground` name. The 80% opacity on the error text in `alert.tsx` went: on `room` it would be 3.90 |
| `--border`, `--input`                          | `line`                                                                                                                                                                                                                                                                           |
| `--ring`                                       | `key` in the day, white in the evening. The full two-colour ring is one shared utility that replaces the `ring` classes in `components/ui`                                                                                                                                       |
| `--radius`                                     | 6 px, so that `rounded-md`, which fields use, becomes 4 px. Components that stand for an enamel or sheet object use their own radius                                                                                                                                             |
| `--chart-1` to `--chart-5`                     | Unchanged. Not used by this language                                                                                                                                                                                                                                             |

- `resources/views/app.blade.php` paints the page background before the CSS loads. Its two colours must be `room`.
- **Pages that are always evening.** Today three places decide the appearance: the class from the server, the script in `app.blade.php`, and `initializeTheme()`, which runs on every load and again when the system changes. All three, and visits inside the app, must ask one shared answer: the page's own appearance if it has one, otherwise the player's choice. It also sets `color-scheme`. The choice is stored twice, in a cookie and in the browser, and the cookie can expire alone. The browser's copy wins, and the script in `app.blade.php` reads it before the first paint. The page's own appearance is never saved as the player's choice. The landing page and Destination Göteborg's front page force evening; log in, register and password pages use evening unless the player chose Light. A nested `.dark` wrapper does not work, because the theme colours are resolved at the root. Test: a stored Light on the landing page, a system change while there, back and forward, and landing to log in to settings.
- **The `.game` scope** in `app.css` holds today's look, and must look the same after T15. It takes three things from the page today, so T15 sets them on `.game` itself: `font-family: 'Instrument Sans'` (the property; setting only `--font-sans` changes nothing, because children inherit the ready family from `body`), `--radius-lg/md/sm` at 10, 8 and 6 px, and today's focus ring. Menus and dialogs that open outside `.game` get the new look early, which is fine. Check with pictures before and after of the game, room, profile, shared flight and landing page.
- Much more than the game screen uses `.game`: room and join pages, creating a game, Destination Göteborg's map and flight picture on the profile, shared flights and some dialogs. Each task that redesigns a page takes `.game` off it. The scope and Instrument Sans go when a search finds no use left. The match page stopped using it in T33, and other pages still do. Both fonts load in the meantime, a temporary exception to the limit in section 14. Instrument Sans gets `preload: false`, so that it does not compete with the landing page's picture.
- Today only `.game` switches motion off for `prefers-reduced-motion`, by removing every animation and transition. T15 makes a rule for the whole platform that removes movement but keeps the short fade and the busy sign of section 8. `.game` keeps its own rule while it exists.
- `PaperPanel` is the sheet and `PlayingCard` the object a player picks up. Never use one for the other.
- Pages not yet redesigned have the new colours and font on the old layouts. That is expected and must stay usable.

## 14. Speed

- The first paint uses flat colours and text only. Textures, stills and 3D arrive after it and never move the layout. On the landing page the still is in the HTML and loads before the scripts, which wait for it at most two seconds. The pieces that move on it load after that, when the browser is idle: at most 400 KB, or 550 KB for the widest picture.
- Textures on one page: at most 100 KB. The font: at most 4 files, Latin subset, `font-display: swap`.
- T15 adds a contrast test that reads the colours from `app.css` and from each game's CSS file, and checks every pair in section 4. It checks four situations one by one, each built in the order of section 3: no lamp, the lit centre, the shaded edge, and the lamp down. It never mixes light and shade from different places into one colour, because that hides failures. It fails when a token is missing. It is a **Pest** test: `composer ci:check` also runs the JavaScript tests, but the contrast test stays in Pest, where it runs with the rest of the PHP suite.
- A game screen is accepted when it passes the squint test with the most players the game allows, a full hand and something picked, at 360 x 640, 390 x 844, a phone on its side and 1440 x 900, in day and evening, and when a whole turn has been played with the keyboard.
- At most one `backdrop-filter` on a screen, and none in a game.
- A game stays at 60 frames a second on a mid-range phone while a card is drawn and while the lamp comes down.
- Also tried before a game screen is accepted: text at 200%, forced colours, the longest Swedish labels at 360 x 640, a move that is refused, not confirmed or out of date while the lamp is down, and drawing trips on a phone.

## 15. Never

- A page made of equal rounded boxes with the same grey shadow.
- Green casino felt, dark wood with gold, or any look borrowed from gambling.
- Text on wood, except `display` and `title`.
- Brass because something looked empty.
- Glow, blur or gradients that do not come from the lamp or a material's own shine. A glow that is printed on a board, round a city or a frame, is part of the print and allowed.
- Colour as the only signal, except where section 17 names it.

## 16. Where each task takes its answers

| Task                                                          | Sections                                                                      |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| T15 Primitives                                                | 2 to 9, 12, 13, 14. All of section 13 is T15's work                           |
| T16 Shell                                                     | 3, 4, 5, 7, 9, 11                                                             |
| T17, T18 Landing                                              | 2 to 11, 14                                                                   |
| T20 Lobby, T21 front page, T22 statistics                     | 7, 9, 11, 12                                                                  |
| T23, T24 Auth and settings, T13 Admin                         | 4, 5, 7, 9, 11                                                                |
| T26 Avatars                                                   | 3, 4, 10                                                                      |
| T31 Card art                                                  | 2, 6, 10, 12                                                                  |
| T27 to T30, T32, T33 Destination Göteborg                     | 1 to 12                                                                       |
| Room and join pages, waiting room, shared flight, share image | 3, 5, 7, 8, 9, 11                                                             |
| T34 Effects                                                   | 3, 8, 9                                                                       |
| T47, T55 to T57, T61 to T69, T79, T80 Four Fevers             | 1 to 12. Places, sizes and words: `app/Games/FourFevers/docs/table-design.md` |
| T81 to T85 The board of Destination Göteborg                  | 1 to 12                                                                       |

Parts of a game screen that are not in T15's list: T27 places the slip, the status line, the edge marker with "Show move" and the list of routes for the keyboard; T28 and T29 give the board the order of drawing in section 3 and the casing; T33 builds the rest. T15 touches every page through section 13, so it is easier to review as two pull requests: first tokens and move, then primitives.

## 17. Decisions

| Decision                                                                                                                          | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The lamp is the signature                                                                                                         | It is useful (shows whose turn it is), digital, and works for every game                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Materials carry meaning                                                                                                           | A rule can be checked in review. "Make it tactile" cannot                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| The landing page shows Destination Göteborg's own objects                                                                         | A table with ordinary cards and dice could belong to any game site                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Petrol felt                                                                                                                       | Green reads as casino, red collides with errors, and navy belongs to Destination Göteborg                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Familjen Grotesk                                                                                                                  | Swedish, distinct at large sizes, equal-width digits, one family                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Enamel blue stays `#0059cc`                                                                                                       | It is the blue players already know, and it passes with white text                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Seat colours unchanged, outline and pattern added                                                                                 | They were chosen not to collide with the line colours, but they are equally light. The outline, shape and pattern carry the meaning in greyscale                                                                                                                                                                                                                                                                                                                                                                                                 |
| Pieces placed on a board have no pattern, and those of other players are dimmed to 60%                                            | Decided by the owner 2026-12-26. A player looks for a free route every turn, and patterns made taken routes the loudest thing on the board. Loudness follows use: free routes first, your own second, those of others last. The marker names the owner in greyscale                                                                                                                                                                                                                                                                              |
| The lamp comes down when you pick                                                                                                 | Tried on a full five-player board. Light on the ground alone lost to the pale cards and pieces in the squint test                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Exception: shaded routes may fall under 3:1 while the lamp is down                                                                | See section 3. The choice, names, seats, time and card numbers keep their full contrast, and the player ends it with one tap                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Exception: free routes on the board of Destination Göteborg show their type by colour only                                        | Decided by the owner 2026-12-26. Players read a number on a route as how many cards it costs. The routes list, the hover text and the slip of a pressed route name the type. A colour-blind player needs those to tell some types apart                                                                                                                                                                                                                                                                                                          |
| A shared flight shows only its owner                                                                                              | The link is open to anyone, and the other players have not agreed to be shown                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The board never moves to another player's move                                                                                    | A player who is planning must not lose their place. An edge marker and "Show move" do the job                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The lobby's lamp shows a game with a match you have not finished                                                                  | Not a game where it is your turn: only a game's own rules know whose turn it is, and the lobby asks no game                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| The lamp shows your own decision first                                                                                            | Everyone chooses trips at the same time in Destination Göteborg. A lamp on "the active seat" would point at nobody                                                                                                                                                                                                                                                                                                                                                                                                                               |
| The lamp shades more than it lights                                                                                               | Measured: at 0.45 white light in the day, white text on felt falls to 2.67                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Exception: closer objects on Destination Göteborg's game table                                                                    | 16 px between objects on wide screens and 8 px on phones, instead of 40 and 24. Calculated: with 40 the board at 1359 x 814 falls to 0.73, under the size where names are shown                                                                                                                                                                                                                                                                                                                                                                  |
| Exception: smaller owner markers on Destination Göteborg's board                                                                  | 20 board units, 15 px at the smallest detail view, instead of 24 px. Measured: 24 px covers stations, names and other markers. The marker is no target of its own. Markers on its score track and on phone seats are 20 px for the same reason: a space is 21 px high                                                                                                                                                                                                                                                                            |
| Exception: other sizes on Destination Göteborg's game table                                                                       | Piles are 93 px wide on a tablet, 80 px under the seats in the right column, and 64 px in low windows. Seat markers are 24 px on a tablet and with the cards on the board, and 16 px in the narrowest seats, which have piles under them. Small gaps inside a row of seats or piles are 4 to 12 px. Pieces on the board are 12 units wide for you and 9 for others, so 9 and 6.75 px at the smallest detail view, and less in the overview. The marker names the owner, not the piece                                                            |
| Exception: every window lower than 560 px and at least 560 px wide uses the layout of a phone on its side in Destination Göteborg | The wide layout needs 530 px of height for piles and hand alone, so the board would be too small                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A board follows the printed board of its game                                                                                     | Decided by the owner 2026-12-30. People who know the printed game find their way at once. Our own drawing, never a copy (rules 7 and 9 in `.ai/rules/design-quality.md`)                                                                                                                                                                                                                                                                                                                                                                         |
| Everything that lies on a board is 3D                                                                                             | Decided by the owner 2026-12-30, after the 3D objects of Four Fevers. It replaces the rule that pieces are flat shapes. Destination Göteborg follows in T84                                                                                                                                                                                                                                                                                                                                                                                      |
| Shared cards lie on the board from 64 px wide                                                                                     | Decided by the owner 2026-12-30. The board gets the room beside it. Smaller cards could not be read or pressed                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| The fevers, pawns and stations on the map of Four Fevers are pictures rendered in 3D                                              | Approved by the owner 2026-12-27 for the fevers, and 2026-12-29 for pawns and stations too, with the plan in `docs/designs/t62-disease-pieces-in-3d.md`. They were an exception until 2026-12-30, and are now the rule. They stand on the board with a shadow, and their light never leaves them. Some have less contrast than 3:1, and the owner keeps the look (2026-12-30). Flat shapes stand in for them until the picture has loaded, when it fails, and for a player who asks for more contrast. Outside the map fevers and pawns are flat |
| Exception: the board of Four Fevers gets 43% of the height at 360 x 640                                                           | Approved by the owner 2026-12-27. Sound and chat need a row of their own outside the board. The whole map still fits. With 9 or 10 cards in hand it gets 37%, until the cards are discarded                                                                                                                                                                                                                                                                                                                                                      |
| Exception: closer objects on the table of Four Fevers                                                                             | Approved by the owner 2026-12-27. 16 px on wide screens and 8 px on phones, as on Destination Göteborg's table. 10 to 12 px on tablets and in the narrow right column, and 3 to 4 px at a phone's seats and edges                                                                                                                                                                                                                                                                                                                                |
| Exception: smaller marks on the board of Four Fevers                                                                              | Approved by the owner 2026-12-27. Pieces, pawns and stations may be smaller than 24 px in the view of the whole map. A press on one means its city                                                                                                                                                                                                                                                                                                                                                                                               |
| Exception: low, wide windows of Four Fevers                                                                                       | Approved by the owner 2026-12-27. Windows from 1024 px wide and lower than 560 px take the layout of a phone on its side, which section 7 gives only up to 1023 px                                                                                                                                                                                                                                                                                                                                                                               |
| Exception: shaded fevers in Four Fevers                                                                                           | Approved by the owner 2026-12-27. While the lamp is down, the colour of a fever outside the choice and the print on its card's band may fall to 2.62 against what is behind them. They come back when the choice is let go                                                                                                                                                                                                                                                                                                                       |
| Exception: text of 12 px on the table of Four Fevers                                                                              | Approved by the owner 2026-12-29, after 14 px was tried. City names on the map, the title "Outbreaks" over its track, on phones the role and card counts on a seat, the city names on cards and the numbers under 384 px wide, and on a phone on its side the second status line. All other text is 14 px or more                                                                                                                                                                                                                                |
| Exception: a chain of outbreaks in Four Fevers takes longer than 1200 ms                                                          | Approved by the owner 2027-01-01, after trying it. 900 ms for each outbreak and at most 4500 ms in all, so that a player can explain the chain after seeing it once. Any press ends it, and with reduced motion the end is there at once                                                                                                                                                                                                                                                                                                         |
| Exception: the result of a win in Four Fevers waits until the board has shown it                                                  | Approved by the owner 2027-01-01. 1200 ms, and longer after a chain in the same answer. The result covers the middle of the board, so otherwise nobody sees the last cure. Any press brings it at once, a screen reader is told at once, and with reduced motion it does not wait                                                                                                                                                                                                                                                                |
| Destination Göteborg keeps its present words for a move without an answer, and for a table that is out of date                    | The table in section 9 gives the meaning, not the exact words                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Sheets go dark in the evening, cards do not                                                                                       | Comfort for reading, consistency for objects                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| The sound switch shows only in games that have sounds                                                                             | Decided by the owner 2026-12-27. In a game without sounds it would do nothing, and people would think that sound is broken                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Three levels of volume in the game's menu, not a slider                                                                           | Decided by the owner 2026-12-27. The levels are easy to hit with a thumb and work with the arrow keys of the menu, and the table keeps its room                                                                                                                                                                                                                                                                                                                                                                                                  |

Directions we turned down:

| Direction                                                | Why not                                                                                                                                |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Extend Destination's navy and blue to the whole platform | Cheapest, but the platform would look like one game, and the next game would look like a guest                                         |
| Every game owns its whole look                           | No platform identity, and every game pays the full cost                                                                                |
| A real 3D table with a free camera                       | Slow controls and hidden state are what players complain about on 3D tables. We take the light and the materials, and leave the camera |
