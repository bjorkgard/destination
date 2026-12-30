# Destination Göteborg on a printed-looking map

Approved by the owner 2026-12-30, with cards on the board. The pictures are trial drawings, not the running game:

![The whole table at 1440 x 900: a sand-coloured map in a score track, with two decks and five open cards in its lower right corner](t81-board/table-1440x900.webp)

- [1366 x 768](t81-board/table-1366x768.webp), a low laptop: cards beside the board
- [768 x 1024](t81-board/table-768x1024.webp), a tablet
- [375 x 812](t81-board/table-375x812.webp), a phone: the whole map and close up
- [1358 x 814](t81-board/table-1358x814.webp), the tightest window with cards on the board: five seats, the first trips and the guide
- [Full and nearly empty piles](t81-board/piles.webp) at 1440 and 1358 px

## ELI5

The dark night map becomes a bright, old-fashioned railway map: sand-coloured land, pale blue sea and brown ink.
A blue and metal score track runs all the way round it, with a number on every space.
Stations become copper buttons. Routes keep the colours that your cards have, each on a dark strip so that it stands out on the pale map.
The seats move to the right side, so the board gets more room.
On large windows the card piles and the open cards lie on the board, in the lower right corner. On smaller ones they stay beside it.
Placed trams, stations, markers and pins become solid things with a side and a shadow.
No station, route, length, trip or rule changes.
This task only makes the plan and a picture for you to approve. T82 to T85 build it.

## Before → after

| What                     | Today                                                  | After                                                                                    |
| ------------------------ | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Land and sea             | Dark navy, by night                                    | Sand-coloured paper with brown relief, pale grey-blue sea                                |
| Coast and small drawings | Pale lines, coloured houses and trees                  | Brown ink. Few, faint sepia drawings: a tram, a ferry, the bridge, a crane, a lighthouse |
| Score track              | Thin lines, every fifth number, only from 1435 px wide | Blue discs with white numbers on a metal band, all 100 numbers                           |
| Routes                   | Coloured steps on a navy bed                           | Same colours and places, on a nearly black-brown bed                                     |
| Stations and names       | White rings, white text                                | Copper buttons with a dark ring, dark brown text with a pale edge                        |
| Points for each length   | On the slip and in the rules                           | Also a small printed table on the sea                                                    |
| Seats                    | Over the board                                         | In the right column                                                                      |
| Cards at 1440 x 900      | Beside the board, 96 px wide                           | On the board: open cards and decks 69 px wide                                            |
| Map at 1440 x 900        | Scale 0.757                                            | Scale 0.81, 15% more area                                                                |
| Map at 1366 x 768        | Scale 0.826, 78% of its height in view                 | Scale 0.826, 90% of its height in view                                                   |

## Why it matters

Someone who knows the printed game recognises the table at once. A pale map with dark strips under the routes should also be easier to read by day than coloured lines on navy. T82 to T85 wait for these answers, and so does the release of the game (T35).

## What caused this work

Issue #168 (T81) waited for photos of the printed board. You sent two and asked for similar colours and styles. The photos are not added to the repository, and nothing public names the game they show.

## Big decisions

1. **Where the shared cards lie.** Pick: on the board from 1358 x 814 px, as rule 11 says. They fit: 52% of the map is free, and the lower right corner holds all seven places. The other way is beside the board at every size. Your photos speak for that: no card lies on the printed board, and all piles lie on the table. Beside it the map at 1440 x 900 would be at scale 0.85 instead of 0.81 (10% more area) and the cards 96 px wide instead of 69. On the board, the right column is free, so the slip never covers a card. Both work. I pick the board because you decided rule 11 for this game too.
2. **How close to the printed board.** Pick: same colours, same kind of frame, same kind of lettering and drawings, but all in our own drawing. The frame is made of tram rail, not the printed ornament. Copying it closely has a concrete harm: its art belongs to its publisher, and this repository and site are public.
3. **The route colours stay exactly as they are.** Pick: yes. The cards, the slip and the routes list use the same nine. On sand they have a contrast of only 1.2 to 2.2, and 3 is needed. On the dark bed they have 4.7 or more, and the bed has about 10 against the map. So the bed stays and only turns from navy to brown-black.
4. **The seats move to the right column.** Pick: yes, as in Four Fevers. The height limits the map at 1440 x 900, so without this it cannot grow.
5. **Small windows.** Pick: phones and tablets keep their layout and get the new map. Their board has no frame and no card places.
6. **Straight routes.** Pick: they stay straight. The printed board has curved ones, but you decided straight lines in T43, and curves mean checking all crossings, names and taps again. Optional, recommended off.
7. **Placed trams are drawn by the page, not in Blender.** Pick: yes. The steps have many lengths and angles, and a picture turned with its route would have its light from the wrong side. Stations, score markers and pins never turn, so T84 can make them in Blender.
8. **Bigger outcome (recommended off): one board kit for all games**, where a new game gives a map, places and a track, and gets the frame, piles and layout for free. It takes moving both games to one shared board part. Decide it after T83, when we can see what the two really share.

