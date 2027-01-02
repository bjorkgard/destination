# Table design for Four Fevers

Status: written 2026-12-27 for T45 (#106). Approved by the owner 2026-12-27. T47, T55 to T57 and T61 to T69 build from it. T79 (2026-12-30) built the printed board. T57 (2026-12-30) built the rooms. T58 (2026-12-31) added the normal bot, and T60 (2026-12-31) the hard one. T63 (2027-01-01) added the drawings on the cards and the symbols of the roles, and laid the turn and the actions on one sheet. T70 (2027-01-02) added the guided match and the rules page (section 17).

## 1. What this document decides

Where each part of the match lies, how big it is and what it says. How things look and move is in the [design language](../../../../docs/design/design-language.md) and is not repeated here. If the two disagree, the design language wins. What the game does is in the [rules](rules.md), and R-numbers point there. The shapes, the map, the layout and the words are our own.

- "Units" are board units. The map is 1200 x 900. The board is 1350 x 900 and goes 75 units past the map on each side, from x = -75 to 1275. "Scale" is pixels per unit. Sizes are CSS pixels, width x height.
- **Measured** numbers come from a trial page with flat shapes: 15 states, and 3 of them with the chat open, at seven sizes, in English and Swedish. Colours were also looked at in the evening. Unmarked sizes in sections 2 to 6 are measured. Low windows (375 x 553, 512 x 384, 1366 x 650 and 1024 x 570) and a hand of ten were measured afterwards, in both languages and by day.
- **Calculated** means worked out from the trial's numbers, but not seen.
- **Not laid out** means decided here and never drawn. The task that builds it tries it first, and changes this document if it is wrong.

| 1440 x 900                                           | 768 x 1024                                     | 375 x 812                                     | 1440 x 900, evening                                        |
| ---------------------------------------------------- | ---------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------- |
| ![The table on a wide screen](table/board-1440.webp) | ![The table on a tablet](table/board-768.webp) | ![The table on a phone](table/board-375.webp) | ![The table in the evening](table/board-1440-evening.webp) |

The pictures show the page with a made-up match.

## 2. The map

Cities stand apart from their true places, so that a finger can reach them. Each keeps its rough direction from its neighbours. The closest two are 111.3 units apart (Accra and Dakar). No line comes closer than 40 units to a city it does not serve, and no two lines cross. If a new line does, move a city here, not the line.

### Cities

**Name** says where the name stands: the side of the city (n, e, s, w), then how far the name is pushed along that side. The place is the same at every scale and in both languages. Under the table is how to read it.

| City                     | x    | y   | Name   |
| ------------------------ | ---- | --- | ------ |
| **Americas**             |      |     |        |
| Anchorage                | 62   | 102 | n 0.5  |
| Denver                   | 213  | 308 | s 0.5  |
| Guayaquil                | 260  | 628 | s 0.88 |
| Halifax                  | 319  | 270 | n 0.88 |
| Havana                   | 322  | 413 | n 0.5  |
| Houston                  | 210  | 420 | s 0.5  |
| La Paz                   | 338  | 709 | w 0.38 |
| Manaus                   | 369  | 600 | n 0.38 |
| Montevideo               | 373  | 823 | s 0.5  |
| Panama City              | 290  | 520 | w 0.44 |
| Salvador                 | 447  | 681 | s 0.06 |
| Vancouver                | 140  | 223 | n 0.06 |
| **Europe**               |      |     |        |
| Athens                   | 637  | 362 | n 0.5  |
| Bucharest                | 735  | 306 | n 0.5  |
| Dublin                   | 430  | 173 | w 0.5  |
| Göteborg                 | 555  | 62  | s 0.63 |
| Helsinki                 | 721  | 62  | e 0.5  |
| Kraków                   | 735  | 194 | n 0.38 |
| Marseille                | 540  | 305 | s 0.5  |
| Porto                    | 430  | 285 | n 0.5  |
| Prague                   | 638  | 250 | n 0.5  |
| Reykjavik                | 443  | 62  | w 0.5  |
| Riga                     | 638  | 137 | n 0.5  |
| Rotterdam                | 541  | 193 | s 0.63 |
| **Africa and the Gulf**  |      |     |        |
| Accra                    | 531  | 596 | w 0.75 |
| Addis Ababa              | 639  | 478 | s 0.81 |
| Alexandria               | 734  | 418 | n 0.44 |
| Antananarivo             | 714  | 756 | e 0.75 |
| Cape Town                | 619  | 816 | s 0.5  |
| Casablanca               | 433  | 398 | n 0.5  |
| Dakar                    | 467  | 505 | w 0.69 |
| Dar es Salaam            | 741  | 647 | s 0    |
| Luanda                   | 593  | 690 | s 0.5  |
| Muscat                   | 738  | 530 | s 0.5  |
| Nairobi                  | 644  | 590 | s 0.38 |
| Tunis                    | 542  | 422 | s 0.5  |
| **Asia and the Pacific** |      |     |        |
| Auckland                 | 1138 | 838 | w 0.31 |
| Brisbane                 | 1057 | 760 | n 0.81 |
| Busan                    | 961  | 326 | n 0.63 |
| Cebu                     | 1003 | 529 | e 0.25 |
| Chittagong               | 836  | 475 | s 0    |
| Colombo                  | 835  | 587 | s 0.44 |
| Hanoi                    | 941  | 436 | e 1    |
| Kathmandu                | 848  | 363 | n 0.44 |
| Perth                    | 943  | 801 | s 0.5  |
| Sapporo                  | 1060 | 274 | n 0.5  |
| Singapore                | 941  | 623 | s 0.5  |
| Tashkent                 | 833  | 252 | n 0.06 |

**Reading a name.** 12 px, weight 600, one line of 13 px, white with a dark outline of 4.4 px. Names show from scale 0.55, and below it only those of a picked move. A name starts from the box round everything that stands in the city, its disc too: objects and numbers, but not broken ground or a ring. Round an empty city the box is 17 units each way.

- North and south: 2 px outside the box. The name's left edge is the city's x minus the name's width times the number.
- East and west: 3.5 px outside the box. The name's top edge is the middle of the box, minus the name's height times the number, plus the box's height times 0.6 times what the number lacks to 0.5. So a number under 0.5 moves the name down, and one over 0.5 moves it up.

So a name moves out as the city fills, and never to another side. **Swedish names** that differ are Aten, Bukarest, Helsingfors, Prag, Havanna, Addis Abeba, Kapstaden, Muskat, Katmandu and Tasjkent.

The places are chosen over positions from played matches. `map-view.test.ts` keeps 24 positions in which wrong places show, from real matches, at the scales 0.55, 0.58, 0.60, 0.67, 0.75 and 1, in both languages, on the whole board and on the map alone. It fails when a name lies on another, on what stands in another city or on a printed place of the board, or leaves what shows. If it fails, move the name first, and the city last. A ring may cross a name, and at 0.55 a name may touch the broken ground of a city beside it.

### Links

Section 14 of the rules has all 90. Every link is straight, except these four.

| Link                    | How it is drawn                                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| Vancouver – Panama City | A curve along the coast, with one control point at 70, 431.5 (quadratic)                            |
| Anchorage – Sapporo     | From Anchorage to the map's left edge at 0, 119. From Sapporo to the map's right edge at 1200, 257  |
| Vancouver – Auckland    | From Vancouver to the map's left edge at 0, 284. From Auckland to the map's right edge at 1200, 776 |
| Guayaquil – Auckland    | From Guayaquil to the map's left edge at 0, 649. From Auckland to the map's right edge at 1200, 817 |

- **Over the edge** a line goes on, in the same direction, to the edge of the board at x = -75 or 1275. The frame opens for it.
- **At the edge** stands the other city's name with an arrow: "‹ Sapporo", "‹ Auckland" twice, "Anchorage ›", "Vancouver ›" and "Guayaquil ›". They show when city names do, and a press on one is a press on that city. On the whole board a name is 12 px inside the edge. To the left, and where a line is alone, its middle is 17 px under the line. Of the two from Auckland one stands 26 units over its line and the other in the lower corner. Where only the map shows, a name is 2 px inside its edge: to the left 26 px under its line, to the right 46 px over it, and the two from Auckland over each other, above both lines.
- **Land** is a solid line. **Sea** is dashed: 7 px and 4.5 px between, or 3 and 2.6 below scale 0.5. Lines are 1.6 px or 2.1 px times the scale, whichever is more, and 1.2 px below scale 0.5, in `board-line` over a wider dark line.
- **Land shapes** (T61) are drawn coasts, one shape for each region, in `resources/games/four-fevers/land.json`. Every city lies on the land of its region, every land link stays on land, and every sea link has at least 20 units of open water in one stretch. All land has one blue. The shapes show flat until the picture has come, or when it fails.
- **The picture** of the whole board is 1350 or 2700 px wide: land with relief, the sea with its grid and light coasts, one ship and a compass rose. Routes, discs, names, the frame and the title are not in it: the page draws them. The relief is weaker and the coast line darker where a route, a city or a name can stand. `resources/art/four-fevers/map.py` draws it from the cities, links and names, so run it again when one of them changes.
- **The frame** (whole board only) is a line with cut corners round the board, the title "Four Fevers" in the upper left corner with the four fever shapes under it.

### What a city shows

Each city has a disc printed on the board, in the colour and with the symbol of the fever of its region: 13 units from the middle to the edge of the colour and at least 6 px, with a dark and a light line round it and a soft glow. What stands in a city is a 3D object that throws a shadow: pieces, pawns and stations. They are pictures from one sheet, `objects.*` in `resources/games/four-fevers/`, and each has a dark edge of 1 px. An object is as large as fits in its place, so its size depends only on the scale and on what the city itself holds.

| In the city                                | What shows                                                                                                                         |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Nothing                                    | The disc                                                                                                                           |
| Up to three pieces, from scale 0.5         | Each piece by itself. The pawns share one place and a station has one, and there are four places in all                            |
| More than that, and always below scale 0.5 | One object for each fever, with its number, at least 12 px                                                                         |
| 3 of one fever                             | Broken or overgrown ground under them, another for each fever                                                                      |
| Pawns                                      | All of them, your own in front. Where fevers have numbers the pawns stand in one row in front of them, and your own is the largest |
| A cured fever                              | Dead: pale, and all but Ember have come apart                                                                                      |

- One piece stands in the middle, two beside each other, and a third behind them. Four things stand two and two. Pieces may cover the disc.
- **Without fever pieces** a station or pawn stands beside the disc, so that the colour and symbol show, and the disc lies over all shadows. What is alone stands to the right. With both, the station stands left and the pawns right. Of pawns alone your own stands right and the others left. It begins 9 units from the middle, and 12.5 below scale 0.5.
- With three or four fevers each has a fixed place: Ember top left, Glass top right, Moss bottom left, Static bottom right. An empty place stays empty. Two fevers stand beside each other in the same order.
- From scale 0.45 the largest box round what stands in a city reaches 46 units to each side, 54 up and 42 down, and what stands in two cities never touches, whatever is in them. On a smaller map numbers keep their 12 px and need more room, so very full cities beside each other can overlap (section 15). Shadows and rings do reach other cities.
- Seen in grey, shape, place and number do most of the work.
- From the back to the front lie the board with its printed places, routes, discs without pieces, broken ground, discs under pieces, rings, shadows, objects, numbers and names.

### Where you can go

A ring lies on the board round the city and under what stands there. It is an ellipse of 110 x 70 units, with its middle 7 units under the city's. The line is 2.5 px on a dark one of 4.5 px, and below scale 0.5 it is 2 px on 4 px.

| Ring          | Means                                                                    |
| ------------- | ------------------------------------------------------------------------ |
| White, whole  | Free: a link (R5.1), or station to station (R5.4)                        |
| White, dashed | You hold that city's card (R5.2)                                         |
| White, dotted | The Quarantine Specialist protects the city                              |
| Gold, whole   | The picked city. It is the only ring then, and the lamp is on it         |
| None          | Not now, or only with a charter flight or your role. The slip says which |

With the card of your own city every city can be reached (R5.3). They are not all marked, or the marks would say nothing. The row "Move" says it instead (section 7).

### Presses

- A press on an object, its number or broken ground means that city alone, also far from its dot.
- A press anywhere else means the cities within 22 px. When there are more than one, a list asks which. A ring is only a mark, so a press on its line follows this rule too.
- A press on a name at the edge means that city. Where two stand over each other, a list asks which.

## 3. Wide: from 1024 px wide and 560 px high

There are two wide layouts. From 1143 x 710 px the whole board shows, and the cards, tracks and fevers lie on it. In a smaller wide window the board shows only the map, without frame and title, and those lie in panels beside it. The limits grow with the text size of the browser: the style sheet asks for a height of 522 px + 11.75 rem and a table width of 783 px + 22.5 rem. The style sheet alone decides, and the page reads it from there.

```
Whole board                                          Panels
+------------------------------------------+------+  +--------------------------------+------+
| +--------------------------------------+ |status|  | [seat  ][seat  ][seat  ][seat] |status|
| | title                         [inf.] | |seats |  | +----------------------------+ |tracks|
| |                               [rate] | |turn  |  | |                            | |fevers|
| | [outbreaks]        map        [cards]| |what  |  | |            map             | |decks |
| |      [fevers]                        | |you   |  | +----------------------------+ |turn  |
| +--------------------------------------+ |can do|  | [role][ your hand            ] |what  |
| [role][ your hand                      ] |tools |  |                                |tools |
+------------------------------------------+------+  +--------------------------------+------+
```

| Part                         | 1440 x 900: place, size              | 1143 x 710: place, size   | 1024 x 768, panels               |
| ---------------------------- | ------------------------------------ | ------------------------- | -------------------------------- |
| Board                        | 24, 24. 1068 x 712                   | 24, 24. 783 x 522         | 24, 104. 664 x 500               |
| Seats, four                  | 1120, 104. Two by two, each 143 x 64 | 823, 104. The same        | 24, 24. One row, 664 x 64        |
| Role card                    | 24, 752. 112 x 124                   | 24, 562. 112 x 124        | 24, 620. 112 x 124               |
| Hand                         | 152, 752. 952 x 124                  | 152, 562. 655 x 124       | 152, 620. 536 x 124              |
| Status line                  | 1120, 24. 296 x 64                   | 823, 24. 296 x 64         | 704, 24. 296 x 64                |
| Tracks                       | On the board                         | On the board              | 704, 98. 296 x 36                |
| Fevers                       | On the board                         | On the board              | 704, 144. 296 x 52               |
| Decks                        | On the board                         | On the board              | 704, 206. 296 x 58               |
| Turn, the checklist          | 1120, 258. 296 x 96                  | 823, 258. 296 x 96        | 704, 274. 296 x 104              |
| The sheet: turn and six rows | 1120, 258. 296 x 471                 | A button in the checklist | 704, 274. 296 x 416 (calculated) |
| Tools                        | 1120, 832. 296 x 44                  | 823, 642. 296 x 44        | 704, 700. 296 x 44               |
| Map                          | Scale 0.79, with names               | Scale 0.58, with names    | Scale 0.55, with names           |

- Margin 24 px. The right column is 296 px at every width, at the usual text size. On the whole board the gaps are 16 px. In the panel layout they are 16 px between the columns and 10 px between the parts.
- **The board** has the shape 3:2 and stands to the left. From 1700 px wide, board and column stand together in the middle of the window.
- **No Chat button until T69.** The other three tools share the row. This holds at every size.
- **One sheet.** Where the list of actions lies on the table, the turn and the list are one sheet of paper, with a thin line between them. The turn keeps its place and height at the top, and a row is at most 56 px high. With one or two players at 1143 x 710 the sheet is 296 x 442, from y 184.
- With a role that has no row of its own, the list has five rows.
- The hand lies by fever, not in the order drawn.
- **Seats** stand two by two in the column on the whole board. With one or three players the last one is as wide as both.
- **The printed places**, in units from the corner of the map:

| Place                                 | x, y      | Size      | What it shows                                                                                                                                                                                               |
| ------------------------------------- | --------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Infection cards, and their used cards | 915, 10   | 328 x 107 | Two piles side by side, `CardPile`, each with its name and number                                                                                                                                           |
| Infection rate                        | 916, 119  | 294 x 76  | Seven places: 2, 2, 2, 3, 3, 4, 4, with a marker on the one now                                                                                                                                             |
| Player cards, and their used cards    | 1110, 350 | 154 x 234 | Two piles over each other. Below scale 0.64 the deck is called "Cards", not "Player cards"                                                                                                                  |
| Outbreaks                             | -67, 383  | 150 x 240 | Nine places in two columns, from 0 down to 8, "Lost", with a marker on the number now                                                                                                                       |
| The four fevers, "Pieces left"        | 48, 740   | 152 x 152 | A vial for each, with its shape and the pieces left. Cured: the vial is filled, with a check mark. Eradicated: the filled vial is dim, and ✕ takes the place of the number. Few left: a white line round it |

- Each place is a button, each fever its own, at least 44 px each way at 1143 x 710 px. It lies under routes and pieces, and a press on it never reaches the map. The markers and vials are 3D objects (section 9).
- A card on a deck is 118 x 68 units, about 68 px wide at 1143 x 710 px. A used card is at least 82 px wide, so that the name of its city has room.
- **Close view** on the whole board: the places are only pictures, and the row of numbers lies over the top edge of the board, 32 px high, 14 px down and at most 640 px wide. It can be pressed down to 52 px. As much is free over the map, so that Göteborg, Reykjavik and Helsinki can be scrolled out from under it. A picked city, and the one that the pawn leaves, stay clear of it with all that stands in them. When both would need a map under 1.25 times the whole map, the picked city shows alone, at the present scale or closer. These heights follow the text size.
- **The slip** takes the place of the actions, and the sheet then holds only the turn. The slip lies over the tools' gap, 16 px on the whole board and 10 px in the panel layout, and grows upwards. It is as wide as the column and 104 to 216 px high. Only the list of actions is higher: 264 px on the whole board (measured), where it covers nothing at 1143 x 710 px, and 239 px in the panel layout. The slip when the match begins has the same limit, so that the longest role needs no scrolling at 1440 x 900.
- **Hand.** From 1435 px wide, up to seven cards lie side by side, 120 px wide, with at least 90 px of each showing. They are cut by the hand's lower edge, and a picked card rises 10 px. When a card would show less than 90 px, and always under 1435 px, the hand is two rows of whole cards: four in a row, five from nine cards.
- **The list of actions** lies on the turn's sheet from 764 px high (47.75 rem), and on the whole board with one or two players from 710 px. In the guide, where the strip takes some of the height, it lies there from 888 px. In lower windows the button "Actions" stands in the checklist and opens it as a slip.
- **What a slip covers in the panel layout.** It may cover the checklist and the decks until it is closed, but never the status line. The list covers 45 px of the checklist at 1366 x 650. At 1024 x 570 it covers the whole checklist and 11 px of the decks. The table has the heights from which nothing is covered (calculated, with the chat closed. Section 14 has the open chat).

| Slip                 | Panel layout, covers nothing from |
| -------------------- | --------------------------------- |
| The list of actions  | 695 px                            |
| Treat, four fevers   | 672 px                            |
| A flight, three ways | 620 px                            |

- **City names in low windows.** In the panel layout, lower than 763 px (calculated) the map is below scale 0.55 and has no city names. The scale is 0.424 at 1366 x 650 and 0.336 at 1024 x 570. The names show in Close view and after a press. The slip always has the name, and the map has it when there is room.
- Windows from 1024 px wide that are lower than 560 px take the layout of a phone on its side (section 4).

## 4. 640 to 1023 px, and a phone on its side

**768 x 1024**

| Part                                   | Place, size                                                                      |
| -------------------------------------- | -------------------------------------------------------------------------------- |
| Status line                            | 24, 24. 720 x 44                                                                 |
| Seats                                  | 24, 80. 720 x 64                                                                 |
| Tracks, decks and fevers in one row    | 24, 156. 720 x 48                                                                |
| Board                                  | 24, 216. 720 x 588 (57.4% of the height), scale 0.600, with names                |
| Turn, with "Actions" and "End actions" | 24, 816. 372 x 48                                                                |
| Tools                                  | 412, 818. 332 x 44                                                               |
| Role card                              | 24, 876. 112 x 124                                                               |
| Hand                                   | 148, 876. 596 x 124, two rows                                                    |
| Slip                                   | On the board, 440 px wide, centred, 8 px over its lower edge. 104 to 216 px high |

- Margin 24 px, 12 px between the parts, 10 px between seats.
- **Lower than 834 px** the parts take the phone's heights and gaps, in the phone's order. The limit is that of the shared tablet layout, so windows from 793 to 833 px high have these heights too. From 662 px high that gives the board 45% or more. Lower than that the board keeps 45% and the page scrolls. Calculated, not laid out.

**A phone on its side: 560 to 1023 px wide and lower than 560 px** (640 x 360)

| Part                                 | Place, size                                                             |
| ------------------------------------ | ----------------------------------------------------------------------- |
| Status line                          | 8, 8. 182 x 44. Title, second line and time                             |
| Seats                                | 196, 8. 336 x 44                                                        |
| Tools: sound and chat                | 536, 8. 96 x 44                                                         |
| Board                                | 8, 60. 372 x 292 (81.1%), scale 0.310                                   |
| Tracks, decks and fevers in two rows | 388, 60. 244 x 72                                                       |
| Turn                                 | 388, 140. 244 x 60                                                      |
| Hand                                 | 388, 212. 244 x 140, three in a row. With 10 cards: 388, 208. 244 x 152 |
| Slip                                 | On the board, 356 px wide, 104 to 216 px high                           |

- "Cities" stands in the board's top right corner and "Whole map" in the lower left. Both go while a slip is open. When a slip asks for a city, "Cities" stands in the slip instead, beside the cross (not laid out). It opens the same sheet, with only the cities that can be chosen. This holds for the Dispatcher, the Operations Expert's flight, Airlift and Government Grant.
- **With 10 cards** the hand scrolls. The rows are 44 px high. Three show whole, and 8 px of the fourth show at the window's lower edge, so that you see there are more.
- A larger window gives the extra room to the board and the seats. At 720 x 450 the board is 452 x 382.

## 5. Phone: 340 to 639 px, held upright

```
+--------------------------+
| (O) Your turn   0:42   = |  status        44
| [you ][seat][seat][seat] |  seats         44
| 3/8 | 24 | 37 | E G M S  |  the numbers   32, 44 to press
|+------------------------+|
||          map           ||  all that is left
||   [ slip            ]  ||
|+------------------------+|
| [map][cities][snd][chat] |  tools         44
| [Actions oooo]  [End   ] |  turn          44
| [card][card][card][card] |  hand         100
| [card][card][card]       |
+--------------------------+
```

|                               | 360 x 640         | 375 x 812         | 390 x 844         |
| ----------------------------- | ----------------- | ----------------- | ----------------- |
| Board                         | 360 x 276 (43.1%) | 375 x 448 (55.2%) | 390 x 480 (56.9%) |
| Scale of the whole map        | 0.300             | 0.313             | 0.325             |
| Closest cities                | 33.4 px           | 34.8 px           | 36.2 px           |
| Slip                          | 344 wide          | 359 wide          | 374 wide          |
| Tools, turn and hand start at | 432, 484, 536     | 604, 656, 708     | 636, 688, 740     |

- From the top: status at 4, seats at 56, numbers at 108, board at 148. 8 px between the parts, 4 px at the top and the bottom, 8 px at the sides. The seats have 4 px at the sides and 3 px between them. The board runs edge to edge.
- **Seat:** shape and short role name, under them five counts. The player's name shows in the status line and after a press. A Scientist's seat says "Science".
- **Numbers:** outbreaks and rate, player cards and used, infection cards and used, then the four fevers. "3/8" stands under "Outbreaks", beside "Rate 3". From 340 to 358 px the numbers take two rows, as on a phone on its side. Under 384 px they are 12 px. A press takes 6 px of the gap above and below.
- **Hand:** four in a row, two rows. With nine cards: three rows of three. With ten: three rows, four in a row. Both are 140 px high with cards of 44 px, and the board is 40 px lower. Ten is the most: 7 cards, 2 drawn, and a stored event.
- **No role card** lies on a phone. Your role is on your seat, and a press on the seat opens the card. A stored event lies in the hand instead (section 7).
- **The slip** lies 8 px over the board's lower edge (lower windows: see below). The map then moves up, and comes closer to a picked city if it would be hidden: at most 0.75.
- **A picked flight.** Both cities show when they fit at 0.45 or more. That is so for 158 of 1128 pairs at 360 x 640, 873 at 375 x 812, 945 at 390 x 844 and 230 at 640 x 360. For the others only the goal shows, with the flight coming in and a label with your shape: "from Alexandria".
- At 360 x 640 a slip for four fevers leaves 52 px of map, and the list of actions leaves 48 px. The slip then names all that is needed.

**Lower than 640 px** (375 x 553, 512 x 384). The board keeps 276 px, or 236 px with nine or more cards, and the page scrolls. The page is then 640 px high, and every part has the place it has in a window of that height.

- The slip lies 8 px over the lower edge of the window or of the board, whichever is higher up. It follows the window while the page scrolls, but never leaves the board.
- A pick scrolls the board into view. At 375 x 553 the board is in view from the start. At 512 x 384 the page scrolls 40 px.
- A slip of 216 px leaves 52 px of map, as at 360 x 640.
- The page scrolls to the chat when it is opened (not laid out).

**Zoom or text at 200%.** With zoom, 1440 x 900 becomes 720 x 450 and takes the layout of a phone on its side. 1024 x 768 becomes 512 x 384, one of the low windows above. 375 x 812 becomes 187 px wide. A larger text size in the browser keeps the window's size. The layouts also ask for room in rem, so a big window then takes the phone's layout. Under 340 px there is a **narrow layout**: status 68, seats in two rows 92, numbers in three rows 116, board 230, tools in two rows 94, turn 124, hand in two columns 204 for 8 cards, 8 px between. With 9 or 10 cards the hand gets one more row (not laid out). The page scrolls, and the slip has a place of its own under the board and covers nothing.

## 6. What is seen when

| Information                                | Whole map                                                                                                                                                      | Close view                                               | After a press                |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------- |
| Pieces in a city                           | Each piece from scale 0.5, as on a tablet. Below that, as on a phone, and in a city with more than it has room for: one object for each fever, with its number | Each piece. The same exception for a full city           | Named, with the number       |
| 3 of one fever                             | Broken or overgrown ground                                                                                                                                     | The same                                                 | Where it would spread        |
| Pawns, stations                            | Yes                                                                                                                                                            | Yes                                                      | Names                        |
| Where you can go now                       | White rings                                                                                                                                                    | White rings                                              | How, and what it costs       |
| City names                                 | From scale 0.55. Not on a phone, nor in the panel layout lower than 763 px                                                                                     | Yes                                                      | Yes                          |
| Outbreaks, rate, cards left                | Always: on the board, or outside the map                                                                                                                       | In the row over the board's top edge, or outside the map | What it means                |
| Each fever: pieces left, cured, eradicated | Always: on the board, or outside the map                                                                                                                       | The same                                                 | What it means                |
| Whose turn, actions left, each role        | Always                                                                                                                                                         |                                                          | The role card                |
| Cards in each hand                         | Four numbers and events, on the seat                                                                                                                           |                                                          | All hands, with names (R4.3) |
| Both discard piles                         | The number                                                                                                                                                     |                                                          | All cards (R4.3)             |

**Sheets.** These open as a `SheetDialog` at every size. Not laid out.

| Press                                                     | Sheet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A seat                                                    | That player's name, then the role card: the role's name, its portrait beside what it does, each marked "Takes an action", "Changes an action" or "By itself", and for the Quarantine Specialist the protected cities and "Show protected cities". Then the cards by name and the stored event. Then the other players, each with their hand, headed by their pawn and the role's symbol, and their role folded under "What the role does". Last, folded under "The other roles", those that nobody has: every seat's sheet has all seven. It opens with the focus on its title |
| Outbreaks or rate                                         | Both tracks as text, and what the next step means                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A fever                                                   | The four fevers: pieces left of 24, cured, eradicated, and the cities with 3 pieces                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Player cards, or its used cards                           | How many are left, and that fewer than 2 loses (R1.5). How many Epidemic cards the match has, and how many are left (R3.7, R7.4). All used cards by region                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Infection cards, or its used cards                        | How many are left, and all used cards by region. Never the order of the deck                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Role card                                                 | The same sheet as a press on your own seat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| The rings in the checklist, or "This turn" in the menu    | "This turn": the actions taken this turn as a numbered list, or "No action taken yet", and "Take back" when it can be used. Under it "Since your last move". It opens with the focus on its title                                                                                                                                                                                                                                                                                                                                                                              |
| "The log", in the menu and in the sheet "This turn" (T69) | All that has happened, newest first, grouped by turn, with the bots' reasons (T69). It takes the place of the sheet it was opened from. Not laid out                                                                                                                                                                                                                                                                                                                                                                                                                           |

**Close view.** "Whole map" shows the whole map. When it is already whole, the button says "Close view" and goes to the last place, or to your pawn, at 0.75 (1.0 where the whole board shows), and always at least 1.25 times as close as the whole map. Where the row of numbers lies over the map, a picked city never takes it under that: when the two cities of a move do not fit, the picked one shows alone. Two fingers zoom and one moves the map. Not laid out.

**The board never moves to another player's move.** What happens outside the picture gets an edge marker and "Show move", as in section 7 of the design language.

## 7. The turn

### The checklist

Three steps in one row: "Actions" with four rings, "Draw 2" and "Spread 3". The number after "Spread" is the infection rate. The step now is bold with a 3 px enamel line under it. Where "Actions" is a button, the button itself marks that step: it is there only while you have actions, and the line marks the other two.

- A ring is filled for each action taken. If you stop early, the rings left stay empty. An event and a pass are not actions.
- **Ticks.** A finished step gets a check mark before its word, and screen readers hear "done". What each action was stands as a numbered list in the sheet "This turn", behind the rings, and first in the "Actions" slip where "Actions" is a button. In a bot's turn the sheet lists the bot's actions.

### Taking back

- "Take back" undoes your last action, one at a time, back to the start of your turn, until the draw. "End actions" can be taken back too, if the draw that follows it did not arrive.
- An event card that is played, by anyone, ends the chance to take back what came before it. What you do after it can be taken back.
- It is not offered while a question waits, nor in another player's turn.

| Layout                                                                                                | Where "Take back" stands                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wide, where the six rows lie on the table                                                             | In the checklist, under the steps and left of "End actions" or "Draw 2 cards". Also in "This turn"                                                                                                           |
| Every other: low wide windows, 640 to 1023 px, a phone held upright or on its side, the narrow layout | First in the "Actions" slip, with the list, and in "This turn". When "Actions" is no longer a button, only in "This turn". On a phone on its side the menu opens it while "Draw 2 cards" lies over the rings |

### The list of actions

Always in this order. A row that can be used looks like a button. One that cannot stays in its place as grey text on the paper, without edge, ground or shadow, with a barred ring and the reason. In forced colours its text is GrayText. A press on it reads the reason and does nothing else.

| Row                | When it can be used                                                                                  | When it cannot                                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Treat a fever      | "4 fevers in Alexandria"                                                                             | "No fever here"                                                                                                                                 |
| Share a card       | "Give the Alexandria card" or "Take the Alexandria card"                                             | "Nobody else is here", "No one here has the Alexandria card". With the Researcher there (R11.13) the second is "No one here has a card to give" |
| Role: what it does | See Roles below                                                                                      | The reason there                                                                                                                                |
| Move               | "Press a city on the map". With the card of your own city: "Your Alexandria card takes you anywhere" |                                                                                                                                                 |
| Build a station    | "Costs the Alexandria card"                                                                          | "There is one here already", "You need the Alexandria card"                                                                                     |
| Find a cure        | "You have 5 Moss cards"                                                                              | "You have 4 of 5 Moss cards", "You need a station here", "Moss is cured already"                                                                |

- The list was laid out with all six rows. Only three roles have a row of their own: Contingency Planner, Dispatcher and Operations Expert. The others have five rows.
- On wide screens it is always there on your turn. Elsewhere "Actions" opens it as a slip of two columns, 212 px high. A press on your own city opens it too.
- A press on the row "Move" only lets go of what is picked. Its text says to press a city.
- A press on a city card in the hand picks that city, except while cards are chosen for a discard or a cure.
- The text "Actions" in the checklist opens "This turn". The menu always has the same sheet. On a phone on its side it is not a button while "Draw 2 cards" lies over it.
- A press on another city starts a move. Two or more cities within 22 px of the press give a short list with their names. The nearest is never picked in silence.
- When it is not your turn, or the city cannot be reached, the slip has the city's facts and no button.

### Every action

Each one follows "From picking to done" in the design language. "Laid out" says which step the trial showed.

| Action           | Rule        | On the slip                                                                                        | Button                 | Laid out |
| ---------------- | ----------- | -------------------------------------------------------------------------------------------------- | ---------------------- | -------- |
| Drive or ferry   | R5.1        | "Alexandria to Athens", "1 action. No card."                                                       | "Go there"             | No       |
| Direct flight    | R5.2        | A way: "Direct flight, Chittagong card"                                                            | "Fly there"            | Yes      |
| Charter flight   | R5.3        | A way: "Charter flight, Alexandria card"                                                           | "Fly there"            | Yes      |
| Shuttle flight   | R5.4        | A way: "Shuttle flight, no card"                                                                   | "Fly there"            | No       |
| Build            | R5.5        | "Build a station in Athens", "1 action and the Athens card"                                        | "Build here"           | No       |
| Build, all 6 out | R5.5, R12.2 | First the line above. Then "All 6 stations are out. Which one moves?" and the six cities           | "Move it here"         | No       |
| Treat            | R5.6        | One way for each fever: "takes 1 of 3", or "cured: takes all 2". With one fever there is no choice | "Treat Moss"           | Yes      |
| Share, give      | R5.7        | "Give the Alexandria card to", then each player in the city                                        | "Ask Alexandra"        | No       |
| Share, take      | R5.7        | "Take the Alexandria card from Alexandra"                                                          | "Ask Alexandra"        | No       |
| Find a cure      | R5.8        | "Pays with 5 of your 6 cards", "You keep Nairobi"                                                  | "Use these 5 cards"    | Yes      |
| Stop early       | R4.2        | "Stop with 2 actions left?", and what comes next                                                   | "End actions and draw" | Yes      |

- **Several ways to travel** stand together, each with its price. Those without a card come first: drive or ferry, shuttle, and the Dispatcher's way to another pawn (R11.3). Then direct and charter, and last the Operations Expert's way (R11.10). The first is chosen from the start. If that is R11.10, no card is chosen.
- **A station that moves** is chosen in the list, or by a press on the map, where the six stations have the white ring. The choice shows both ends: the old one as an outline, the new one lit. No station is chosen from the start.
- **Paying for a cure.** The first cards that can pay are chosen from the start. A press on a chosen card puts it down, and a press on another of that colour takes it up. The button waits for the right number and says what is missing: "Choose 1 more".
- **Cured and eradicated** (R5.9, R5.10) need no press. Section 9 has their look.

### Sharing, and other questions

Everywhere a player must agree (R13.4): sharing, Airlift and the Dispatcher.

1. The asker presses "Ask Alexandra". The slip says "Waiting for Alexandra" with her time. The asker's time stands still (R13.5). Nothing is spent.
2. Alexandra gets a slip with "No" to the left and "Yes" to the right, and her own time. The text says who, what and where, and "No answer is a no."
   The text also says what a yes does: "Your pawn leaves Athens.", "You give away the Athens card and have 3 cards left." or "You get the Athens card and have 8 cards. You then discard 1.", and then "If you say no, nothing is used."
3. **Yes:** it happens at once. **No**, or no answer: the asker's slip says "Alexandra said no. Nothing was used." and the choice is open again. A bot that got the no asks that player nothing more until its next turn: no card, no pawn, no city.
4. A bot always says yes, so step 2 is skipped. An answer that comes too late is refused (R13.6): "The answer came too late."
5. A player who gets an eighth card discards at once (R6.3), also on another player's turn. The turn's time then stands still, and the one who discards has their own (R13.5).
6. A question wins over any other slip or open sheet. What was chosen in the slip comes back when the question has been answered and the same can be done again. A sheet does not.

### What the slips do

- A choice that gives up a card or a station has no place until one is chosen, also when there is only one.
- More than four choices stand in a list field, not as radio buttons.
- A press on a city, or in "Which city?", always moves an event's choice to that city. For Government Grant, a city where it cannot be played does nothing.
- A press on another city keeps the pawn that the Dispatcher chose, and the Operations Expert's flight, while the city can be reached that way. Otherwise it means what it means without a role.
- Over the hand limit, a press on a city does nothing, unless an event asks for a city.
- "Discard" sends the cards one after another. "End actions and draw" sends the pass and then the draw. "Draw 2 cards" lets go of what is picked first.
- While a move is being sent, nothing chosen can change.
- A picked city stops a bot's turn from going on, since its slip hides the time.
- A press within 400 ms of a new position does nothing, so that a double press cannot pass a pause.

### Roles

| Role                  | Rule                | Where it is done                                                                                                                                                                                                                                                                                                                          |
| --------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contingency Planner   | R11.1               | Row "Role: fetch an event", "2 among the used cards". The slip lists them by name with what they do. Button "Put it on my card". Cannot: "Your card has one already", "No event among the used cards"                                                                                                                                     |
|                       | R11.2, R12.7        | The event stands on the role card, and the seat says "+1 event" ("+1" on a phone). On a phone it lies last in the hand, with a double edge and the word "Role". It is not in the count of cards. When it is played it leaves the match, and the slip says so                                                                              |
| Dispatcher            | R11.3, R11.4        | Row "Role: move a pawn". First the slip lists all pawns with their cities. Then the white rings are drawn for that pawn, and you press a city. Ways, in the order above: drive or ferry, shuttle, "To Ingrid's pawn, no card", then direct and charter with your own cards. A charter flight needs the card of the city the pawn leaves   |
|                       | R11.5               | Another player is asked. A bot says yes. No other action can be done with their pawn                                                                                                                                                                                                                                                      |
| Medic                 | R11.6               | "Treat": each way says "takes all 3"                                                                                                                                                                                                                                                                                                      |
|                       | R11.7, R11.8, R12.3 | No press. The pieces go when the pawn has landed or the cure is found. The slip or the log says "The Medic cleared Moss in Tunis"                                                                                                                                                                                                         |
| Operations Expert     | R11.9, R12.2        | "Build a station" says "No card needed". All 6 out: as above                                                                                                                                                                                                                                                                              |
|                       | R11.10              | Row "Role: fly anywhere", "Any city card, once a turn". You press a city, then a card in the hand. No card is chosen from the start. Cannot: "Used this turn", "You need a station here", "You have no city card". The Dispatcher never gets this way for that pawn                                                                       |
| Quarantine Specialist | R11.11, R11.12      | No press. The role card names the protected cities and has "Show protected cities". It closes the sheet, shows the whole map and gives those cities a dotted white ring, until a press in the table, Escape or a new position. The marks for where you can go are hidden meanwhile. When protection stops a piece, it is said (section 8) |
| Researcher            | R11.13              | "Share a card" says "Give any city card". You choose the card in the hand, then the player. On the turn of another player in the same city, their row says "Ask for any of Anna's cards", with a list. Cards to the Researcher follow R5.7                                                                                                |
| Scientist             | R11.14              | "Find a cure" counts to 4: "You have 3 of 4 Moss cards"                                                                                                                                                                                                                                                                                   |

Only the Operations Expert's row and way, and a stored event on the role card, were laid out. The place for a stored event must be at least 44 px high to press.

### Events

An event you can play has the enamel line of a card that can be played. A press on it opens its slip. It takes no action (R10.1), and the used card goes to the player cards' used pile (R10.3). Between a card that is drawn and what it does, no event has the line (R10.2).

| Event                | Rule         | Steps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Button                                | Laid out                  |
| -------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------- |
| Airlift              | R10.4        | Choose a pawn in a list. Press a city. Another player is asked, and the event is kept if they say no                                                                                                                                                                                                                                                                                                                                                                                                                                  | "Fly there"                           | Only the offer to play it |
| Forecast             | R10.5, R12.5 | "Play Forecast" on the slip spends the event. Only then a sheet opens with the top 6 cards, or all if fewer. The cross folds it to the button "Order the cards" where the slip lies, so that you can see the map. The event stays spent. You have your own time, and the turn's time stands still (R13.5). No answer in time leaves the order as it was. "Turned first" stands at the top. Each row has "Up" and "Down", 44 px. Dragging is an extra. Everyone sees the cards and the order as it changes, but only you can change it | "Play Forecast", then "Lay them back" | No                        |
| Government Grant     | R10.6, R12.2 | Press a city without a station. With all 6 out, choose which one moves                                                                                                                                                                                                                                                                                                                                                                                                                                                                | "Build here" or "Move it here"        | No                        |
| One Quiet Night      | R10.7, R12.6 | One question. After it the third step says "No spread". Two played: it says so for the next turn too                                                                                                                                                                                                                                                                                                                                                                                                                                  | "Play it"                             | No                        |
| Resilient Population | R10.8        | A sheet with the used infection cards by region, one to choose. None is chosen from the start                                                                                                                                                                                                                                                                                                                                                                                                                                         | "Take it out of the match"            | Only the offer to play it |

- The sheet of Resilient Population shows only open cards (R4.3), so it can be closed without a choice until its button is pressed. The event is then kept. No event can be taken back after it is spent.
- For Forecast the others get "Maximilian orders the infection cards" in the status line and a button "See the cards". The sheet never opens by itself for them.

### Pauses

At each pause the player whose turn it is goes on. A person who holds an event that fits can stop it first (R13.1, R13.3).

| Pause                              | What the turn's player presses                                   | Slip                                                  |
| ---------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------- |
| Start of a turn                    | Any action, or "End actions"                                     |                                                       |
| After each action                  | The next action. After the last: "Draw 2 cards" in the checklist |                                                       |
| Between Infect and Intensify       | "Go on to the reshuffle"                                         | The epidemic. Only Resilient Population can be played |
| Between two epidemics in one draw  | "Go on to the second epidemic"                                   | The first epidemic, with all three steps ticked       |
| When the draw has been carried out | "Go on to the spread"                                            |                                                       |
| Before each infection card         | "Turn card 1 of 3"                                               |                                                       |

- **The holder's slip:** "You can play an event now", what the event does, "Wait" and "Play Airlift". With several events the button is "Choose an event".
- **On a bot's turn** the slip has a time, and the turn goes on when it is out. In a room the server sets it: 20 seconds on a bot's turn, and 30 after "Wait". On a person's turn it goes on when that person does.
- **"Wait"** stops the turn. The holder's slip says "The match waits for you.", and the button that goes on says "Do not play". The epidemic's slip in a bot's turn does the same. On your own turn there is no "Wait", and "Go on" stays. The holder gets a time of their own. The others see "Waiting for Alexandra". The turn's time stands still meanwhile. No answer: the match goes on (R13.5). If two press "Wait", they are taken one at a time, in turn order from the player whose turn it is.
- **The cross** folds the slip for the rest of that bot's turn. A question shows over it, and the slip is folded again afterwards. The card keeps its line, and a press on it opens the slip again. Without this the slip would cover a phone's map through every turn of the others.
- An event that was just drawn can be played from the next pause (R13.2).
- If no person holds an event that fits, there is nothing to wait for. The match then goes on by itself, one step after the other. "Draw 2 cards" is always a press.
- The turn goes on once, where it stopped (R13.6).

**In a room** the others can change something at any time (T57):

- What you have picked stays when your choices are the same, and an event stays while it can be played. The focus never moves because of someone else.
- Your own steps after the draw go on by themselves, but not while someone else can play an event. Then you press "Go on".
- "Do not play" stands beside "Wait" on a bot's turn. On a person's turn there is nothing to say no to, so only the cross is there. After "Wait" there is no cross, because the others wait.
- A Forecast shows the others "Alexandra orders the infection cards" with "See the cards". They see the order as it changes and cannot change it. When the time is up the cards lie as they did before.
- The time stands beside the title of the slip, and on the seat of whoever is waited for, on every size. For a screen reader it is a timer in the status line. Your own time is said at 30 and 10 seconds.
- "Leave the match" lies in the menu and asks first. When a turn has run out, a note says that a bot finishes it.
- A note about what others or the clock did ("Alexandra said no. Nothing was used.") lies over the slip until "OK". It does not take the focus.
- Without a connection "Connection lost. Trying again…" lies there with "Try now". When it is back only the end position shows, and "Connected again." is said with whose turn it is.

Laid out: the epidemic before the reshuffle, the offer to play Airlift on another player's turn, and Resilient Population from the role card on a bot's turn.

### Bots

- **The level** is easy, normal or hard. Where a solo match starts, "Bot level" is a choice between the three, apart from the match difficulty, with normal chosen from the start. In a room the host has three buttons, "Add easy bot", "Add normal bot" and "Add hard bot", in one row from 640 px and over each other below that. A bot that takes over a seat plays at normal.
- **The reason.** A normal or a hard bot says why in a few words: "To help Kraków.", "To slow the fevers down.", "To cure Ember.", "The team needs that card least.", "To save the event for later." or "Nothing else would help now." It follows what the bot did, in every list of what happened. Some moves have none, and an easy bot gives none. A hard bot plans its whole turn: a move tells what the plan is for, and any other action what it helps itself.
- **In a slip** the news of a pause has up to three lines, with the reason of the whole move at the end. In a question to you the reason stands first in the text, under the title.

## 8. States

| State                                           | What shows                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                                         | Flat shapes of seats, board, numbers and hand at their final size. No lamp. Not laid out                                                                                                                                                                                                                                                                                                                                                 |
| The match begins                                | A slip with your role, its portrait and what it does, who starts and why (R3.8), and how many Epidemic cards are in the match (R3.7): "You are the Medic", "Ingrid starts, with the city card that has the most people.", "5 Epidemic cards are in the match." Button "To the table". The nine first cities (R3.4) already have their pieces, with no show, and the log lists them. The match does not wait for the slip. Only in a room |
| Your turn                                       | Lamp on the hand, brass ring on your seat, white rings on the map, the list of actions                                                                                                                                                                                                                                                                                                                                                   |
| An action is taken back                         | The pawn, the cards, the pieces and the ring are as before. "You took back your last action" is said, and is listed under "Since your last move"                                                                                                                                                                                                                                                                                         |
| Drawing (R6.1)                                  | Both cards come together. A city or event card goes to the hand. An Epidemic card opens the epidemic's slip before the hand is counted (R6.2). Not laid out                                                                                                                                                                                                                                                                              |
| More than 7 cards (R6.3)                        | The slip says "9 cards, the limit is 7" and "Choose 2. 1 chosen.", and names what is chosen: "You throw away Athens." The button "Discard" waits until the number is right. An event can be played instead. No other action. Others see "Waiting for Alexandra to discard". On another player's turn, that turn's time stands still                                                                                                      |
| No answer to that (R13.5)                       | "Time is up. The game discarded Salvador and Kathmandu." "OK" takes it away                                                                                                                                                                                                                                                                                                                                                              |
| Epidemic (R7.1 to R7.4)                         | One slip, dark as the epidemic card, with three steps and a drawn mark for each: "Rate up, now 3 cards", "Hit, Perth: 3 Static", "Reshuffle, 12 cards on top". A tick on each that is done. The city has the gold ring and the lamp                                                                                                                                                                                                      |
| Epidemic in a city that has that fever          | "Hit, Perth: filled to 3, then outbreak" (R7.2). The chain below follows before the reshuffle                                                                                                                                                                                                                                                                                                                                            |
| Epidemic, protected or eradicated (R12.4, R7.2) | "Hit, Perth: protected" or "Hit, Perth: Static is gone". No piece. The other steps go on. Not laid out                                                                                                                                                                                                                                                                                                                                   |
| Two epidemics (R7.5)                            | The title says "Epidemic 1 of 2". Each has its own three steps. Not laid out                                                                                                                                                                                                                                                                                                                                                             |
| Infecting (R8.1 to R8.3)                        | The card turns over beside its deck, the city gets the gold ring, one piece lands. The slip lists the cards of this step: "1. Hanoi: outbreak". Not laid out                                                                                                                                                                                                                                                                             |
| Protected city (R11.8, R11.11)                  | The same, and the line says "Tunis: protected". Not laid out                                                                                                                                                                                                                                                                                                                                                                             |
| Chain of outbreaks (R9.1 to R9.3, R12.1)        | See below                                                                                                                                                                                                                                                                                                                                                                                                                                |
| One piece left of a fever                       | A white line round that fever's number                                                                                                                                                                                                                                                                                                                                                                                                   |
| No piece left                                   | "none". The last piece may be placed (R1.4). The next one that is needed loses                                                                                                                                                                                                                                                                                                                                                           |
| 4 player cards or fewer                         | The number has the same white line round it. A draw with fewer than 2 left loses (R1.5). Not laid out                                                                                                                                                                                                                                                                                                                                    |
| A question to you                               | The slip, your own time, the lamp on it. Any other slip waits, and comes back afterwards                                                                                                                                                                                                                                                                                                                                                 |
| You wait for an answer                          | The slip without buttons, and the time of the one who is asked. What was asked, and "No answer is a no."                                                                                                                                                                                                                                                                                                                                 |
| A bot's turn                                    | "Ingrid's turn (bot)". Lamp and ring on its seat. Its moves play as those of a person                                                                                                                                                                                                                                                                                                                                                    |
| A player is away, or a bot has the seat (R12.8) | The seat's shape lies flat, with a bot sign. Role, hand, pawn and stored event stay. A notice says so on your own seat, with "Take back my seat"                                                                                                                                                                                                                                                                                         |
| Connection lost, move not confirmed             | The page fetches the position first. If the move was made, it shows. If not, the message has "Try again", which sends the same choice. "Check the table" stands there only when the position cannot be fetched either. Nothing is sent again by itself. The message lies at the top of an open sheet, else in the slip. A new choice or the cross takes it away. Never "Try again" for another choice than the one that shows            |
| Move refused                                    | The slip stays if the move is still legal, with the reason first. Otherwise the message says why. Not laid out                                                                                                                                                                                                                                                                                                                           |
| Lost                                            | A slip says why, with the city that did it lit. "See the result" opens the result                                                                                                                                                                                                                                                                                                                                                        |
| Result                                          | A sheet in the middle of the board, 440 x 247, on a phone the board's width less 16 px x 192. Title, one line, turns, outbreaks, cards left. "See the board" and "Play again". Sound and chat stay free                                                                                                                                                                                                                                  |
| Looking at the board afterwards                 | The status line says "The match is over". "See the result" lies where the slip lies. Not laid out                                                                                                                                                                                                                                                                                                                                        |

**After a reload** the page may not know which city an epidemic hit. The slip then leaves out the step "Hit", and the title may be "Epidemic" without its number.

**The board comes to a hidden city** in your own epidemic and spread, and when the match is lost. It does not move in another player's turn (section 6).

**Empty places.** No cards: a dashed place with "No cards". No used cards: a dashed place with 0. Not laid out.

### Ways to end

| End                  | Rule | First line                                      | Second line                                         |
| -------------------- | ---- | ----------------------------------------------- | --------------------------------------------------- |
| Won                  | R1.2 | "The team won"                                  | "All four cures were found, the last by Alexandra." |
| 8 outbreaks          | R1.3 | "The 8th outbreak, and the team has lost"       | "It happened in Hanoi."                             |
| No piece left        | R1.4 | "Moss has run out, and the team has lost"       | "Dakar needed 1 more piece. All 24 are on the map." |
| Too few player cards | R1.5 | "The cards have run out, and the team has lost" | "Maximilian needed 2 cards, and 1 was left."        |

A win stops everything else at once: no draw and no spread. The result comes when the board has shown the last cure (section 12), and any press brings it at once. The result was laid out for a win only. A loss has the same sheet with the title "The team lost". All win or lose together (R1.1), so nobody is placed before another, and only a win has brass.

### A chain of outbreaks

Built in T65. The owner's test of a chain of three passed on 2027-01-01: it can be explained after seeing it once.

1. The city that breaks out gets a badge with the number of the outbreak in the match, as on the track: the fourth outbreak has a 4. The marker of the track goes one step at the same time.
2. One piece goes along each link to the cities next to it, all at the same time, and they land together. To a protected city it turns back at the edge.
3. A city that already has 3 gets no piece: the one on its way goes clear at the edge. If it breaks out after this it gets its number when the pieces land, and waits for its turn.
4. Then the next city breaks out. They are taken in alphabetical order by their **English** name, also in Swedish (R12.1). A city that has broken out takes no more pieces from this card (R9.3).
5. **The time:** 900 ms for each outbreak. With more than five they share 4500 ms, and every part of a step shrinks as much. It is an exception in section 17 of the design language. A step that comes by itself, and a bot in a room, wait that much longer. On your own turn in a room it waits only when you have more than that and 10 seconds left.
6. The slip keeps the story in words, one line for each city, and scrolls when it is long. It also names the cities that were already full. "Show again" plays the chain once more from the first outbreak, and is not there with reduced motion.

**The numbers** are badges of 18 px with text of at least 12 px, in the colour of the outbreak marker, and the 8th in the colour of a loss. They stay until the next position, also with reduced motion. A city that broke out twice has both, "1, 4", in a wider badge. A badge lies in the nearest place by its city that covers no name, number or piece. It may cover the city's own pawns. On a phone some cities have no such place (section 15). All places are worked out once, from the end position, so no number moves while the chain plays.

**What ends it:** a new position, a zoom, and any press or key. Then the end stands there at once with all numbers.

## 9. The fevers

| Fever  | Shape                            | Colour    | Swedish |
| ------ | -------------------------------- | --------- | ------- |
| Ember  | A burst with eight uneven spikes | `#ff8c5e` | Glöd    |
| Glass  | A long shard with six sides      | `#6fd3ff` | Glas    |
| Moss   | A clump with three lobes         | `#a6d93f` | Mossa   |
| Static | A ring broken in four            | `#d98cff` | Brus    |

- The game's CSS file names the colours, for example `--color-fever-ember`. The board is `sea` `#0f2356` and `land` `#2064a4`, with `on-board` `#ffffff`, `board-line` `#d9edff`, `frame` `#a9d3ee` and the dark `print` `#071026`. Panels and seats keep `felt` `#10212b`, and a printed place is `rgb(8 22 56 / 0.72)` over the board.
- All land has one blue. The disc of each city carries the colour and symbol of its region.
- Chance gives each region its fever (R3.1). Cities and cards take the colour and the shape of that match. The picture never paints a region in one fever's colour.

Contrast, calculated from the colours in `app.css`. A shape needs 3, text 4.5. The lamp adds neither light nor shade to the board.

|              | On `felt` | In a printed place, over sea / land | On `sea` | On `land` |
| ------------ | --------- | ----------------------------------- | -------- | --------- |
| Ember        | 7.19      | 7.44 / 6.06                         | 6.57     | 2.68      |
| Glass        | 9.76      | 10.09 / 8.22                        | 8.92     | 3.64      |
| Moss         | 9.90      | 10.24 / 8.34                        | 9.04     | 3.69      |
| Static       | 7.18      | 7.42 / 6.05                         | 6.56     | 2.67      |
| White text   | 16.48     | 17.04 / 13.88                       | 15.05    | 6.14      |
| `board-line` | 13.74     | 14.21 / 11.57                       | 12.55    | 5.12      |

A fever's colour never lies bare on the land: on a disc and on the flat stand-in it has the dark print against it. The print has 8.23 or more on each of the four. In grey the four colours differ by 1.00 to 1.38, so **shape and place carry the meaning**.

The picture has relief, so `map.py` measures the four files against the lightest pixel near each mark: routes 3.95 or more, the light line round a disc 4.01 or more, names 4.75 or more.

These are the colours of the flat symbols: on cards, seats, discs, panels and printed places, and on the map while they stand in for the objects.

**On the map** (T62) a fever is a 3D object that stands on the board and throws a shadow. The objects are pictures made in Blender beforehand, and the browser only moves them (section 12). All are lit from the top left. The light inside a piece never leaves it: no glow. Nothing moves while a piece waits, because up to 96 lie on the map. Each fever has three bodies, one for each piece in a city.

| Fever  | Spreading                                     | Under three of them                          | Cured                                           |
| ------ | --------------------------------------------- | -------------------------------------------- | ----------------------------------------------- |
| Ember  | A ball of coal with thorns and glowing cracks | Burnt, broken board that glows in the cracks | The same body, pale all over, without its glow  |
| Glass  | Sharp crystals that stand close together      | Cracked ice with splinters                   | The crystals have snapped off and are hollow    |
| Moss   | A rotting growth full of holes, with slime    | Board that is overgrown                      | It has sunk and dried, and its fingers are gone |
| Static | A ring broken in four, with splinters         | Broken stone with purple light in the cracks | One part of the ring is gone                    |

The ground of a cured fever is the same, without its colour and light.

| Condition   | On the map                                                                      | Number on its place or panel                                    |
| ----------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Spreading   | The living objects                                                              | "12 left of 24"                                                 |
| 3 in a city | The three, or one with the number 3, on broken or overgrown ground. No blinking |                                                                 |
| Cured       | The dead objects                                                                | "✓ Cured" and the number                                        |
| Eradicated  | None                                                                            | Grey, a crossed box, "✕ Eradicated". On a phone grey and "gone" |

**In the printed places** (T80) the two markers and the four vials are objects from the same sheet, with the same light, shadow and dark edge. All vials have one shape, so the shape of the fever and the number beside each tell them apart.

| Fever      | Its vial        | Beside it                      |
| ---------- | --------------- | ------------------------------ |
| Spreading  | Empty, clear    | Its shape and the pieces left  |
| Cured      | Filled          | The same, and a check mark     |
| Eradicated | Filled, but dim | Its shape and ✕ for the number |
| Few left   | As it is        | A white line round the number  |

**The flat stand-in.** Flat symbols, pawns, stations, markers and vials stand in the same places until the picture has loaded, when it fails, and for a player who asks for more contrast. The numbers are the same, and only the markers and vials have a shadow. Three of a fever then stand on a dark ellipse with a line in the fever's colour. A cured fever looks like a spreading one there, so the number outside the map tells it. The flat markers are both round, and their places tell them apart. In forced colours too the markers and vials are the flat ones, in the person's colours.

Lowest contrast of the outline of an object, over its bodies and both files, at 0.65 and 0.3125 pixels to a unit. The page draws a dark edge of 1 px round every object, and the outline is measured against that edge and what lies beside it: the darkest, the middle and the lightest pixel within 34 units of a city, each also under a disc, and the ground of its own fever. A marker or a vial is measured at 0.65 only, against its printed place over the darkest, the middle and the lightest pixel of the board there. The goal is 3, and 2.62 with the lamp down. Under 1.75 on the map or in its place stops `objects.py`.

| Object            | On the map | Lamp down | On its own ground | Lamp down |
| ----------------- | ---------- | --------- | ----------------- | --------- |
| Ember, spreading  | 2.84       | 1.51      | 3.09              | 1.55      |
| Glass, spreading  | 5.78       | 2.32      | 6.03              | 2.36      |
| Moss, spreading   | 4.41       | 1.93      | 4.69              | 1.97      |
| Static, spreading | 2.31       | 1.39      | 2.72              | 1.46      |
| Ember, cured      | 4.27       | 1.92      | 5.05              | 2.04      |
| Glass, cured      | 3.92       | 1.80      | 4.31              | 1.86      |
| Moss, cured       | 6.20       | 2.35      | 6.51              | 2.39      |
| Static, cured     | 3.51       | 1.74      | 4.21              | 1.85      |
| Pawn, ball        | 5.64       | 2.20      |                   |           |
| Pawn, three-sided | 3.57       | 1.69      |                   |           |
| Pawn, cube        | 6.68       | 2.47      |                   |           |
| Pawn, diamond     | 4.13       | 1.87      |                   |           |
| Station           | 4.57       | 2.08      |                   |           |

| In its printed place | Outline | Lamp down | Its number, on the darkest pixel under it |
| -------------------- | ------- | --------- | ----------------------------------------- |
| Outbreak marker      | 5.65    | 2.18      | 9.45                                      |
| Rate marker          | 6.83    | 2.45      | 11.86                                     |
| Vials, empty         | 6.05    | 2.30      |                                           |
| Vials, full          | 6.02    | 2.29      |                                           |

- **Under the goal:** spreading Ember and Static on the map, spreading Static on its own ground, and nearly all with the lamp down. The owner keeps the look (2026-12-30). Shape, place, number and the dark edge carry the rest, and a player can ask for more contrast.
- **Weakest without colour:** spreading and cured Ember. They have the same outline, and their lightness differs only by 1.35 to 1.40.
- **Not measured:** the smallest pieces, in a city with four fevers. `resources/art/four-fevers/SOURCES.md` says how the rest was measured.

## 10. Pawns, stations, cards and vehicles

| Object           | Look                                                                                                                                                                                                                                                                   | Laid out |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Pawn, on the map | A turned 3D piece in the seat's colour, with a shadow. The head tells the seat: ball, three-sided, cube or diamond, in the order of the seats. Where there is room it carries the role's symbol (below). A flat pawn stands in for it as for the fevers (section 9)    | Yes      |
| Pawn, elsewhere  | In seats, lists and sheets: the seat's colour and flat shape with a `key` outline. The role's symbol stands beside the shape, never on it (below)                                                                                                                      | Yes      |
| Station          | On the map a 3D house with a light blue roof, a lit window and a dark door, with a shadow. The flat stand-in is a white house with a dark door. The flat house also stands beside the pawns in a city's row of the sheet "Cities", and on the field "Choose a station" | Yes      |
| City card        | A band in the fever's colour with its shape in `key`, then the fever's name. Under it the city, and where there is room the painted map round it, with the city's disc                                                                                                 | Yes      |
| Event card       | A dark band with a white card symbol and "Event". Under it the event's name, and where there is room its drawing                                                                                                                                                       | Yes      |
| Epidemic card    | It never comes into a hand or onto a used pile. Its face is the slip of the epidemic (section 8): dark green, with the three steps and a drawn mark for each                                                                                                           | Yes      |
| Infection card   | As a city card, with the map under a green tint and a dark stock edge all round, so that the two are never mixed up                                                                                                                                                    | Yes      |
| Role card        | A grey band with the seat's shape, the role's symbol and "Your role". Under it the role's name and its portrait. A stored event takes the portrait's place. What the role does is in the sheet that a press opens (section 6)                                          | Yes      |
| Card backs       | Two, that differ in pattern and not only in colour: a globe for the player cards, a germ for the infection cards                                                                                                                                                       | Yes      |
| Card pile        | `CardPile` in the design language: a printed place with its name and number, and an edge of 2 px for each four cards, or for more where fewer edges have room. Used cards lie slightly turned                                                                          | Yes      |
| Used card        | On its pile: the city's name on the fever's colour, over that part of the map, with the shape when there is room                                                                                                                                                       | Yes      |
| Marker           | On its track a 3D object with a calm top, where the page writes the number: an amber block with six sides and a cracked rim for the outbreaks, a round green token with grooves for the infection rate                                                                 | Yes      |
| Vial             | A 3D glass bottle with a stopper in the colour of the fever. Empty until the fever is cured, then filled with that colour. The shape, number, ring and marks beside it are drawn by the page                                                                           | Yes      |

- In a hand the top left corner says all that is needed: shape, and the start of the city's name. On cards under 80 px wide the fever's name is left out, and the shape stays. A stored event in a phone's hand has its name on up to two lines of 12 px. All five events had room, in both languages.
- Cards on a phone are 85 to 90 px wide and 48 px high. There is no room for a picture.
- Picked cards have the selected mark and a check mark in the top right corner.

**Card pictures** show in these places only. The painted map is the one of the board, and the twelve drawings of roles and events are one sheet, `cards.*` in `resources/games/four-fevers/`.

| Where                                                          | When                                                                    |
| -------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A city or event card in the hand                               | From 1435 px wide, while the hand has at most eight cards, side by side |
| A used card on its pile                                        | On the whole board                                                      |
| The role card                                                  | From tablet size up, while no event is stored on it                     |
| A player's sheet, 96 px. The slip when the match begins, 64 px | At every size, the role's portrait                                      |

While a picture loads, and when it fails, a city card shows the flat map and the others plain card. A used event card then shows its event mark.

**More contrast and forced colours** show no painted map and no drawing. Band, name and symbol stay. A used city card keeps the city's disc, and a used event card its mark.

**The symbols of the roles.** Contingency Planner a card in a folder, Dispatcher two crossing arrows, Medic a plaster (not a cross: the red cross is a protected emblem), Operations Expert a hammer, Quarantine Specialist a shield, Researcher an open book, Scientist a flask. The text beside a symbol names the role, so screen readers skip it. It stands:

- in a seat, at the end of the name row, and in the status line after the pawn, both from tablet size up. On a phone the name needs the room.
- on the role card, in its band.
- beside the pawn in a player's sheet and in the sheet "Cities", and under it on the buttons of "Which pawn?".

**The disc on a pawn.** On the map the symbol lies on a light disc over the foot of the pawn, inside its outline. The disc is 40% of the pawn's height and at least 14 px. It shows only where 14 px of the pawn under its head are free of all that stands in front, numbers too: 14 px or nothing. The heads reach down to different heights, so one seat's pawn can show it where another's does not. There is none where three or four pawns share a city with a station, as at the start, nor on a phone's whole map.

**Vehicles** (T64). They follow the event from the server, never a guess in the page. Each is a 3D object in off-white paint, wood and brass, as a picture in eight directions.

| Vehicle              | For                                         | Path                                                                                                           | Time   |
| -------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------ |
| None, the pawn steps | A land link (R5.1)                          | Along the link                                                                                                 | 320 ms |
| Boat                 | A sea link (R5.1)                           | Along the link, also the curve. Over the edge: it goes clear on one side and comes in on the other             | 700 ms |
| Plane                | R5.2, R5.3, R5.4 and R11.10                 | An arc, raised by 22% of the distance, and less near the top of the map. Its shadow stays on the straight line | 700 ms |
| Helicopter           | Airlift (R10.4), and the Dispatcher's R11.3 | A straight line, with its shadow beside and below it                                                           | 700 ms |

- **Size.** A vehicle is 40 px long, and 28 px where the cities have numbers. The picture nearest to its direction shows, turned by the rest, at most about 22 degrees. The seat's shape and colour lie in its middle, always upright: 11 px, and 8 px on the small one.
- **Way chosen.** When the Dispatcher uses R11.4, the vehicle is that of the way chosen. A flight always takes the short way over the picture, never over the edge.
- **Beside each other.** Vehicles between the same two cities at the same time go one length apart, towards the middle of the map, so that both shapes show.
- **Only the goal shows.** The trip begins where it comes into the picture, so that all of its time is seen. When none of it shows, nothing travels, and the map does not move for it.
- **Flat stand-ins,** white and seen from above, travel while the picture loads, when it fails and with more contrast.

Section 12 says when they go, what waits for them and what ends them.

## 11. The lamp

| Moment                              | Lamp on                                                      | Pool              | Laid out      |
| ----------------------------------- | ------------------------------------------------------------ | ----------------- | ------------- |
| Your turn, nothing picked           | Your hand                                                    | Area              | Yes           |
| The match begins                    | The slip                                                     | Object            | Yes           |
| The list of actions is open         | Your hand. It is no choice yet                               | Area              | Yes           |
| A city is picked                    | Both cities, or the goal alone                               | Object, lamp down | Yes           |
| Treat                               | Your city                                                    | Object, lamp down | Yes           |
| Cure                                | Your hand, with the paying cards clear                       | Area, lamp down   | Yes           |
| Build, or a station that moves      | The city, then both cities                                   | Object, lamp down | No            |
| Share                               | Your city, and the card                                      | Object, lamp down | No            |
| "Stop with 2 actions left?"         | The slip                                                     | Object, lamp down | Yes           |
| Too many cards                      | Your hand                                                    | Area              | Yes           |
| A question to you                   | The slip                                                     | Object            | Yes           |
| You can play an event               | Your hand. The role card or the slip if the event lies there | Area, or object   | Yes           |
| Epidemic, infecting                 | The city that is hit                                         | Object            | Epidemic only |
| Chain of outbreaks                  | The first city, and it stays there                           | Object            | No            |
| You wait for an answer              | The seat of the one who is asked                             | Object            | Yes           |
| Another player's turn               | Their seat                                                   | Object            | Yes           |
| Ten seconds left, nothing picked    | Your seat, where the time is                                 | Object            | No            |
| Connection lost, move not confirmed | The message                                                  | Object            | Yes           |
| Lost                                | The city that did it. For R1.5: the player cards             | Object            | R1.4 only     |
| Result                              | The result                                                   | Page              | Yes           |

The lamp adds no light and no shade to the board, so that its colours stay as drawn. A choice shades the board by itself. With the lamp down these stay clear: the picked cities with the way between them, the paying cards, the slip, seats, status line and all names on the map. The tools are shaded but can still be pressed.

## 12. Effects

Built by T62: the row Treat, and every new piece that drops, whatever placed it. T64 built the row "A pawn moves". T65 built the rows Eradicated, Epidemic (steps 1 and 3), Outbreak, Protected, Won and Lost, and the pieces of the row Cure. Nobody has built the rows Your turn, A card is drawn, A card is shared and A station, the paying cards of a cure, the infection card that turns over, or the bottom card that slides out. There the end is just there. Times are the tokens of the design language, and what is not named here has none.

**What T62 has built**

- **Dissolving.** The pieces that left go clear and shrink where they stood, to 0.3 of their size, in 320 ms (`move`). Their shadows shrink with them. Broken ground that no longer has three pieces goes clear in the same time, and so does its shadow.
- **Dropping.** Then the new pieces fall 18 px, 60 ms apart and closer when there are many, 420 ms each (`settle`). The shadow of each grows from 0.3 of its size where the piece will stand, and is there in full when the piece has landed. All have landed within 1200 ms (`moment`), the dissolving included. When nothing left, the drop starts at once.
- **Where a fever has a number,** its one object drops together with the number when that rises, and dissolves with it when the last piece is gone. When the number falls but not to 0, only the number changes, and broken ground goes at once.
- **A city that goes over** between single pieces and numbers changes at once, while other cities move. A city without pieces is neither, so the first pieces in it always drop.
- **Broken ground** is there at once when the third piece comes, before that piece has landed.
- **What ends it.** A new position or a zoom ends all of it, and nothing waits for it. When the map zooms by itself for a new position, as for a slip that covers the city, the zoom comes first and all of the movement plays after it.
- **When nothing moves:** when the page opens, for an action that was taken back, in a hidden tab, with reduced motion, and after a lost connection. The flat stand-in moves in the same way, without shadows.

**What T64 has built**

- **A trip.** The pawn is not seen at its goal until its vehicle has arrived, and then lands with `settle`. After a step over land it is just there. Pawns travel at the same time.
- **Several trips in one answer,** as when bots play on. Each pawn shows its last two, one after the other, within the same 700 ms. The log has them all. An action that was taken back has no trip, and nothing travels back.
- **The pieces wait.** The map keeps the pieces of the position before, with their look, until the last trip has ended. Then they dissolve and drop as above. When nobody travels they do not wait.
- **All of it within 1200 ms** (`moment`). When the pieces need more than 500 ms the trips get less, but never less than 320 ms. Then the pieces drop closer together.
- **What ends it.** A new position and a zoom, as above. Also any press of a button, a key or the screen, anywhere on the page: then the pawns and pieces are in their places at once, and the press does what it does.
- **After a break in the connection,** also one too short to be told of, the first position just shows. The next move travels.

**What T65 has built**

- **The order** in one answer: the pawns travel, the pieces change up to the first outbreak, the chain plays (section 8), and then what came after it. Without an outbreak all of it ends within 1200 ms.
- **On the board** the markers go from their last place with `move`. The full vial of a cured fever and the cross of an eradicated one land with `settle`. The places show the same position as the map, so nothing there is ahead of it. Their names tell a screen reader the end at once. In windows where they do not lie on the board, the row of numbers just changes.
- **An epidemic.** Its card goes from the deck to the used pile. At the reshuffle the used pile goes back to the deck and goes clear. When both come together they share 420 ms. A card that is turned after the reshuffle lies under the pile that leaves. When no card was reshuffled nothing goes back. Other infection cards are just there.
- **A cure.** The old look of each piece lies over the pale one and goes clear, from the city where the cure was found and outwards. The farthest city with pieces of that fever is the last, and is pale when the 1200 ms are over, trips included. In an answer with an outbreak the pieces are pale at once, except for the cure that wins: that one comes after the chain and has 1200 ms of its own.
- **The ends.** The result of a win opens when the map has played everything. The last cure always has its 1200 ms there, also with pieces in one city only, or none. The result gets the focus after your own press, and when what had the focus went away for it, also when a press ended the wait. After a loss the slip comes at once, and the lamp goes to the city or the deck when the chain is over. A screen reader is told at once.
- **Nothing waits** after a press or a key, with reduced motion, in a hidden tab, or on a page that is opened after the end. Only a press that began on the open result presses its buttons, so one on the board never reaches "Play again" under the finger, however long it is held. A click without a press before it, of the keyboard or a screen reader, always does.

| What happens     | Movement                                                                                                                                         | Reduced motion            | In words                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- | ------------------------------------ |
| Your turn        | As in the design language's five beats                                                                                                           | Ring and text             | "Your turn"                          |
| A pawn moves     | Section 10. It lands with `settle`                                                                                                               | It stands there           | "Maximilian moved to Athens by boat" |
| A card is drawn  | From the deck to the hand, `move`, turning over                                                                                                  | It lies there             | "You drew Nairobi and Airlift"       |
| A card is shared | From seat to seat, `move`                                                                                                                        | Both counts change        | "Alexandra gave you Alexandria"      |
| Treat            | The piece goes clear and shrinks away with its shadow, `move`                                                                                    | It is gone                | "Moss in Tunis: 2 left"              |
| A station        | It lands with `settle`. One that moves leaves an outline until it has landed                                                                     | It stands there           | "A station in Athens"                |
| Cure             | The paying cards go to the fever's number, `move`. The vial lands full, `settle`. All its pieces turn pale from that city outwards, one `moment` | Check mark, pale pieces   | "Moss is cured"                      |
| Eradicated       | The number turns grey and gets its cross, `settle`                                                                                               | The same, at once         | "Moss is eradicated"                 |
| Infection card   | It turns over, 320 ms. The piece drops with `settle`                                                                                             | The piece is there        | "Hanoi: 2 Static"                    |
| Epidemic, step 1 | The rate goes one place, `move`                                                                                                                  | It stands there           | "The infection rate is 3"            |
| Epidemic, step 2 | The card goes to the used pile, `move`. Three pieces drop 60 ms apart                                                                            | They are there            | "Perth: 3 Static"                    |
| Epidemic, step 3 | The used pile goes back to the deck and goes clear, `move`                                                                                       | Both numbers change       | "12 cards were put back on top"      |
| Outbreak         | Section 8. No flash, no shaking, and light never gets stronger twice in a second                                                                 | Badges and pieces at once | "Outbreak 4 of 8 in Kraków"          |
| Protected        | The piece turns back at the city's edge, `move`                                                                                                  | Only the text             | "Tunis is protected"                 |
| Won              | The pieces that are left turn pale from the last cure outwards, one `moment`                                                                     | They are pale             | "The team won"                       |
| Lost             | After the chain the lamp goes to the city or the deck, `light`. Nothing else                                                                     | At once                   | The reason                           |

Everyone in the match sees the same effects. After a lost connection only the end position shows. Each effect gives T67 one place for one sound, and no sound comes without a text. In a chain only the first outbreak has the full sound.

## 13. Keyboard and screen reader

Not tried with a real screen reader. Tab goes between the groups in this order at every size. Arrow keys move inside a group, by rows. A card that is lifted stays in its row.

| Group   | Name                               | Inside                                                                                                                                   |
| ------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Status  | Its title is the page's `h1`       | Menu. The time is a timer, said at 30 and 10 seconds                                                                                     |
| Players | "Players"                          | A button for each: "Alexandra, Quarantine Specialist, in Alexandria. Cards: 1 Ember, 2 Glass, 0 Moss, 1 Static, 1 event"                 |
| Map     | "Map. Use the arrow keys to move." | One tab stop. Arrows move the picture. "Cities" is the equal way in                                                                      |
| Numbers | "The state of the world"           | Tracks, fevers, four piles. "Moss: 1 left of 24, not cured"                                                                              |
| Turn    | "The turn"                         | The three steps as a list with the current one marked, "Actions" where it is a button, "End actions" or "Draw 2 cards", then "Take back" |
| Actions | "What you can do now"              | The rows. One that cannot be used can have the focus, is `aria-disabled` and reads its reason                                            |
| Hand    | "Your cards (7 of 7)"              | Role card first, then the cards. "Moss, Nairobi. Your city"                                                                              |
| Slip    | Its title                          | Not one Tab stop: title, choices, buttons, cross. Arrows choose among radio buttons. The list of events is one stop with arrows inside   |
| Tools   | "Tools"                            | Whole map, Cities, Sound. Chat comes with T69: "Chat, 2 new messages"                                                                    |
| Chat    | "Chat"                             | Only when open: messages, field, "Send", close                                                                                           |

- In the sheets "Cities" and "Order the cards", each list is one Tab stop with arrows inside. "Cities" has one for each part.
- **Forced colours:** the map, its names, the title and the pieces keep their own colours, without the picture. The frame, the discs, the printed places with their cards and numbers, and all else follow the person's colours, with an edge where a shadow was the only one. The painted maps and drawings on cards go (section 10). The active seat has a double edge.
- **Text at 200%:** section 5.
- **Cities** is a sheet with everything the map can do. Four parts: "You are here", "No card needed", "With a card", "The others". In each the cities stand in alphabetical order in the reader's language. A row: "Muscat. 3 Moss, 1 Static. One more Moss breaks out. Linked to Alexandria". The pawns and the station in the city are also drawn beside its name. A press closes the sheet and opens the same slip as a press on the map. When an event or a role asks for a city, the sheet has only the cities that can be chosen. "Cities" can be reached at every size while that slip is open. On a phone on its side it stands in the slip (section 4).
- Picking moves the focus to the slip's title. Letting go returns it. After your own action it goes to the turn's first row that can be used, or else to the button of the step. It never goes to "Take back" by itself, so a second Enter takes nothing back: in the checklist that button comes after the step's own.
- The sheets "This turn" and a player's open with the focus on their title.
- A question to you is said at once, but does not take the focus. The holder's slip in a pause is said once for each turn, not at every pause.
- Said without a press: a new turn, an epidemic, each outbreak, a cure, a fever with 1 piece left, and the end. A bot's turn is said as one line when it is done.
- Escape lets go of a choice. It folds Forecast's sheet, as the cross does. It never answers a question and never plays "Do not play".
- All that can be pressed is at least 44 x 44 px. What stands on the map may be smaller: a press on it, or within 22 px of its city, means the city. No text is under 12 px.
- With `prefers-contrast: more` the picture, the flat land, the glow of the frame and the pictures on cards go, the discs take the person's colours, and the shade follows the design language. Tried only emulated.

## 14. Chat, sound and words

**Sound and chat** always lie outside the board, the slip and the result, in one row with "Whole map" and "Cities". Sound is a switch: "Sound on" and "Sound off" for screen readers, and a crossed symbol when off (the crossed symbol is not laid out). The place of the volume is left to T66. Typing dots and hiding a player are left to T68. New messages stand as a number on the button's corner.

| Size       | Open chat lies                                                                          | Size when a move is picked            | It covers                                                       |
| ---------- | --------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------- |
| 1440 x 900 | In the right column, under the actions or the slip. Not laid out since the board of T79 | Not laid out                          | Not laid out                                                    |
| 1024 x 768 | The same. It takes the place of the list, and "Actions" stands in the checklist         | 296 x 128. With Treat open: 296 x 100 | Nothing. With Treat open the slip covers 14 px of the checklist |
| 768 x 1024 | Over the role card and the hand                                                         | 720 x 124                             | Role card, hand                                                 |
| Phone      | Over the turn and the hand                                                              | The width less 16 px x 152            | "Actions", "End actions", hand                                  |
| 640 x 360  | The same                                                                                | 244 x 212                             | The same                                                        |

**The least height** of the chat is 100 px: the field and one or two lines. If less is left over, the slip moves up over the checklist and the decks. In windows from 1024 px wide that are lower than 633 px (calculated) this would cover more than that, so there the chat closes when a slip opens (not laid out).

On a phone the chat closes when you press "Chat" again, and a question to you or a hand over the limit closes it (not laid out). What was written is kept.

### New texts

The Swedish is a proposal. Texts in the trial had room in both languages at every size. The other texts have not been laid out. ":name" and the like are filled in. The texts that say what each role and event does are not here. The tasks that build them write them from the rules.

| English                                                                 | Swedish                                                       | In the trial |
| ----------------------------------------------------------------------- | ------------------------------------------------------------- | ------------ |
| Your turn / :name's turn                                                | Din tur / :name är på tur                                     | Yes          |
| :count actions left                                                     | :count åtgärder kvar                                          | Yes          |
| Actions / Draw 2 / Spread 3                                             | Åtgärder / Dra 2 / Sprid 3                                    | Yes          |
| Draw 2 cards / Spread to 3 cities                                       | Dra 2 kort / Sprid i 3 städer                                 | Yes          |
| End actions / End actions and draw                                      | Klar, dra kort                                                | Yes          |
| Stop with 2 actions left?                                               | Sluta med 2 åtgärder kvar?                                    | Yes          |
| What you can do now                                                     | Det här kan du göra nu                                        | Yes          |
| Treat a fever / Treat :fever                                            | Behandla en feber / Behandla :fever                           | Yes          |
| takes 1 of 3 / cured: takes all 2                                       | tar bort 1 av 3 / botad: tar alla 2                           | Yes          |
| Share a card / Give the :city card                                      | Dela ett kort / Ge bort kortet :city                          | Yes          |
| Take the :city card                                                     | Ta kortet :city                                               | No           |
| Ask :name / Waiting for :name                                           | Fråga :name / Väntar på :name                                 | No           |
| :name said no. Nothing was used.                                        | :name sa nej. Inget har använts.                              | No           |
| The answer came too late.                                               | Svaret kom för sent.                                          | No           |
| Move / Press a city on the map                                          | Flytta / Tryck på en stad på kartan                           | Yes          |
| Your :city card takes you anywhere                                      | Kortet :city tar dig vart som helst                           | No           |
| 1 action. Choose how to pay. / 1 action. No card.                       | 1 åtgärd. Välj hur du betalar. / 1 åtgärd. Inget kort.        | First only   |
| Direct flight / Charter flight                                          | Direktflyg / Charterflyg                                      | Yes          |
| Shuttle flight, no card                                                 | Skytteltrafik, inget kort                                     | No           |
| Go there / Fly there                                                    | Åk dit / Flyg dit                                             | Second only  |
| Build a station / Build here                                            | Bygg en station / Bygg här                                    | First only   |
| All 6 stations are out. Which one moves?                                | Alla 6 stationer är ute. Vilken ska flyttas?                  | No           |
| Move it here                                                            | Flytta hit den                                                | No           |
| Find a cure / Use these 5 cards                                         | Hitta ett botemedel / Använd de här 5 korten                  | Yes          |
| You keep :city. / Choose 1 more                                         | Du behåller :city. / Välj 1 till                              | First only   |
| Role: fly anywhere                                                      | Roll: flyg vart som helst                                     | Yes          |
| Role: fetch an event / Role: move a pawn                                | Roll: hämta en händelse / Roll: flytta en pjäs                | No           |
| Put it on my card                                                       | Lägg det på mitt kort                                         | No           |
| You can play an event now                                               | Du kan spela en händelse nu                                   | Yes          |
| Wait / Do not play / Play :event                                        | Vänta / Spela inte / Spela :event                             | Yes          |
| Choose an event                                                         | Välj en händelse                                              | No           |
| Turned first / Up / Down / Lay them back                                | Vänds först / Upp / Ner / Lägg tillbaka dem                   | No           |
| No spread                                                               | Ingen spridning                                               | No           |
| Take it out of the match                                                | Ta bort det ur matchen                                        | No           |
| Draw 2 cards / Go on to the spread                                      | Dra 2 kort / Gå vidare till spridningen                       | First only   |
| Turn card 1 of 3                                                        | Vänd kort 1 av 3                                              | No           |
| Epidemic / Epidemic 1 of 2                                              | Epidemi / Epidemi 1 av 2                                      | First only   |
| Rate up / Hit / Reshuffle                                               | Högre takt / Drabba / Blanda om                               | Yes          |
| Go on to the reshuffle / Go on to the second epidemic                   | Gå vidare till blandningen / Gå vidare till nästa epidemi     | First only   |
| Outbreak 4 of 8 in :city                                                | Utbrott 4 av 8 i :city                                        | No           |
| :city spread to :cities                                                 | :city spred till :cities                                      | No           |
| :city: protected / Show protected cities                                | :city: skyddad / Visa skyddade städer                         | No           |
| :count cards, the limit is 7 / Choose 2. 1 chosen. / Discard            | :count kort, gränsen är 7 / Välj 2. 1 valt. / Släng           | Yes          |
| left of 24 / Cured / Eradicated / gone / none                           | kvar av 24 / Botad / Utrotad / borta / slut                   | Yes          |
| Pieces left / Lost                                                      | Bitar kvar / Förlust                                          | Yes          |
| No, stay / Yes, move me                                                 | Nej, stanna / Ja, flytta mig                                  | Yes          |
| Whole map / Close view                                                  | Hela kartan / Nära                                            | First only   |
| Cities / Sound / Chat                                                   | Städer / Ljud / Chatt                                         | Yes          |
| You are here / No card needed / With a card / The others                | Du är här / Utan kort / Med kort / Övriga                     | No           |
| The team won / The team lost                                            | Laget vann / Laget förlorade                                  | First only   |
| :fever has run out, and the team has lost                               | :fever är slut, och laget har förlorat                        | Yes          |
| The 8th outbreak, and the team has lost                                 | Det 8:e utbrottet, och laget har förlorat                     | No           |
| The cards have run out, and the team has lost                           | Korten är slut, och laget har förlorat                        | No           |
| See the result / See the board / Play again                             | Se resultatet / Se brädet / Spela igen                        | Yes          |
| Order the cards                                                         | Ordna korten                                                  | No           |
| The log / To the table                                                  | Loggen / Till bordet                                          | No           |
| You are the :role                                                       | Du är :role                                                   | No           |
| :name starts. The :city card has the most people.                       | :name börjar. Kortet :city har flest invånare.                | No           |
| :count Epidemic cards are in the match.                                 | Matchen har :count epidemikort.                               | No           |
| Epidemic cards: :count of 5 left                                        | Epidemikort: :count av 5 kvar                                 | No           |
| Moved to :city / Treated :fever                                         | Flyttade till :city / Behandlade :fever                       | No           |
| :count fevers in :city                                                  | :count febrar i :city                                         | Yes          |
| No fever here                                                           | Ingen feber här                                               | No           |
| Nobody else is here                                                     | Ingen annan är här                                            | No           |
| No one here has the :city card                                          | Ingen här har kortet :city                                    | No           |
| No one here has a card to give                                          | Ingen här har ett kort att ge                                 | No           |
| Costs the :city card / You need the :city card                          | Kostar kortet :city / Du behöver kortet :city                 | No           |
| There is one here already / You need a station here                     | Det finns redan en här / Du behöver en station här            | First only   |
| You have 5 :fever cards / You have 4 of 5 :fever cards                  | Du har 5 kort i :fever / Du har 4 av 5 kort i :fever          | Second only  |
| :fever is cured already                                                 | :fever är redan botad                                         | No           |
| :city to :city / from :city                                             | :city till :city / från :city                                 | Yes          |
| Drive or ferry, no card                                                 | Bil eller färja, inget kort                                   | No           |
| Direct flight, :city card / Charter flight, :city card                  | Direktflyg, kortet :city / Charterflyg, kortet :city          | Yes          |
| Your role's flight, any city card, once                                 | Rollens flyg, valfritt stadskort, en gång                     | Yes          |
| To :name's pawn, no card                                                | Till pjäsen som :name har, inget kort                         | No           |
| Build a station in :city / 1 action and the :city card                  | Bygg en station i :city / 1 åtgärd och kortet :city           | No           |
| No card needed                                                          | Inget kort behövs                                             | No           |
| Give the :city card to                                                  | Ge kortet :city till                                          | No           |
| Take the :city card from :name                                          | Ta kortet :city från :name                                    | No           |
| Give any city card / Ask for any of :name's cards                       | Ge valfritt stadskort / Be om något av korten som :name har   | No           |
| Pays with 5 of your 6 cards                                             | Kostar 5 av dina 6 kort                                       | Yes          |
| takes all 3                                                             | tar bort alla 3                                               | No           |
| Next: draw 2 cards, then the fevers spread to 3 cities.                 | Sedan: dra 2 kort, och febrarna sprids i 3 städer.            | Yes          |
| No answer is a no.                                                      | Inget svar är ett nej.                                        | Yes          |
| :name wants to move your pawn                                           | :name vill flytta din pjäs                                    | Yes          |
| :name wants to give you the :city card / :name asks for your :city card | :name vill ge dig kortet :city / :name ber om ditt kort :city | No           |
| 2 among the used cards                                                  | 2 bland de lagda korten                                       | No           |
| Your card has one already / No event among the used cards               | Ditt kort har redan en / Ingen händelse bland de lagda korten | No           |
| +1 event / Role                                                         | +1 händelse / Roll                                            | Yes          |
| Any city card, once a turn                                              | Ett stadskort, en gång per tur                                | Yes          |
| Used this turn / You have no city card                                  | Använd den här turen / Du har inget stadskort                 | No           |
| The Medic cleared :fever in :city                                       | Läkaren tog bort all :fever i :city                           | No           |
| Play it                                                                 | Spela den                                                     | No           |
| :name orders the infection cards / See the cards                        | :name ordnar smittkorten / Se korten                          | No           |
| Waiting for :name to discard                                            | Väntar på att :name slänger kort                              | No           |
| Time is up. The game discarded :cards.                                  | Tiden är ute. Spelet slängde :cards.                          | No           |
| :name's turn (bot)                                                      | :name är på tur (dator)                                       | Yes          |
| now 3 cards / 12 cards on top                                           | nu 3 kort / 12 kort överst                                    | Yes          |
| :city: outbreak / :city: filled to 3, then outbreak                     | :city: utbrott / :city: fylls till 3, sedan utbrott           | No           |
| :city: :fever is gone                                                   | :city: :fever är borta                                        | No           |
| Show again                                                              | Visa igen                                                     | No           |
| The match is over                                                       | Matchen är slut                                               | Yes          |
| No cards                                                                | Inga kort                                                     | No           |
| All four cures were found, the last by :name.                           | Alla fyra botemedel hittades, det sista av :name.             | Yes          |
| It happened in :city.                                                   | Det hände i :city.                                            | No           |
| :city needed 1 more piece. All 24 are on the map.                       | :city behövde 1 bit till. Alla 24 ligger på kartan.           | Yes          |
| :name needed 2 cards, and 1 was left.                                   | :name behövde 2 kort, och 1 fanns kvar.                       | No           |
| Turns / Outbreaks / Player cards left                                   | Turer / Utbrott / Spelkort kvar                               | Yes          |
| :name moved to :city                                                    | :name flyttade till :city                                     | No           |
| :trip by plane / by boat / by helicopter                                | :trip med flyg / med båt / med helikopter                     | No           |
| You drew :cards / :name gave you :city                                  | Du drog :cards / :name gav dig :city                          | No           |
| :fever in :city: 2 left                                                 | :fever i :city: 2 kvar                                        | No           |
| A station in :city                                                      | En station i :city                                            | No           |
| :fever is cured / :fever is eradicated                                  | :fever är botad / :fever är utrotad                           | No           |
| :city: 2 :fever                                                         | :city: 2 :fever                                               | Yes          |
| The infection rate is 3                                                 | Smittotakten är 3                                             | No           |
| 12 cards were put back on top                                           | 12 kort lades tillbaka överst                                 | No           |
| :city is protected                                                      | :city är skyddad                                              | No           |
| Players / Map. Use the arrow keys to move.                              | Spelare / Karta. Flytta med piltangenterna.                   | No           |
| The state of the world / The turn / Tools                               | Läget i världen / Turen / Verktyg                             | No           |
| Your cards (7 of 7) / Your city                                         | Dina kort (7 av 7) / Din stad                                 | No           |
| :name, :role, in :city. Cards: :counts                                  | :name, :role, i :city. Kort: :counts                          | No           |
| :fever: 1 left of 24, not cured                                         | :fever: 1 kvar av 24, inte botad                              | No           |
| One more :fever breaks out. Linked to :cities                           | En :fever till ger utbrott. Länkad till :cities               | No           |
| Sound on / Sound off / Chat, 2 new messages                             | Ljud på / Ljud av / Chatt, 2 nya meddelanden                  | No           |
| Write to the team / Send                                                | Skriv till laget / Skicka                                     | Yes          |

The names of roles and events come from the rules. These are the full names in Swedish, also proposals:

| English               | Swedish            | In the trial |
| --------------------- | ------------------ | ------------ |
| Contingency Planner   | Reservplanerare    | Yes          |
| Dispatcher            | Trafikledare       | Yes          |
| Medic                 | Läkare             | No           |
| Operations Expert     | Driftsexpert       | Yes          |
| Quarantine Specialist | Karantänspecialist | Yes          |
| Researcher            | Forskare           | No           |
| Scientist             | Vetenskapsman      | No           |
| Airlift               | Luftbro            | Yes          |
| Forecast              | Prognos            | Yes          |
| Government Grant      | Statligt bidrag    | Yes          |
| One Quiet Night       | En lugn natt       | Yes          |
| Resilient Population  | Motståndskraft     | Yes          |

A phone's seat has room for one word of about 10 letters:

| Role                  | On a phone's seat, English / Swedish | In the trial |
| --------------------- | ------------------------------------ | ------------ |
| Contingency Planner   | Planner / Reserv                     | Yes          |
| Dispatcher            | Dispatcher / Trafikledare            | Yes          |
| Medic                 | Medic / Läkare                       | No           |
| Operations Expert     | Operations / Drift                   | Yes          |
| Quarantine Specialist | Quarantine / Karantän                | Yes          |
| Researcher            | Researcher / Forskare                | No           |
| Scientist             | Science / Vetenskap                  | No           |

## 15. Limits, exceptions and what is open

**Exceptions** to the design language, approved by the owner 2026-12-27, but for those with a date of their own. Each has a row in its section 17.

- The fevers, pawns and stations on the map are pictures rendered in 3D. For the fevers this was approved 2026-12-27, and for pawns and stations with the plan of T62, 2026-12-29.
- Some of those objects have less contrast than 3, and with the lamp down all have less than 2.62 (section 9). The owner keeps the look, 2026-12-30.
- The board at 360 x 640 gets 43% of the height, not 45%. With 9 or 10 cards it gets 37%, until the cards are discarded.
- Gaps are 16 px on wide screens and 8 px on phones. They are 12 px between the parts and 10 px between the seats on a tablet, 10 px in the narrow column, and 3 to 4 px at a phone's seats and edges.
- Windows from 1024 px wide and lower than 560 px take the layout of a phone on its side.
- The colour of a fever outside the choice, and the print on its card's band, may fall to 2.62 while the lamp is down.
- Pieces, pawns and stations may be smaller than 24 px in the whole map. A press on one means its city.
- Text of 12 px, approved 2026-12-29, in these places only: city names on the map, the title "Outbreaks" over its track, on phones the role and card counts on a seat, the city names on cards and the numbers under 384 px wide, and on a phone on its side the second status line. All other text is 14 px or more, also in slips, sheets and the result.

**Known limits**

| Limit                                                                                                                                                                                                                    | Rule until then                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| At 360 x 640 with 9 or 10 cards, and in lower phone windows, the board is 236 px high and the map 0.27. At 375 x 553 that is 42.7% of the height.                                                                        | It lasts until the cards are discarded. The list of cities has it all                                                                                               |
| On phones a far flight shows only its goal                                                                                                                                                                               | The slip names both cities                                                                                                                                          |
| In the panel layout, windows lower than 763 px, such as a small laptop at 1366 x 650, show no city names on the whole map                                                                                                | The names show in Close view and after a press. At 1366 x 650 the picked flight from Alexandria to Chittagong had no room for them on the map, so the slip has them |
| In the panel layout in low windows a slip covers the checklist and up to 21 px of the decks (calculated)                                                                                                                 | It closes with the cross                                                                                                                                            |
| Open chat on a phone covers the hand, "Actions" and "End actions"                                                                                                                                                        | Close the chat first                                                                                                                                                |
| The list of actions covers most of a phone's map                                                                                                                                                                         | It closes with the cross. A move needs no list                                                                                                                      |
| At 1024 x 768 "Sapporo" and "Anchorage ›" stand on two lines close together                                                                                                                                              | They do not touch, but may be read as one                                                                                                                           |
| Text in the printed places is 14 px, and 12 px on a small board, and does not follow the text size of the browser. No approval lists it                                                                                  | The sheets behind the places follow the text size                                                                                                                   |
| Five counts on a phone's seat have about 1 px between them at 360 px                                                                                                                                                     | Shape and number were readable                                                                                                                                      |
| No real phone, Safari, Firefox, touch or real screen reader was tried. Only Chrome, with keyboard, forced colours and 200% text emulated                                                                                 | Not tried                                                                                                                                                           |
| In the narrow layout (187 px) the whole map is at scale 0.16, and all that stands in a city is about 14 px wide (calculated). The numbers can be read, but hardly the objects                                            | Close view and Cities are the ways in                                                                                                                               |
| On a very small map, very full cities beside each other can overlap: by up to 0.6 px at scale 0.262, and by 2.4 px at 0.156 in the narrow layout                                                                         | Close view and Cities are the ways in                                                                                                                               |
| In the narrow layout a slip that comes by itself can lie below the window                                                                                                                                                | The status line and the screen reader tell of it                                                                                                                    |
| In the 296 px column some slips are over 216 px high: a city with three ways, a trade with three options or more, three events and an epidemic with an event (Swedish), and "Fetch a used event". At 360 x 640 the trade | They scroll inside. Title and buttons stay                                                                                                                          |
| A bot's epidemic can hit a city that lies under the slip, on a phone and at 768 x 1024                                                                                                                                   | The slip names it, and the map scrolls                                                                                                                              |
| A phone on its side that is 560 px wide cuts the role name on a seat by 1 px, and the last count reaches the edge                                                                                                        | It fits from 640 px                                                                                                                                                 |
| On a phone on its side, and at 200% text, the area of the text "Actions" reaches a little over its neighbours                                                                                                            | Both can be pressed                                                                                                                                                 |
| A list field with nothing chosen can be said twice by a screen reader                                                                                                                                                    | Left as it is                                                                                                                                                       |
| A pawn shows no role symbol where it is covered, nor on a phone's whole map                                                                                                                                              | The seat's shape tells the players apart, and the seat names the role                                                                                               |
| On a phone the number of an outbreak can touch a piece of a neighbour, or cover a number of pieces, where cities lie close                                                                                               | The slip and the log name the cities in order                                                                                                                       |
| In forced colours the name on a used card on the board cannot be read                                                                                                                                                    | The sheet behind the pile lists the used cards                                                                                                                      |

## 16. What each task takes from here

| Task                                                  | Sections                                                                                |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| T47 City network                                      | 2: places, name sides, the curve and the three links over the edge                      |
| T55 Plain playable board                              | 2 to 8, 13, the words in 14, the limits in 15. Flat shapes from 9                       |
| T56 Checklist and role cards                          | 7 (checklist, actions, roles), 8 (more than 7 cards), the role card in 6 and 10         |
| T57 Rooms                                             | 7 (questions, pauses), 8 (the match begins, away, bot, connection), the seats in 3 to 5 |
| T61 World map                                         | 2, the colours and contrast in 9                                                        |
| T62 Disease pieces, and pawns and stations on the map | 2 (what a city shows, rings, presses), 9, 12, the first rows in 10                      |
| T63 Cards, role symbols and one table                 | 3 to 6, 10, 11                                                                          |
| T64 Vehicles                                          | The links in 2, vehicles in 10, 12                                                      |
| T65 Outbreaks and big moments                         | 8 (epidemic, chain, ends), 11, 12                                                       |
| T66 Sound in the platform                             | 14: where the switch lies                                                               |
| T67 Sounds of the game                                | 12, 14                                                                                  |
| T68 Shared chat                                       | 14: the sizes it must fit, 13                                                           |
| T69 Chat in the match                                 | 14, the log in 6, the chat in 13, the limits in 15                                      |

## 17. The guided match and the rules page

The guided match is the table of a match, played from a fixed script. It sends nothing and stores nothing.

- **The strip** is a paper sheet above the table in every layout, and stays at the top where the page scrolls. The table takes the height that is left. It is as high as its text needs, and a very long text scrolls inside it. It holds "Step 3 of 12", the text of the step, "Leave guide", and "Start" or "Next" on a step that no move ends. The last step has "Start a real match", "Play again" and "The rules".
- **Focus and hint.** The text gets the focus at the start and at each new step, and is then read out. Between the two presses of step 7 the focus goes where a match puts it. Any other move than the expected one sends nothing and shows a hint under the text, which is said at once. So does a move made while the strip waits for "Start" or "Next".
- **Marks.** A dashed line goes round what to press next: "Start" or "Next", a button, a row, a city in "Cities", a card in the hand when the wrong cards are chosen, or the cross of a sheet or slip that is not on the way. On the map it goes round the expected city, and no other city is marked while the guide waits for a move there.
- **Not in the guide.** There is no clock, nothing goes on by itself, and there is no "Take back". The menu has "Start again" in place of "How to play".
- **The rules page** is a paper card: the goal, a turn, the actions, outbreaks and epidemics, the roles in one sentence each, and how it ends. "Play the guided match" stands first and last. From a match it has "Back to the match" in place of "Back". From a room it also warns at the top that the match goes on without you.
