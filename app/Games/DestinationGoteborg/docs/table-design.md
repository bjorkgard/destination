# Table design for Destination Göteborg

Status: written 2026-12-25 for T27 ([#28](https://github.com/bjorkgard/destination/issues/28)). T28 to T34 build from it.

## 1. What this spec decides

Where each part of this game lies, how big it is and what it says. How things look and move is in the [design language](../../../../docs/design/design-language.md), sections 1 to 12, and is not repeated here. If the two disagree, the design language wins. Its section 17 lists the exceptions for this game.

- "Units" are board units: the map is 1200 x 800. "Scale" is pixels per unit. From 0.75 the board shows the **detail view**, under it the **overview**.
- Sizes were laid out with real map data, five seats and nine card types at 1440 x 900, 1440 x 789, 1366 x 768, 1280 x 800, 1280 x 720, 768 x 1024, 360 x 640 and 640 x 360, by day.
- _Calculated_ means not laid out. A task that finds a number wrong changes it here too.
- T33 laid out all places again with flat shapes, also at 1024 x 768, 1024 x 600, 960 x 600 and 375 x 812 and on both sides of every limit. `TableGrid` has them.
- T82 gave the board its pale print. Sections 3, 6, 7 and 8 describe that board.
- T83 put the cards on the board in large windows and moved the seats beside it, measured in Chrome with five seats. Sections 3, 6 and 8 to 11 describe that table.

## 2. Where every part of the old screen went

Files in `resources/js/games/destination-goteborg/components/game/`, and the page. A name in brackets is a file that T32 or T33 deleted; the files that took over stand after it.

| File                                            | On the table                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (`game-header`) `status-line`, `table-menu`     | Status line with time and menu button. Your cars and points move to your seat. Its hidden status text for games against bots stays                                  |
| (`players`) `seats`                             | Seats. Bot level and trips open from the seat                                                                                                                       |
| (`players`) `status-line`, `seats`              | Status line, and a check mark on each seat that is ready                                                                                                            |
| (`players`) `log-sheet`                         | Sheet "Since your last move", from the menu. Its line "This game stays at its current address." moves to the menu, under "New game", in games against bots          |
| (`players`) `new-game-link`                     | Menu and result sheet                                                                                                                                               |
| `board`                                         | Board, with a printed frame in windows from 1435 px, and with the cards on it from 1359 x 814 px                                                                    |
| (`draw-panel`) `piles`, `slip`                  | Piles: two decks, five open cards, on the board or beside it. The question before drawing trips, and "Pass", become slips                                           |
| `hand`                                          | Fan at the bottom edge                                                                                                                                              |
| `card-art`                                      | Pictures on hand and open cards, nine drawings since T31. They stay, and T32 uses `CardArt` as the face of a card                                                   |
| (`trips-panel`) `ticket`, `trips-sheet`         | Your tickets, a stack at the left end of the hand. Pressed: a sheet with today's heading "Your trips (:completed of :count completed)", here called the trips sheet |
| `trip-chooser`                                  | Offered tickets on the table with a slip, for the first choice and later ones                                                                                       |
| (`routes-panel`) `routes-sheet`, `slip`         | The list: sheet "Routes". One route: the slip                                                                                                                       |
| (`recap`) `status-line`, `message`              | What others did and the last round: status line. Errors, lost connection, a seat a bot holds, notices: the message (section 9)                                      |
| (`results-panel`) `result-sheet`, `your-flight` | Result sheet. `MakePublic` stays in it, after the scores                                                                                                            |
| `coach`                                         | The guide's card (section 10)                                                                                                                                       |
| `guide-links`                                   | `HowToPlayLink` in the menu. `GuideOffer` stays on the start pages                                                                                                  |
| `leave-game`                                    | Menu. The question is a `SheetDialog`                                                                                                                               |
| `announcements`                                 | Unchanged, not visible                                                                                                                                              |
| (`panel-tabs`)                                  | Gone                                                                                                                                                                |
| `pages/games/show`                              | One `TableSurface`. "Skip to your moves" goes to the offered tickets, the slip, or else the piles                                                                   |

## 3. Wide: from 1024 px wide and 560 px high

Four layouts. The names are those of `TableLayout` in `lib/table-layout.ts`, and `app.css` has the same limits.

| Layout     | Window                                        | Seats                        | Cards                    | Board                                     |
| ---------- | --------------------------------------------- | ---------------------------- | ------------------------ | ----------------------------------------- |
| `board`    | From 1359 x 814 px                            | Right column, two in a row   | On the board             | Frame and strip, 1331 x 856 units         |
| `column`   | From 1024 x 720 px, where `board` has no room | Right column, three in a row | Right column, 80 px wide | Frame from 1435 px wide, 1256 x 856 units |
| `wide`     | From 1024 px wide, 662 to 719 px high         | A row over the board         | Right column, 96 px wide | As in `column`                            |
| `wide-low` | From 1024 px wide, 560 to 661 px high         | A row over the board         | Right column, 64 px wide | As in `column`                            |

**With larger text** in the browser the first two need larger windows, or the parts beside the board would not fit. `board` needs 999 px and 22.5rem in width, and 642 px and 10.75rem in height. `column` needs 1024 px in width, and in height both 548 px and 10.75rem, and 240 px and 30rem. The last is for the seats, which then take three rows, and for the notes on the taxis, which make those cards higher. With text of 125% that is 1449 x 857 and 1024 x 840 px, and with 150% 1539 x 900 and 1024 x 960 px. Lower windows have `wide` or `wide-low`. A new text size counts at once, also while the page is open. At 999 x 642 px the board with its strip has scale 0.75, where names show.

**`board`: the cards lie on the board**

```
1440 x 900
+---------------------------------------------------------------+
| +0-1-2-3-4-5- ... -24-25-26-27-28-29+  [status      0:42   =] |
| | [-][+][whole]                     |  [you     ] [seat     ] |
| | (sign)                            |  [seat    ] [seat     ] |
| | (points)               [deck c] n |  [seat    ]             |
| |        board           [deck t] n |  [Routes              ] |
| |                       [ ][ ][ ]   |                         |
| |                         [ ][ ]    |  [slip                ] |
| +79-78-77-76- ... -54-53-52-51-50---+  [               Claim] |
| [tickets]       / your hand, fanned \                         |
+---------------------------------------------------------------+
```

| Part         | Place and size at 1440 x 900                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Margin, gaps | 24 px at the edges, 16 px between objects (design language, section 17)                                                                    |
| Right column | 18.5rem, so 296 px                                                                                                                         |
| Status line  | Top of the right column, 296 x 64 px                                                                                                       |
| Seats        | Under the status line, 144 x 64 px, 8 px between. Five take three rows, 208 px                                                             |
| "Routes"     | Under the seats, as wide as the column. Under the small piles when they are there                                                          |
| Board        | 1080 x 728 px, from the top margin down to the hand. It shows whole at 0.811                                                               |
| Cards        | On the board: a deck's top card 97 x 69 px, on its side, and an open card 69 x 97 px                                                       |
| Slip         | In the right column, 296 px wide, bottom level with the board's. At most 424 px high, and 368 px in the guide, then it scrolls             |
| Hand         | Cards 120 x 168 px, at most 110 px from one to the next, turned at most 9 degrees. 132 px of the middle card shows, 98 px of the end cards |
| Tickets      | Left of the hand, 228 x 90 px, 34 px of each visible                                                                                       |

- **Zoomed in** the cards on the board follow it and may slide out of sight. They are then only a picture: they take no press, and no keyboard or screen reader finds them. Small piles of 44 px come under the seats in their place, five open cards over two decks with 6 px between, and "Routes" goes under them. So a card is drawn with one press at every zoom. There is only one set in use at any time, and what had the focus keeps it: it goes to the same card in the other set.
- **Whole** means that all of the board shows, at any scale. At 1920 x 1080 it fits at 1.061, so the step 1 is no zoom in.
- **While trips are offered** the cards on the board are a picture at every zoom, and there are no small piles: no card can be drawn. The trips lie in the column and "Routes" is on the board.
- **The guide's card** lies in the column, under the seats. "Routes" is then on the board.
- **The slip may lie over the small piles and "Routes".** With five seats and several ways to pay it hides nothing at 1440 x 900, and "Routes" at 1359 x 814. In the guide it hides the small piles too.

**`column`: the cards lie under the seats**

```
1280 x 720
+-----------------------------------------------------+
| +---------------------------------+ [status 0:42  =]|
| | [-][+][whole]                   | [you][seat][seat]|
| |                                 | [seat][seat]    |
| |        board, no frame          | [c ][t ][  ]    |
| |                                 | [  ][  ][  ]    |
| |                                 | [  ][ Routes ]  |
| +---------------------------------+ [slip lies here]|
| [tickets]     / your hand, fanned \                 |
+-----------------------------------------------------+
```

- The right column is 296 px at every width and text size. The board gets the rest, 920 x 548 px at 1280 x 720. It lies at the left of its place, and 15 px stay free on its right for a scrollbar while it scrolls, also in browsers that lay the scrollbar over the page.
- Seats: 96 x 52 px, 4 px between. Five take two rows, 108 px. A long name is cut with dots.
- Piles: three cards of 80 px in a row, 4 px between and 3 px between the rows, 342 px high. "Routes" fills the two last places of row three, 48 px high.
- Status line: the second line may wrap to two rows, 61 of 64 px.
- Slip: 296 px wide, 122 to 182 px high, up to 258 px when the payment field has a row of its own. It may cover open cards, never the hand or the board.
- The guide's card lies over the board, as wide as it, and takes from its height.

**`wide`: the seats lie over the board**

```
1440 x 700
+---------------------------------------------------------------+
| [you   ][seat  ][seat  ][seat  ][seat  ]   [status    0:42  =]|
| +0-1-2-3-4-5- ... -26-27-28-29+            [c ][t ][  ][  ]   |
| | [-][+][whole]               |            [  ][  ][  ][Routes]|
| |      board, in a frame      |                               |
| +-----------------------------+            [slip       Claim] |
| [tickets]       / your hand, fanned \                         |
+---------------------------------------------------------------+
```

- From 1435 px wide the right column is 414 px: four cards of 96 px in a row, 10 px between, then three and "Routes", 96 x 48 px. The board is 962 x 448 px at 1440 x 700. Five seats share its width, about 180 px each and 64 px high. Fewer keep that width and start from the left.
- Under 1435 px wide the column is 296 px and the board has no frame. The piles are three cards of 96 px in a row, 4 px between and 3 px between the rows. At 662 px high there is 410 px for them, and with 4 px they would need 411. "Routes" fills the two last places of row three.
- The slip is as wide as the column and may cover piles.

**`wide-low`**: the piles do not fit over the hand at full size. They are compact cards of 64 x 90 px in three columns, 4 px between, and "Routes" is a button on the board. 530 px of height are needed. The board is 348 px high at 1024 x 600 and 308 px at 1024 x 560.

| Window                                   | First view                                                                                                        |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `board`                                  | Detail, whole. 1359 x 814: 0.750. 1440 x 900: 0.811. 1920 x 1080: 1.061                                           |
| The others, from 1435 px                 | Detail at full width, scrolls up and down. 1440 x 789: 0.848, 85% of the height shows. 1440 x 700: 0.754, 69%     |
| The others, 1275 to 1434 px              | Detail at full width, scrolls up and down. 1280 x 720: 0.754, 91%. 1366 x 768: 0.826, 90%. 1280 x 700: 0.754, 74% |
| The same, where whole is nearly as large | Detail, whole. 1280 x 800: 0.767. 1358 x 814: 0.803                                                               |
| The others, 1024 to 1274 px              | Overview of the whole board, no names. 1024 x 768: 0.55                                                           |

In the last case a press on the map opens the detail view there, and so does picking a route in the list. Before T33 the board filled the width at every size, with names from about 1259 px. So only windows from 1259 to 1274 px lost names in the first view.

**The frame** is 28 units wide on each side: tram rail on sleepers, with a copper plate in each corner. It is drawn by the page and not part of the picture. Round the board lies the wooden table, also where the board is smaller than its window.

**The strip** is 75 units of land on the right of the map, inside the frame, only in `board`. It gives the cards their room, so that they cover no route, station or name. Stations and routes stand where they do on the other boards. The picture of the map has the strip in every window, and the page cuts it off where the board has none.

**Score track.** 100 spaces, 0 to 99, on the frame. It moves with the board. The seats always show the score too.

- A space is 40 x 28 units, and with the strip 42.5 x 28 along the top and the bottom. Clockwise from the top left: 0 to 29 along the top, 30 to 49 down, 50 to 79 along the bottom, 80 to 99 up. Corners are empty.
- Every space has a blue disc, 24 units wide, with its number in white: 16 units, weight 600, so 12 px at 0.75. Hidden from screen readers.
- A 20 px seat marker stands on the score modulo 100, so it goes round again after 99. A final score under 0 stands on 0. Markers that share a space, or nearly do, stand 14 px apart along the track, and never round a corner.
- In the overview the frame has its rail but no discs, numbers or markers. The spaces are too small for them.
- `ScoreTrack` stops at its last space and prints on felt or a sheet. `ScoreEdge` draws this one with the board.

**What is printed on the map** is drawn by the page, and the picture leaves its places free. The sign and the points table are there at every window size and are hidden from screen readers. The three places for the cards are there only in `board`.

| Print                               | Place, in units           | Shows                                                                                                                                 |
| ----------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Sign with the name of the game      | 202 x 96, from 14, 78     | From scale 0.5. Not where the board buttons would lie over it with the board scrolled to its top, such as the whole map at 1024 x 662 |
| Points for each length, 1 to 6 cars | 146 x 152, from 6, 248    | In the detail view. The numbers come from the match's rules, in letters of 16 units                                                   |
| Cards deck                          | 188 x 122, from 1084, 283 | A card on its side, 119 x 85 units. Beside it "Cards" and how many are left                                                           |
| Trips deck                          | 188 x 122, from 1084, 411 | The same with "Trips"                                                                                                                 |
| Open cards                          | 309 x 263, from 966, 537  | Five frames of 98 x 127 units, 4 between, three over two. A card is 85 units wide and never under 64 px                               |

- The names by the decks are 14 units, never under 12 px, and the numbers half as large again. They are printed in ink on the colour of the sign. The number is not on the card then. When only used cards are left, the card has the shuffle sign and the number counts them.
- What is printed on an open card here is in px, as at the usual text size, so that the card stays in its frame when the text of the browser is larger. The zoom of the browser makes it larger.
- An open card that is gone leaves its frame. An empty deck leaves its place with "No cards left" or "No trips left".
- Only the cards take a press. The print round them lets taps and drags through to the map.

**The decks** show how full they are with the edges of the cards under the top one, 2 px each, down to the right: five on a full deck, one on a nearly empty one. The cards have five from 45 cards and one up to 11. The trips have five from 23 and one up to 5, because a full deck of trips counts as 28. So it is in `board`, `column` and `wide`. In the last two the top card is 10 px narrower than its place, 70 and 86 px, so that the edges stay inside it. The other layouts, and the small piles when zoomed in, always have one edge. The back is blue with tracks for cards and sepia with lines and stops for trips, in every layout.

## 4. 640 to 1023 px, and low windows

**640 to 1023 px, at least 560 px high** (768 x 1024)

```
+------------------------------------+
| [status line            0:42    =] |  44
| [you  ][seat ][seat ][seat ][seat ]|  64
| +--------------------------------+ |
| | [whole][routes]                | |  720 x 566
| |            board               | |  no frame
| |      [slip        Claim]       | |
| +--------------------------------+ |
| [c ][t ][  ][  ][  ][  ][  ]       |  130
| [tickets] / your hand, fanned \    |  132
+------------------------------------+
```

- Margin 24 px, gaps 16 px, 10 px between seats, 12 px between piles. Cards in the piles are 5:7, at most 130 px high. Tickets 112 x 90 px.
- Hand: cards 120 x 168 px as on wide screens, closer together so that all fit.
- The board opens in the overview at 0.60.
- Slip: 440 px wide, centred, 12 px above the board's bottom edge. The board moves up so that the route is free.
- **Lower than 834 px** the board would get under 45% of the height. The parts then take the phone's heights and gaps, in the same order. At 960 x 600 the board gets 328 px (55%) instead of 142.

**A phone on its side, and every window from 560 px wide that is lower than 560 px** (640 x 360)

```
+----------------------------------------+
|[Your turn 0:42][s][s][s][s][s]      [=]|
|+---------------------+ [ ][ ][ ][ ][ ] |  open cards
|| [whole][routes]     | [c][t]          |  decks
||       board         |   (slip here)   |
||                     | [T][ ][ ][ ][ ] |  tickets, hand
|+---------------------+ [ ][ ][ ][ ][ ] |  hand
+----------------------------------------+
```

- Margin 8 px. Top row 44 px: status line, five seats of 65 px with 6 px between, menu button.
- The status line has title and time only. Its second line comes first in the sheet "Since your last move".
- Board 372 x 292 px, no frame. Right column 244 px: places of 44 px, 6 px between. In a larger window the board and the status line take the extra room.
- The slip lies over the piles from the column's top, at most 181 px high, never over the hand.
- The hand is two rows of five places, not fanned. The first place is the tickets.

## 5. Phone: up to 639 px, unless the low layout in section 4 applies

```
+--------------------------+ 360 x 640
| [Your turn     0:42   =] | status  44
| [you][s ][s ][s ][s ]    | seats   44
|+------------------------+|
|| [whole][routes]        ||
||        board           || 368 (57.5%)
|| [slip           Claim] ||
|+------------------------+|
| [c][t][ ][ ][ ][ ][ ]    | piles   44
| [T] / your hand, fanned >| hand   100
+--------------------------+ five gaps of 8
```

- Status line 344 px wide. Seats 64 px wide, 6 px between. The board runs edge to edge, without a frame.
- Piles: seven of 44 px, 6 px between, 8 px at the edges.
- Hand: 90 px shows, and 10 px above is room for the lift. Cards 64 px wide, 48 px from one to the next, turned at most 4 degrees. It scrolls sideways. The tickets, 44 x 90 px, stay still at the left.
- The board opens in the overview at 0.30. There 41 of the 86 routes have steps shorter than 10 px, so routes are claimed in the detail view: a tap opens it at that point at scale 1.
- Slip: 344 px wide, 8 px above the board's bottom edge, 114 to 165 px high. The route is shown above it at 0.75 to 1. This works for all 86 routes, if the two board buttons go away while a route is picked.

**Hand, at every size.** One card for each type you hold, with its count, always in the order 1, 2, 3, 4, 5, 8, ferry, bike, taxi. Cards drawn since your last move have the "last move" mark. Hand cards are not pressed; the slip has the choice of payment.

**A paying card outside the phone's hand.** When you pick a route or change the payment, the hand scrolls until the first paying card is whole. Taxis lie last and may stay outside, so the slip names every card that pays.

## 6. What the board shows

| Information                                              | Overview                                               | Detail                                             | Picked                 |
| -------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------- | ---------------------- |
| Colour of the route                                      | Yes                                                    | Yes                                                | Yes                    |
| Line number or vehicle sign                              | No; the list has it                                    | No; the list has it                                | On the slip            |
| Length, as steps                                         | On every free route                                    | Yes                                                | Also as a number       |
| Owner                                                    | Colour, and marker where it fits                       | Colour, marker                                     | Name                   |
| Routes you can claim now: white line                     | One round the whole route, with a dark line outside it | Round each step                                    |                        |
| Closed for everyone: thin dashed line in ink             | Yes                                                    | Yes                                                | Why, on the slip       |
| Claimed by others since your last move: "last move" mark | Yes                                                    | Yes                                                |                        |
| End stations of your trips                               | Pins                                                   | Pins and names                                     | Names on the ticket    |
| Station names                                            | No                                                     | All 34                                             | Yes                    |
| Points for each length                                   | No                                                     | A table on the sea                                 | The same table         |
| Decks and open cards, in `board` (section 3)             | Never an overview                                      | In use while the whole board shows, else a picture | The same, in the shade |
| Points, parallel route and its rule, what to pay with    | No                                                     | No                                                 | On the slip            |

With a mouse, a small text on each route has its name, type, cars and points, and who claimed it or why it is closed.

**Trip letters.** A trip you hold has one letter, on its ticket and its pins. It is set when you keep the trip and stays as long as you hold it.

- The letter is the trip's place in `view.trips`: the first is A, the second B. The server only adds trips at the end, so a place never changes.
- While you choose, offered trips have letters of their own: the next ones after those you hold, so A, B, C at the first choice. The server sorts the trips you keep by their ID, so any letter can change at that moment, also when you keep all three. After that it stays. When the page shows the new letters, the ticket and its pins change together.
- A completed trip has no pins, unless you show it from the trips sheet.

## 7. Routes on the board

Units, unless it says px.

| Part                                                | Detail                                                                                       | Overview                                                                                                                            |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Step of a free route                                | 11 wide                                                                                      | 12 wide                                                                                                                             |
| Casing: one dark bed for the whole route, `#2a2320` | 2 px on each side                                                                            | The same                                                                                                                            |
| Between parallel routes                             | 20, so 10 to each side                                                                       | The same                                                                                                                            |
| Between steps; free space at a station              | 4; 19, so 5.5 show outside the ring                                                          | The same                                                                                                                            |
| Pieces                                              | Yours 12 wide, those of others 9 and at 60%: 9 and 6.75 px at 0.75. Plain                    | One unbroken bar for the whole route. Yours 12 wide, those of others 8 and at 60%                                                   |
| Owner's marker                                      | 20 (15 px at 0.75)                                                                           | 24 px, or 16 px where that touches something. Under scale 0.5 always 16 px. None where 16 px touches a station or an earlier marker |
| Number or sign                                      | None                                                                                         | None                                                                                                                                |
| Station name                                        | 16, weight 500, outline 5 (12 px at 0.75)                                                    | None                                                                                                                                |
| Area name                                           | 16, weight 600, outline 5                                                                    | None                                                                                                                                |
| Station                                             | 27 across: copper with a dark ring of 2.5. Picked: a sky blue ring round it with a dark edge | The same                                                                                                                            |
| Line between the ends of a trip                     | Sky blue dashes, 3 px, on a dark line of 6 px                                                | The same                                                                                                                            |
| Trip pin                                            | 24 px, centre 20 px from the station                                                         | The same, always above                                                                                                              |

- **The shortest step** is 15.2 (Komettorget – Angered): 11 px at 0.75.
- **How loud a line is follows how useful it is:** free routes first, your own second, those of others last. Placed pieces have no pattern, so the marker is the only thing besides the colour that names the owner. Only the pieces are dimmed, never the bed or the marker.
- **The map is a pale print,** the same by day and in the evening: sand-coloured land, pale blue sea, brown ink and a few faint sepia drawings. No layer lies over the picture. The coast, the borders and the drawings fade beside routes and names, so that the bed of every route has at least 3 against each pixel beside it. While the picture loads, when it fails and with more contrast or forced colours, a flat map in the same colours stands in for it. The frame, the sign and the points table stay then.
- **Nothing white or sky blue lies on the map by itself.** White has 1.48 against the land and 1.61 against the sea, so every such line lies on the bed of a route or has a dark line outside or under it. Names are in ink, `#33241a`, with a pale edge, `#f3e6c8`.
- **Every line is straight** between its stations, and parallel ones stand 10 to each side. No two drawn lines cross, and none comes closer than 40 to a station it does not serve. If a new line does, move a station in `resources/maps/goteborg.json`, not the line.
- **One bed for each route,** not one for each step: at small scales the bed of a step would cover the step before it. A claimed route has one piece per step on its bed in the detail view and one bar in the overview, where it could otherwise be taken for a free grey route. The bed, the "last move" mark and the shadows are as wide as the pieces. A route that is closed for everyone has no bed.
- **The white line of a route you can claim** is 1.5 px wide. In the detail view it goes round each step. In the overview it would fill the gaps between the steps, so there it goes once round the bed, outside the dark casing, with a dark line of 1.5 px outside it. It lies under all routes: two parallel ones share the space between them, and no line covers a step. The picked route's line is wider and further out, and the "last move" line is dashed and also lies under all routes. Both have the same dark line outside, which is whole also where the white one is dashed. All dark lines lie under all white ones, so that none covers the white line of a parallel route.
- **The closest stations** are 85 apart. No letter of a name comes closer than 8 to a line, not even one from its own station, and none meets another name, a station or a marker. Every name ends at least 3 nearer its own station than any other one, and Brunnsparken's at least 6, since three stations stand close to it. That is measured to the box of the text line. Stenpiren stands so tight that its drawn letters are about as near Lindholmen as their own station. Between the names of two stations there is at least an empty line (16) where one stands over the other, so that they do not read as one name on two lines.
- **What limits the layout,** besides that: the compass order of the real places, and that both ends of the longest routes fit a phone at 0.75. The longest spans are 453 across (Frölunda Torg – Mölndal) and 230 down (Korsvägen – Mölndal).
- **The smallest angle** between two lines at a station is 14.4 degrees, between Sahlgrenska and Mölndal at Axel Dahlströms torg, and 11 pairs are under 30. Before 1.15.0 it was 19.3 degrees and 13 pairs. A wider angle there takes from what shows of the steps: a layout with 18.0 was found, but in it as little as 40% of a step showed.
- **What gives way** if something new collides: first the name moves, then the owner's marker, along its route. The marker is never left out in the detail view.
- **The order of drawing:** the longest route first, so that the shorter one lies on top, since it loses more when a step is hidden. 44 pairs of routes overlap where they meet at a station, and 49 at 0.75. With every route free at least 53% of each step shows at scale 1, and at least 49% at 0.75. The least is the last step of Korsvägen – Mölndal `a`. At 0.75 three more are under 60%: the last step of Klippan – Järntorget (52%), the fifth of Varmfrontsgatan – Hjalmar Brantingsplatsen (56%) and the first of Korsvägen – Mölndal `b` (59%). Your pieces are the widest, so a step shows least when the routes that lie on it are yours. Then at least 50% of each step and piece shows at scale 1 and at least 45% at 0.75, whether it is free, yours or another player's.

**Free routes have no number and no sign** on the board, in any view: players read a number there as how many cards the route costs. The colour is enough, and the hover text, the routes list and the slip name the type.

**Owners' markers** stand at the middle of the route, or at a third on `a` and two thirds on `b`. In the detail view they then move along the route, as little as possible, until both ends of the step under them show, so that the steps can be counted. Where the steps are too short for that, they stand on the space between two steps. Two exceptions, as a share of the route before that move:

| Route                    | Share |
| ------------------------ | ----- |
| `lundbystrand-stenpiren` | 0.42  |
| `stenpiren-jarntorget`   | 0.58  |

**Pins in the detail view** stand above the station, except:

| Place                | Stations                                                             |
| -------------------- | -------------------------------------------------------------------- |
| Below                | Saltholmen, Vasaplatsen, Kortedala Torg, Mölndal                     |
| Right                | Chalmers                                                             |
| Left                 | Mariaplan, Varmfrontsgatan                                           |
| 15 px up and left    | Drottningtorget, Korsvägen, Angered                                  |
| 15 px up and right   | Klippan, Järntorget                                                  |
| 15 px down and left  | Axel Dahlströms torg, Sankt Sigfrids Plan                            |
| 15 px down and right | Asperö, Eriksberg, Hjalmar Brantingsplatsen, Stenpiren, Brunnsparken |

A pin that would lie on another pin takes the nearest free place, in both views. In the detail view it also keeps off the owners' markers, and with no such place it lies on a marker before it lies on a pin. In the overview it does not move for a marker: the stations are so close there that it would stand on another one.

**Taps** search within 22 px, stations first, as today. One route is picked. A station, or several routes, open "Routes" with only those. With nothing near, the tap lets go of the picked route. While trips are chosen, one route opens "Routes" with only its facts (section 9). In the overview a tap only opens the detail view there.

## 8. The lamp in this game

`lampTarget` in `resources/js/lib/lamp.ts` decides. Each object carries its name in `data-lamp`, once per table.

| Moment                                                   | `data-lamp`                                               | Given as                                                                    |
| -------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------- |
| You choose trips, first or later                         | `offer`                                                   | `deciding`. Ticking a ticket does not bring the lamp down: you need the map |
| Your turn                                                | `hand`                                                    | `deciding`                                                                  |
| You picked a route you can claim                         | `route`                                                   | `picked`                                                                    |
| You picked the trips deck                                | `trips-deck`                                              | `picked`                                                                    |
| You drew one card                                        | `piles`: all three places when the cards lie on the board | `deciding`                                                                  |
| You can only pass                                        | `slip`                                                    | `deciding`                                                                  |
| Another player's turn                                    | `seat-0` to `seat-4`                                      | `actingSeats`                                                               |
| Several others choose trips                              | `status`                                                  | `actingSeats`, more than one                                                |
| Ten seconds left, nothing picked                         | `clock`                                                   | `secondsLeft`                                                               |
| Connection lost, move not confirmed, a bot has your seat | `message`                                                 | `problem`                                                                   |
| Game over                                                | `result`                                                  | `isOver`                                                                    |

- While a move is sent, `isMovePending` is true and `deciding` and `picked` keep their values. The lamp then stays, also in the last ten seconds.
- `lastEvent` is always null here: someone acts until the game is over. What concerns everyone is given as `moment` instead.
- When the last round has just begun, `moment` is `board` for one `moment` time, and the lamp takes in the whole page. A problem, a picked route and the clock in the last ten seconds win over it. With reduced motion it is not given.
- A notice, such as "The game had moved on", is no problem and does not take the lamp. While you look at the board after the end there is no lamp.
- **The lamp adds no light and no shade to the board,** so that the print keeps its colours. It shows on the wooden table and the objects round it. A choice shades the board by itself, by 25% and not by 50% as elsewhere. Then the weakest route colour has 3.15 on its bed, the names at least 5.37 on the flat map, and the numbers on the score track 6.34 on their discs.
- With the lamp down these stay clear: the route with its two stations, the paying cards, the slip, seats, status line and all names. Board buttons, "Routes" and the score track with its markers are shaded too, and so are the cards on the board with their print, as much as the board.
- A route you cannot claim now gets the "selected" mark and a slip that says why. There is nothing to confirm, so the lamp stays where it was.

## 9. Slip, status line, "Show move" and "Routes"

**New** marks a new string. All others are in `lang/sv.json`.

### Slip

`card-stock`, `key` text, `rounded-sheet`, `shadow-above`. Padding 12 x 16 px, 8 px on phones.

```
Hjalmar Brantingsplatsen –             [x]    name, wraps, never cut
Brunnsparken
Line 3 · 3 cars · 4 points                    small
Two parallel routes. You may claim only one.  small, if parallel
3 × Line 3  v              [Claim the route]  blue TactileButton
```

- The name is `label` on phones, elsewhere the size of `body` at weight 600.
- One way to pay is plain text. Several are a select field, 48 px high, in the same place, in the order of `paymentsFor` with the first chosen. In the 296 px column the field and the button have a row each. A change moves the light to the other cards. At the other sizes they share a row, and the field gets 116 px on a phone on its side, where the payment takes two lines in it, 217 px at 360 x 640, 271 px in the 414 px column and 297 px on tablets.
- The cross is a white 44 px button. The cross, Escape and a tap on the empty table let go, but not while a move is sent.
- After a refused move the reason comes first on the slip, with a warning icon.

| Slip                     | English / Swedish                                                                                                                                               | Button                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Route                    | Facts as today                                                                                                                                                  | "Claim the route" / "Ta sträckan" **new**                                                                                     |
| Parallel, 2 to 3 players | "Two parallel routes. Only one can be claimed." / "Två sträckor bredvid varandra. Bara en kan tas." **new**                                                     |                                                                                                                               |
| Parallel, 4 to 5 players | "Two parallel routes. You may claim only one." / "Två sträckor bredvid varandra. Du får bara ta en." **new**                                                    |                                                                                                                               |
| Route you cannot claim   | What `unavailableReason` says                                                                                                                                   | None                                                                                                                          |
| Draw trips               | "You must keep at least one trip. Missed trips take points away." / "Du måste behålla minst en resa. Missade resor drar av poäng."                              | "Draw trips" / "Dra resor"                                                                                                    |
| Keep trips, no cross     | "Completed trips add points. Missed trips take the same points away." / "Klarade resor ger poäng. Missade resor drar av lika många poäng." Beside the button    | "Keep 2 trips" / "Behåll 2 resor". Too few: disabled, and "Choose at least 2" / "Välj minst 2" stands in bold before the text |
| Pass, no cross           | "There are no cards or trips to draw, and you cannot pay for any route." / "Det finns inga kort eller resor att dra, och du kan inte betala för någon sträcka." | "Pass" / "Stå över"                                                                                                           |

### Status line

A sheet: title in `label`, second line in `small`, the time at 1.25rem, and a 44 px menu button, "Menu" / "Meny" **new**. Without a time limit the time's place is empty.

The title is the one from `statusOf`, such as "Your turn" / "Din tur". The second line is the first of these that applies:

1. Sending, time is up, or your last 30 seconds: today's texts, two of them shorter (below).
2. The last round: "Last round. You have one turn left." / "Sista varvet. Du har en tur kvar."
3. Another seat has a normal turn: the latest event of the others, if there is one. Never while anyone chooses trips, and never while a bot has your seat or plays your turn. A claim is short here: ":name claimed a route." / ":name tog en sträcka." **new**. The mark on the board shows which. A name too long for the line is cut with dots.
4. The line from `statusOf`, such as "2 players are choosing trips." / "2 spelare väljer resor."

A phone has 238 px for it. These texts are longer in one of the languages, so they change:

| Today                                          | New text                                                                                 | Width             |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------- |
| "The next player goes when your turn is over." | "The next player goes after your turn." / "Nästa spelare tar vid efter din tur." **new** | 163 to 212 px     |
| "The bots play next if your turn is over."     | "The bots play after your turn." / "Datorerna spelar efter din tur." **new**             | 163 to 212 px     |
| "Take it back to play from your next turn."    | "Take it back for your next turn." / "Ta tillbaka den till nästa tur." **new**           | 161 px in Swedish |

**Menu:** "Since your last move", "How to play", "Language", then "Leave game" in a room that is playing, otherwise "New game". When the match has ended, "Lobby" lies above "New game". In the guide it holds only "Since your last move"; the guide's card has the way out.

### Message

One sheet for what was a banner before T33, with the same order, texts and buttons. Today's words win over those in section 9 of the design language, as its section 17 says. It lies where the slip lies. If a slip is open, it is the slip's top part.

One button changes. After a move without an answer it is "Check the table" / "Kolla bordet" **new**, not "Try again". It fetches the position, and if the move was not made, the choice is open again.

"Try again" goes when you pick something else, as it would send the old choice. "Check the table" stays. Beside the result there is a message only from 1024 px wide; in other layouts it waits until the result is put away.

For 400 ms after a message, a slip or a sheet comes, changes or goes, for whatever cause, a press makes no move. It may be the second of a double press, meant for what lay there before.

### Edge marker and "Show move"

Shown in the detail view when another player claims a route outside the picture, nothing is picked and no message shows. A claim that has been in the picture once, in either view, is not marked later.

- The player's marker, 24 px, stands 8 px inside the board's edge nearest the route, with a small arrow outwards. It is not pressed. Where the board's buttons or "Show move" lie, it stands past them, 8 px further in.
- A white 44 px button stands in the middle, 8 px above the board's bottom edge: "Show move" / "Visa draget" **new**. After the press it says "Back to my place" / "Tillbaka till min plats" **new** and returns to the same place and scale.
- A route is in the picture when its owner's marker is. While a slip is open, neither shows.
- Only the newest claim counts. Both go when the route comes into the picture, when you go back, when you pick something, or when a message comes.

### Routes

A `SheetDialog` at every size, with today's headings, rows, order and "Show all open routes". It opens with "Routes" / "Sträckor": a text button beside the board in windows from 1024 px wide and 662 px high, a 44 px button with a list icon on the board elsewhere. Beside the board it lies with the piles, and in `board` under the seats. While trips are offered and in the guide it is on the board in `board`, since they take its place. In `column` and `wide` it goes with the piles while trips are offered. A row closes the sheet, brings the route into the picture and opens its slip.

**While you choose trips** nothing can be picked. A press on one route on the board, or on a claimed route in "Since your last move", opens "Routes" with only that route's facts: no pick, no white mark, and the slip stays under the sheet. A station still lists its routes. The rows are then plain text, not buttons.

**Board buttons.** From 1024 px wide and 560 px high: "Zoom out", "Zoom in", "Show whole map", 44 px, 8 px between, 8 px from the corner of the board's window. While the board has its frame and its whole width shows, they stand 8 px inside the map's corner instead, so they cover no number, also when the board is scrolled down. Zoomed in past its width, the board slides under them. Where "Routes" is on the board it is the fourth. Elsewhere one button for the view, then "Routes". It says "Show whole map" in the detail view. In the overview it says "Zoom in" and returns to the last place. Under a slip that hides the buttons, "Show whole map" stays while trips are chosen and the board is zoomed in (section 10). The map's text ends "Use the Routes button to choose a route." / "Välj en sträcka med knappen Sträckor." **new**.

## 10. States

How they look is in section 9 of the design language.

| State                               | What lies where                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First load                          | Seats, board, piles and hand as flat shapes at their final size. No lamp                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Choosing trips, wide                | Three tickets where the piles lie, the slip below. Ticked ones have a line on the map. In `board` from 960 px high (60rem), in `column` from 45rem and in `wide` from 60rem less 298 px, so always in those two with the usual text. Tickets are 90 px high, in `column` at least 70, and without the small map under 768 px high. In lower windows the phone's rows, on a slip 236 px high in `board` and 264 px in `wide-low`. With larger text in `column`, `wide` and `wide-low` (there under 102rem less 1072 px, so always from 17 px text) the text scrolls with the rows and only the button stays, and in the last two the slip is never higher than the place of the piles, so the page does not scroll. In these three a trip that gets the focus stays clear of what stays at the bottom. Also the rows once a message has come, up to 378 px high, until the trips are chosen, and in `board` always in the guide |
| Choosing trips, 640 to 1023 px      | Three tickets side by side over the piles, the slip on the board                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Choosing trips, phone               | Three rows of 44 px on the slip, under them the text beside the button. The slip is 211 px high, lies over the piles and grows up over the board. 199 px of the board stay free, at scale 0.25. The board buttons are hidden meanwhile, or they cover a pin. Only "Show whole map", 44 px, stays while the board is zoomed in, above the slip. The same on low tablets. The hand stays visible                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Choosing trips, phone on its side   | The same rows over the piles. They scroll with the text after them, and only the button stays, so that 2.7 rows show at 640 x 360. Board buttons as on a phone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| You have chosen, others have not    | "Waiting for the others" and who. A check mark on seats that are ready                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Empty hand                          | A dashed place: "No cards" / "Inga kort" **new**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| No trips                            | A dashed place for the tickets. The sheet says "You have no trips yet."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| More than three trips               | Three edges and a count badge. The sheet has all                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Trip completed                      | Brass lands on the ticket, which moves last in the stack and keeps its letter, and lamp light lies on that ticket. For a ticket that the stack hides, the light is on "+N". A toast tells it, a line for each trip, and never takes a press. It is in the lower right corner on wide layouts, else over the board under its buttons, and with a result low and on one line at the bottom. In the guide the guide's own text says it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Empty deck                          | A dashed place: "No cards left" or "No trips left". If used cards can be shuffled in, the deck stays and says so                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Fewer than five open cards          | Dashed places, so the others do not move                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Card or deck you cannot take        | Stays readable, never rises. The reason is in its name, and a press shows it as a toast                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Open taxi                           | "Whole turn" or "1st card only" on the card before the press. A 44 px card grows taller for it (T32)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Connection lost, move not confirmed | The message. The board stays and can be explored                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Move refused                        | The slip stays if the move is still legal. Otherwise the message says why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| A player is away or has left        | The seat's marker lies flat, with the bot icon beside it. The seat's details say "Bot is playing" or "Left. Bot is playing"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| A bot has your seat                 | The same on your seat, and the message with "Take back my seat"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Another player has 5 cars or fewer  | Cars left stands on an `enamel-white` badge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Last round                          | The status line, and the lamp takes in the whole table for one `moment`. On a phone on its side, where only screen readers get that line, a brass "Last round" / "Sista varvet" sign stands beside the title until the game is over                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| The turn goes to a seat             | The seat's brass ring is an object of its own, so that it lands. When the turn is yours, the cards in your hand also rise 6 px once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Game over                           | The result sheet in the centre, with at least 24 px of table round it, full width on phones. It scrolls inside: winner first, all scores, your flight, new game. The winner's place is in brass, and every other player with something to tell has a line with their best thing: most points for trips, longest route, most routes, best trip or number of routes. Copies of the trip points and the bonus that the sheet shows without scrolling travel into the scores                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Looking at the board afterwards     | "Look at the board" / "Titta på spelplanen" **new** closes the result. The message says "The game is over." with "Show results"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**The guide's card** is a sheet between the seats and the board, in `column` over the board, and in `board` in the right column under the seats. It covers nothing. In `board` the page never scrolls for it: its text scrolls when the slip needs the room, such as 70 of 154 px at 1359 x 814 with a hint and a picked route. Elsewhere the board gives it height but keeps 180 px, as today on phones; if that is not enough, the page scrolls. Measured in Swedish: 11 px at 960 x 600, 23 px at 360 x 640 and at most 67 px at 640 x 360. No other size scrolls. "Next" stands beside "Leave guide". On phones the two buttons of the last step stand under the text.

- The guide's mark stands on "Routes", then on the row, or on "Show all" when a press on the board opened a list without it, then on the slip's button. The cross of an open sheet takes the place of today's first tab.
- While "Routes" is open in steps 5 and 6 it covers the guide's card, so the sheet repeats the card's text above its list.
- **Step 7** opens no dialog. The trip that was completed is shown on the board with its line, as today. Your two tickets lie open where the slip lies, below or beside the card and never over it: A completed, with brass, and B not completed. No move is asked for, so the slip's place is free. The focus stays on the card's text, and the tickets go back to their stack with "Next".

**A seat** is a button on a felt plate, `rounded-piece`, `on-felt` text. Yours is first, then turn order.

| Size             | Shows                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| Wide             | Marker 32 px, name (`label`), cars left and cards (`count`, each with a symbol), score (`score`)                  |
| `board`          | The same with marker 24 px and score 1.5rem. A long name is cut with dots                                         |
| `column`         | The same with marker 16 px and score 1.25rem, 1rem when it has three signs. A long name is cut with dots          |
| 640 to 1023 px   | The same with marker 24 px and score 1.25rem. A long name is cut with dots                                        |
| Phone, both ways | Marker 20 px and score 1.25rem. Under them cars left and cards                                                    |
| Pressed          | A small sheet: name, avatar, bot level, points, cars, cards, trips. The avatar comes with the page data since T33 |

## 11. Keyboard and screen reader

Tab moves between the groups in this order. In every group except the board, arrow keys move inside it.

| Group  | Name                               | File                        | Inside                                                                                                                                                              |
| ------ | ---------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status | Its title is the page's `h1`       | `status-line`, `table-menu` | Menu button. The time is a `timer`, announced at 30 and 10 seconds as today                                                                                         |
| Seats  | "Players"                          | `seats`                     | Each name says all the seat shows, and "Choosing" for the active one                                                                                                |
| Board  | "Map. Use the arrow keys to move." | `board`                     | The map, each board button, "Routes" when it is on the board, and "Show move" are tab stops of their own. On the map, arrow keys pan                                |
| Piles  | "Draw cards"                       | `piles`                     | Cards deck, trips deck, open cards. Tab reaches the last used one, or the first that can be taken. "Routes", when it lies here, is a tab stop of its own after them |
| Hand   | "Your cards (:count)"              | `ticket`, `hand`            | Tickets button, then the list of cards with counts. On phones arrow keys scroll it                                                                                  |
| Slip   | The route, or what it asks         | `slip`, `trip-chooser`      | Payment, button, cross                                                                                                                                              |

- **With the cards on the board** the piles lie inside the board: Tab goes from the map to the cards and then to the board's buttons. "Routes" comes after them. Zoomed in, the small piles come after the board, as in the table. A card that has the focus keeps it when the zoom changes the set.
- Picking a route moves the focus to the slip's heading. Letting go returns it to where it was, or to "Routes" if the route came from that sheet.
- After your own move the focus goes to the status title. Another player's move never moves it, except when what had it goes or the result comes over it: then it goes to the status title, or to the result's heading.
- With the keyboard, a pile or button under the slip lies above it while it has the focus.
- A route pressed in the log while the result shows closes the result and is shown on the board.
- An open sheet keeps the focus. When the row that had it goes, the sheet's title gets it. A sheet that is open when the game ends leads to the result's heading when it closes.
- Routes on the board are no controls of their own. "Routes" is the equal way in.
- All targets are at least 44 x 44 px, all text at least 12 px. At 200% text, seats and piles wrap and the page scrolls.

## 12. What each task takes from here

| Task                | Takes                                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| T28 Board map       | 3 (edge), 6, 7. Stations keep their coordinates. Names and pins need calm ground                                                    |
| T29 Readable routes | 6 without the trip letters, 7 without pieces and marker sizes, the shade on the board in 8, and the route's slip in 9               |
| T30 Pieces          | Pieces and marker sizes in 7. Since T43 placed pieces have no pattern                                                               |
| T31 Card art        | Done: the drawings and `CardArt`. T32 shows them on cards 120, 96, 64 and 44 px wide, where a 48 px strip must say which card it is |
| T32 Cards           | Hand, piles and tickets in 3 to 5, the trip letters in 6, choosing trips in 10                                                      |
| T33 Game screen     | Everything else, and all of section 2. From 8 the lamp's light, and the shade beside the board                                      |
| T34 Effects         | 8 and 10                                                                                                                            |

**Known limits**

| Limit                                                                                      | Rule until then                                                                                                                                                                                      | Solved by |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| At 768 x 1024 and 640 x 360 each open card is as bright as the hand when nothing is picked | Accepted by the owner 2026-12-26. Blurred and grey, the hand is the largest shape at both sizes                                                                                                      | Settled   |
| In a phone overview with 30 claimed routes, 9 show only the owner's colour                 | Allowed by section 4 of the design language. The detail view has the marker, the list the name                                                                                                       | Settled   |
| Free steps are 8.25 px wide at 0.75                                                        | The bed sets them off from the map. Pieces are 9 and 6.75 px there                                                                                                                                   | Settled   |
| At 1280 x 720, Köpstadsö, Opaltorget and Frölunda Torg are outside the first view          | The board scrolls, and "Show whole map" shows them                                                                                                                                                   | Settled   |
| Several pins on one station, and pins close to each other in the phone's overview          | Side by side. One that would cover another, or in the detail view an owner's marker, takes the nearest free place, at most 60 px from its station, with a line to it when it is more than 24 px away | Settled   |
| A free route with one step is also one unbroken bar in the overview                        | Eleven routes have one step. A taken one has its owner's colour, and is thinner and dimmed when it is not yours                                                                                      | Settled   |
| Evening                                                                                    | Board, cards and slip keep their colours. Table, felt and sheets change                                                                                                                              | Settled   |

## 13. What T32 built

T32 put the cards, tickets and letters into the page with the panel. T33 has moved them to the table. Measured 2026-12-25 in Chromium and WebKit, with made-up matches and the guide.

- **Taxi.** "Whole turn" or "1st card only" stands on the card, which grows taller for it at 44 px, in both languages.
- **Hand.** 140 px high on a computer (was 100), so the board at 1280 x 720 with five seats was 480 px high. Since T83 it is 548 px, because the seats lie beside it. Nine types show 88, 68 and 50 px of each card at 1440, 1280 and 1024 px, and 48 px below that, where it scrolls. Under 72 px the number stands under the count. On a phone the hand scrolls by itself to a card you drew.
- **Flight.** Only your own draws, once the server has accepted the move. A copy of the card in the hand flies, also from the deck. None with reduced motion. Since T34 cards that others draw travel to their seats too, and your card from the deck turns over on the way. Since T83 a card from a deck on its side starts there with the size, angle and drawing of the top card, and stands up on the way.
- **Known limits.** Keeping only some offered trips can change their letters, as section 6 says. Not tried on a real phone, with a screen reader or in Firefox.

**From other games.** The arrangement of a table, with a board, a hand, open cards and a score track, is common to train games. The board, artwork, names and wording here are our own.