## Implementation plan

The board looks nothing like the printed one, and moving to pale colours breaks everything that today is white on navy. The one idea is to keep the dark strip under every route: then all route and player colours can stay, and only what lies directly on the map needs new ink. Added are a redrawn map, a printed frame, a strip of 75 units on the right side of the board and seven card places. Two decks and five open cards reuse `CardPile` and `PlayingCard`. The night scenery in `board.py`, the 30% dark layer over the picture and the seats' row over the board can be deleted. The engine, database, map data and dependencies do not change.

### Step 1, in T81: the picture (stops for your yes)

1. Draw a trial map with a copy of `board.py` outside git, and lay the real routes, names, a busy match with five players, and all parts of the table over it.
2. Send pictures of the whole table at 1440 x 900, 768 x 1024 and 375 x 812, one at 1366 x 768, and one at 1440 x 900 with the cards beside the board, so that decision 1 can be seen and not only read. One more at 1358 x 814, the tightest window with cards on the board, shows five seats, the first choice of trips and step 2 of the guide. A full and a nearly empty pile are shown at 1358 and 1440 px.
3. After your yes: save the approved pictures in `docs/designs/t81-board/`, tick T81, write the numbers below into T82 to T84 in `TODOS.md`, and open the pull request. It holds documents only, so the game's version does not change.

### The board

The map keeps its 1200 x 800 units and all stations. The whole board is 1331 x 856: a frame of 28 on each side, and 75 more units of land on the right, inside the frame. The left edge of the map stays at 0. Only the frame, the right edge and what is centred on them move. Without the strip three cards do not fit beside each other at the smallest size that has places.

| Printed place | Box in units (x, y to x, y) | Holds                                                         |
| ------------- | --------------------------- | ------------------------------------------------------------- |
| Cards deck    | 1084, 283 to 1272, 405      | The deck on its side, with name and number to the right of it |
| Trips deck    | 1084, 411 to 1272, 533      | The same, under the cards deck                                |
| Open cards    | 966, 537 to 1275, 800       | Five cards, three over two                                    |
| Title         | 10, 68 to 222, 200          | Moves from the lower right corner                             |
| Points table  | 6, 248 to 152, 400          | 1, 2, 4, 7, 10 and 15 points for 1 to 6 steps                 |
| Compass       | 22, 410 to 122, 530         | A little lower than today                                     |

Checked with the script's own list of taken ground (routes, stations, pins, names and area names): all are free. The decks lie on their side, one above the other. Upright and side by side, a full pile had room for one card edge at 1358 x 814 and looked like an empty one. Now it shows five there and seven at 1440 x 900. Delsjön is drawn flatter than today, so that it stays clear of the open cards. The page draws the title, and leaves it out under scale 0.5, where trip pins would lie on it. The points table shows in the detail view only.

Colours, approved in the pictures:

| Part                     | Colour                   | Contrast                                          |
| ------------------------ | ------------------------ | ------------------------------------------------- |
| Land / sea               | `#e6d2a8` / `#bccfda`    |                                                   |
| Route bed                | `#2a2320`                | 10.4 on land, 9.6 on sea                          |
| Route colours on the bed | unchanged                | 4.67 (red) to 8.71 (yellow)                       |
| Names and coast          | `#33241a`                | 10.0 on land, 9.3 on sea                          |
| Copper stations          | `#b5541c`                | 3.3 on land, 3.1 on sea, plus a dark ring         |
| Score discs              | `#1f4f6b`, white numbers | 8.8. The five seat colours have 6.0 or more on it |

These marks are white or grey straight on the map today and must change with it, or they disappear: the line round a route you can claim in the overview, the picked route, the dashed last move, the thin dashed closed route, trip lines, area names and the focus ring. White lines get a dark line outside them. Closed routes and area names turn to brown ink. The lamp puts no light or shade of its own on the board, as in Four Fevers. A choice still shades it, but by 25% and not 50%: at 50% red falls to 2.0 against its bed and brown text on the sea to 3.2.

### The table

| Window                             | Layout                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| From 1358 x 814                    | Cards on the board. The whole board shows, at 0.75 or more. Right column 296 px: status, seats two by two, then room for offered trips, the guide, "Routes" and the slip. When three tickets and the button that keeps them do not fit, the trips become rows on a slip that scrolls, as on phones today |
| From 1024 x 720, smaller than that | Seats in the column as three and two, 52 px high. Seven piles of 80 px under them. From 1435 px wide the board has its frame                                                                                                                                                                             |
| From 1024 x 560, lower than 720    | As today, with the new map                                                                                                                                                                                                                                                                               |
| Under 1024 wide, and phones        | As today, with the new map                                                                                                                                                                                                                                                                               |

Calculated scales. "Seen" is how much of the board's height shows before scrolling:

| Window      | Today           | After           |
| ----------- | --------------- | --------------- |
| 1920 x 1080 | 1.14, 85% seen  | 1.06, all seen  |
| 1536 x 864  | 0.83, 86% seen  | 0.81, all seen  |
| 1440 x 900  | 0.757, all seen | 0.81, all seen  |
| 1440 x 789  | 0.754, 83% seen | 0.85, 85% seen  |
| 1366 x 768  | 0.826, 78% seen | 0.826, 90% seen |
| 1280 x 720  | 0.754, 77% seen | 0.754, 90% seen |
| 1024 x 768  | 0.55, all seen  | 0.55, all seen  |

When a player zooms in on a board that has the cards on it, the places scroll away. The right column then shows the compact piles of 44 px that phones on their side have today, and the places on the board are only pictures, so nothing is reached twice. Only the set in use has the IDs and `data-` names that the guide, the lamp and the flying cards look for, because they take the first or every match. The guide looks again when the set changes.

### What each task takes from here

- **T82, the map and the print.** `board.py` (colours, scenery, the strip, and its contrast check, which must measure the bed against the map and each colour against the bed, not colours against the map), `board-ground.tsx`, `board-shapes.tsx`, `score-edge.tsx`, `edge-marker.tsx`, and a colour scope for this board in `app.css`. `StationName` is shared with the profile's map, which stays dark, so the new ink comes from the scope and never from the shared part. Also `card-back.tsx` and `your-flight.tsx`, which use the board's colours. `table-design.md` sections 3 to 7, `SOURCES.md`, the README picture and a minor version.
- **T83, the layout and cards.** `table-grid.tsx`, `table-layout.ts` with its limits in `app.css`, `piles.tsx`, `seats.tsx`, `board-view.ts` for the wider board. The pile elements keep `data-pile` and `data-action`, so flying cards and the guide find them where they lie. Card backs: blue for cards, sepia for trips, so the two decks can be told apart.
- **T82 and T83 share one answer to "which board is this":** no frame, frame, or frame with the strip. `use-frame.ts`, `board-view.ts` and `lib/score-edge.ts` all read it. Today the frame starts at 1435 px and the right side of the track at x = 1200, which would run through the cards. T82 builds the first two, T83 adds the third. On the wider board the 30 spaces along the top and the bottom are 42.5 units wide instead of 40.
- **T84, solid things.** Placed trams get a top, two sides and a shadow, worked out from the angle of their route so that the light stays top left. Yours stay stronger than those of others.
- **T85** is unchanged.

### What can fail

| Failure                                              | What happens                                                                                                      |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| The picture is slow or missing                       | The page draws flat sand, sea, frame and places, as it does with today's colours. The match can be played         |
| A mark is still white on sand                        | A test lists every mark on the map with its contrast, and `board.py` stops under 3:1 for lines and 4.5:1 for text |
| The pale map makes free routes less loud than pieces | The picture shows a full match with five players. If so, the pieces of others are dimmed more, never the routes   |
| Real labels do not fit a place                       | The limit 1358 x 814 goes up. No station moves                                                                    |
| Text at 200%                                         | The limits grow with the text size, as in Four Fevers, so the cards go back beside the board                      |
| More contrast or forced colours                      | No picture. Lines and text use the system's colours, as today                                                     |

### Tests

- `board-view.test.ts`: every place is inside the board and clear of routes, stations, pins and names. A press at both sides of the map means the same station before and after zooming, with and without the strip.
- `table-layout.test.ts`: both sides of 1358, 814, 1024, 720 and 560 px.
- `board.test.ts`, `board-ground.test.ts`, `board-names.test.ts`: contrast of every mark in the new colours, also while a route or the trips deck is picked and on the flat map, and all 100 numbers on the track.
- `score-edge.test.ts`: spaces and markers on both framed boards, with tied scores at the corners.
- The guide, steps 2 to 4: tick and keep trips with five seats, then zoom to a corner and back, draw an open card and a hidden one, and use "Skip to your moves". In both languages.
- `board-view.test.ts` also has the two trips from Vårväderstorget (t20 and t22) together at 375 px.
- `piles.test.ts`: one keyboard stop, the same names for a screen reader, and no double stops when zoomed in.
- `BoardMapTest`: the picture files, their sizes and contrast.
- `line-map` on the profile and the shared flight page look the same as before.
- In the browser at 1920, 1536, 1440, 1366, 1280, 1024, 768 and 375 px, two and five seats, day and evening, Swedish and English, keyboard only. Then the full test suite.

### Owner's words

- Owner, 2026-12-30: "Create a branch for issue #168 and start a review." → does it
- Owner, 2026-12-30: "use similar colors and styles" → does it

### Day one

| Action                                    | Frequency   | Source                      | Feature                            | Route                         | First build | Check                                                                     |
| ----------------------------------------- | ----------- | --------------------------- | ---------------------------------- | ----------------------------- | ----------- | ------------------------------------------------------------------------- |
| Look at the drawn table and say yes or no | Once        | "similar colors and styles" | The pictures of step 1             | Sent in the chat              | T81         | The pictures show every station, route, place and card at each size       |
| Open a match and see the bright map       | Every match | "similar colors and styles" | The new map and frame              | `/games/destination-goteborg` | T82         | At 1440 x 900 land is sand-coloured, and every route and name can be read |
| Draw a card from the board                | Every turn  | Rule 11                     | Card places                        | The same match                | T83         | At 1440 x 900 all seven places lie on the board and can be pressed        |
| Claim a route and see solid trams on it   | Most turns  | Rule 10                     | Placed trams with sides and shadow | The same match                | T84         | Every tram has a side and a shadow, with light from the top left          |

### Prior art & build-vs-reuse

- **Q1, what exists:** everything needed is in this repository: the map script, `CardPile`, `PlayingCard`, the score track, and the layout that Four Fevers got in T79.
- **Q2:** adapt the map script and the track, reuse `CardPile`, skip outside packages, since no new dependency is allowed without your yes.
- **Q3, the strongest case against:** the printed board has no cards on it, and cards on the board cost map size. That is decision 1.
- **Q4:** checks against our own code changed the plan: the contrast numbers kept the dark bed, and the measured free ground gave the strip and the places. External decision shifts: 0.
- **Q5:** no outside search was made.

### Alternatives

- **Cards beside the board everywhere:** larger map and cards, one layout less to build, true to the photos, but against rule 11. Decision 1.
- **Recolour only, same layout:** cheapest, but the map does not grow and the track stays hidden under 1435 px.
- **New, stronger route colours without a dark bed:** closer to the print, but nine colours cannot all reach 3:1 on sand, and the cards would have to change too.
- **Move stations to make room:** not needed, and it would undo T43.

### Trade-offs

- The night map from T28 and its lit windows go away.
- Where the cards lie on the board they are 69 px wide at 1440 x 900, not 96.
- At 1920 x 1080 and 1536 x 864 the map is drawn slightly smaller than today, because all of it shows without scrolling. Zoom still works.
- Many laptops have less than 814 px of height inside the browser. They get the cards beside the board.
- Sand under evening light is brighter than navy. The game no longer looks like night.

### What can't be undone

Nothing: this task adds a document and pictures of our own, and changes task texts. The pull request and the issue are public, so what is written there may have been read before a revert. The photos stay out of both.

### What's still uncertain

- The look in the evening, a picked route and closed routes. The pictures do not show them. T82 checks them.
- The whole map on a phone. With a full match it is crowded: trip pins and markers hide some short routes until the player zooms in. T84 looks at it.
- The start of a match. Five score markers on 0 also cover 1 and part of 2. T84 looks at it.
- If longer Swedish texts fit in the right column at 1358 x 814. Three trips and the guide fit in English in the trial.
- If a full board of solid trams runs smoothly on a slow phone. T84 measures it.

## Review record

- F1: fixed: the two decks have as many edges as fit, and the pictures show a full and a nearly empty pile at both sizes. After the pictures the decks were laid on their side, because upright piles showed too few edges
- F2: fixed: trips become rows on a scrolling slip when the column is too low, and a picture at 1358 x 814 with five seats and the guide is added
- F3: fixed: a choice shades this board by 25% instead of 50%, and the contrast is tested on the shaded colours
- F4: fixed: frame, board size and score track read one shared answer, with tests at both framed widths
- F5: fixed: only the piles in use carry the names that the guide, lamp and flying cards look for, with tests while zoomed in
- F6: fixed: the title is left out under scale 0.5, with a test for the two trips
