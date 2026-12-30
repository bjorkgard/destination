# Boards like the printed games, with everything on them in 3D

## ELI5

A board in Game Room should look like the printed board of its game, not like a dark, moody map.
The card piles lie on the board, in places printed for them, as on your photo. Today they lie beside it.
Everything that lies on a board is a solid thing: pieces, pawns, houses, markers and card piles. A pile with many cards is thick, and a pile with few is thin.
Your own cards stay in front of you, outside the board.
Four Fevers gets this first. Its land turns bright blue, its cities become coloured discs, and its tracks and card places are printed on the board.
The seats move to the right side. That is what makes the board larger: moving the piles alone would not do it.
Destination Göteborg gets the same treatment later, through new issues.
No rules of either game change, and no city or route moves.

## Before → after

| What                              | Today                                                                                 | After                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Rule for all games                | The game decides its board. Pieces are flat shapes, with an exception for Four Fevers | The printed board is the reference. All that lies on a board is 3D. Shared cards lie on the board when they fit |
| Four Fevers, land                 | Dark, tinted by the fever of each region                                              | Bright blue land on a deep blue sea with a fine grid                                                            |
| Four Fevers, an empty city        | A white dot                                                                           | A disc in the colour and with the symbol of its fever                                                           |
| Four Fevers, decks and used cards | Four flat boxes to the right of the board                                             | Four printed places on the board, with piles as thick as their number of cards                                  |
| Four Fevers, tracks and fevers    | Columns at the edges, and a panel to the right                                        | Printed on the board, with 3D markers and a vial for each cure                                                  |
| Four Fevers, map at 1440 x 900    | Scale 0.70                                                                            | Scale 0.79, 27% more area                                                                                       |
| Four Fevers, map at 1366 x 768    | Scale 0.56                                                                            | Scale 0.64, 35% more area                                                                                       |
| Destination Göteborg              | Night map, flat pieces, cards beside the board                                        | Five new tasks with issues. Nothing changes in this work                                                        |

## Why it matters

People who know the printed game find their way at once. A larger map with solid things on it is easier to read and feels like a game on a table. With the rule written down, the next game starts right.

## What caused this work

You saw the 3D objects of T62 on the board and wanted all boards that way. You also sent a photo of a printed board, with its places for cards.

## Big decisions

1. **How close to the printed board.** Pick: the same arrangement and the same kind of look, in our own drawing: blue land, thin routes, coloured city discs, framed card places, tracks on the board. Our own coasts, cities, routes, symbols, lettering and title stay, as you decided in T44. The other way is to copy the board closely. The harm: the board's art belongs to its publisher, and this repository and site are public. The photo itself is not added to the repository, and issues say "the printed board" without naming the game.
2. **The land is one blue, and the city discs carry the fever.** Pick: yes, as on the photo. Today the land's tint is the only thing that tells which fever an empty city has. The other way keeps four tints, which is what makes the map dark and mixed.
3. **The seats move from above the board to the right column.** Pick: yes. The height of the window limits the map, so without this it would not grow at all. The board then has the shape 3:2, as the printed one, and the column is 296 px wide at every size.
4. **Small windows keep the piles beside the map.** Pick: cards lie on the board when a card is at least 64 px wide there. This is about 1143 x 710 px and larger. On a phone a card on the board would be about 30 px wide: too small to read or press. Phones and tablets get the new map, discs and 3D pieces, and keep their row of numbers.
5. **How things become 3D.** Pick: pieces, markers and vials are pictures made in Blender beforehand, as in T62. Card piles are drawn by the page, because their thickness and text change. The other way is live 3D in the browser, which is heavier on phones and was turned down before.
6. **The board of Destination Göteborg needs its reference.** Nothing in the repository says which printed board you mean, so its first task waits for a photo from you, like the one for Four Fevers. Pick: create all its issues now, and mark the first as blocked until the photo is here.
7. **Destination Göteborg 2.0.0 (T35) waits for its new board.** Pick: yes. Otherwise it is released with a look you have already decided to replace. The other way is to release now and change the board after.
8. **A living board (optional, recommended off here).** You said effects are fine. Pick: add slow light on the sea and along routes to T65, which already holds the effects, rather than here.
9. **Bigger outcome (recommended off): one board kit for all games**, where a new game gives a picture, places for cards and tracks, and gets piles, markers and layout for free. It takes a shared board component that both games move to. Worth deciding when Destination Göteborg has its new board and we know what the two really share.

## Implementation plan

The rules, the design manual and the map contradict what you now want, so they change first. The one idea: the board is a printed sheet of 1350 x 900 units, 75 more on each side than today, and everything shared lies on it. Added are one shared component for a pile of cards, a redrawn map, printed places and a few new Blender pictures. The separate panels for fevers and decks are no longer shown on large screens, and the four land tints can be deleted. The engine, database, routes, saved matches and dependencies do not change.

### Part 1: rules, tasks and issues (one pull request, documents only)

**T78 Boards follow the printed game.** Files:

- `.ai/rules/design-quality.md`: three new rules.
    1. The printed board of the game is the reference for its layout, colours and feel. Effects may bring it to life. Rule 7 (original art only) still holds: arrange and colour like it, never trace or copy.
    2. Everything that lies on a board is 3D: a body, a side, light from the top left and a shadow. That covers pieces, pawns, buildings, markers and cards. What is printed on the board, such as routes, names, tracks and card places, is flat.
    3. Cards that all players share lie on the board, in printed places, when a card is at least 64 px wide there. Piles show their thickness. Hands stay outside the board. The room this frees goes to the board.
- `docs/design/design-language.md`: section 2 (pieces), 7 (the wide game layout), 9 (`CardPile`), 10 ("Pieces are flat shapes" goes, and what replaces it), 12 (the board follows its printed game), 15 (a printed glow round a city or a frame is allowed on a board), 17 (these decisions, and the T62 exception becomes the rule).
- `.ai/rules/game-modules.md` and `docs/adding-a-game.md`: a new game starts from its printed board, as a photo that is never committed. A game without a printed edition starts from a sketch of its own.
- `TODOS.md`: the tasks below, and changes to those they touch. One GitHub issue for each, with labels and "blocked by" links.

| Task | What                                                                                                                     | Blocked by                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| T78  | Boards follow the printed game: the rules and the design manual                                                          | -                               |
| T79  | Four Fevers: a board like the printed one, with cards on it                                                              | T78                             |
| T80  | Four Fevers: 3D markers and cure vials                                                                                   | T79                             |
| T81  | Destination Göteborg: plan the new board and table from the printed one                                                  | T78, and your photo (`blocked`) |
| T82  | Destination Göteborg: draw the new board                                                                                 | T81                             |
| T83  | Destination Göteborg: cards on the board, in 3D piles                                                                    | T79, T82                        |
| T84  | Destination Göteborg: everything on the board in 3D: placed pieces, stations, owner markers, score markers and trip pins | T82                             |
| T85  | Destination Göteborg: new pictures of the board on the start page                                                        | T82, T84                        |

T82 to T84 each replace the README picture of a match if it no longer shows the real board, as `documentation.md` asks.

Changed tasks:

- T35 is also blocked by T83, T84 and T85 (decision 7).
- T77, the release of Four Fevers, is also blocked by T80.
- T63 is also blocked by T79. It keeps the card art, portraits and symbols, and takes its layout from T79.
- T64: vehicles are 3D objects. T65: slow light on the sea and routes as an option. T74 and T75: use the new board and the new rules.

### Part 2: the new board of Four Fevers (T79, a second pull request)

Step 1 ends with a stop for your eyes. Page code starts after your yes.

1. **A picture of the whole board**, at 1440 x 900 and 375 x 812, by day and in the evening, with a busy match on it. `resources/art/four-fevers/map.py` draws it.
    - Land in one blue with a light coast line, deep blue sea with a fine grid, and a printed frame. The compass and ships give way where a place needs the room.
    - Places, in board units. The new left edge is -75 and the right edge 1275. Calculated against all 90 links, full cities with an estimated name width, and the six names at the edges, at the smallest scale that has places (0.59). The numbers after the size are the room in units to the nearest route, full city and edge name:

    | Place                                                       | From x, y | Size      | Route | City | Edge name |
    | ----------------------------------------------------------- | --------- | --------- | ----- | ---- | --------- |
    | Infection deck and used cards, lying down                   | 915, 6    | 328 x 110 | 135   | 60   | 145       |
    | Infection rate, seven circles                               | 910, 119  | 300 x 74  | 62    | 5    | 68        |
    | Player deck and used cards, lying down, one above the other | 1110, 350 | 154 x 234 | 65    | 23   | 26        |
    | Outbreaks, two columns                                      | -67, 383  | 150 x 240 | 19    | 56   | 9         |
    | The four fevers with their vials                            | 48, 740   | 152 x 152 | 95    | 35   | 27        |
    - Every place is at least 44 px high and wide there, so a finger can hit it. The name "Anchorage ›" moves under its line to make room for the player piles.
    - The infection rate is tight. If real text widths do not fit, that track goes back to the row of numbers in small windows, before any city moves.
    - The script refuses to draw if a place comes within 16 units of a route or touches a full city, its name or an edge name, with real text widths in both languages.

2. **The map in the page.** `lib/map-view.ts` gets the new size and edges. `world-ground.tsx` drops the tints. `world-map.tsx` draws city discs, and routes over the edge reach the new edge. Cities keep their coordinates. One shared left edge is used for drawing, for turning a press into a place on the map, and for centring the zoom in `use-map-view.ts`, which all assume 0 today. Under 1143 x 710 px the page shows the middle 1200 units, so a phone's map is no smaller than today.
3. **Card piles.** `resources/js/components/table/card-pile.tsx`: a top card on visible edges. One edge for each four cards, at least one and at most 14, so 48 cards are clearly thicker than 10. Used cards lie slightly turned, with the top one face up. An empty place shows its printed frame. The number of cards stays as text. Shown on `/dev/table`.
4. **The layout.** `components/table.tsx`, `state-of-world.tsx`, `seats.tsx` and the size rules in `app.css`: seats two by two in the right column, then checklist, actions and tools. Decks, tracks and fevers are real buttons on the board that open the same sheets as today. The keyboard order and screen reader names stay. In Close view, where the places can scroll out of sight, today's compact row of numbers lies over the top edge of the board, and the places on the board are then only pictures, so nothing is reached twice.
5. **What follows the size and the colours.** The files get names without a width, `map-small` and `map-large`, changed together in `map.py`, `MapPictureController.php`, `routes.php` and the page. `objects.py` reads the four land tints and samples the old map in its contrast check, so it gets the new blue, the discs and the moved edge. That check runs on today's pieces before the blue is accepted.
6. **Documents.** `table-design.md` sections 1 to 6, 9 to 11 and 15, `SOURCES.md`, `CHANGELOG.md`, version 1.12.0 and the saved page answer.

**T80** then models the outbreak marker, the infection rate marker and four vials, empty and filled, and adds them to `objects.*`. Until then a flat stand-in marks the place, as T62 does when a picture is missing.

### What can fail

| Failure                                   | What happens                                                                                                                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The map picture is slow or missing        | Flat land, sea, frames and places are drawn by the page. The match can be played                                                                                                                           |
| Bright land hides routes, names or pieces | `map.py` measures contrast and stops: 3:1 for routes and discs, 4.5:1 for names. The land gets darker, not the limit lower. Glass is closest to the land in colour, so its disc and pieces get a dark edge |
| A picked city lies under a slip or a pile | A slip never lies on the board on wide screens. Places are clear of every city                                                                                                                             |
| A press lands between a pile and a city   | The place is a button and wins inside its frame. Outside it the 22 px rule holds. No city is within 22 px of a place at the smallest size                                                                  |
| More contrast or forced colours           | No picture. Frames, discs and numbers are drawn with system colours, as today                                                                                                                              |
| 200% text or a very low window            | The actions move behind the "Actions" button, as today                                                                                                                                                     |

### Tests

- `map-view.test.ts`: every place is inside the board, clear of routes, full cities and names in both languages. The cropped view shows all cities.
- `card-pile.test.ts`: edges for 0, 1, 4, 5, 48 and 100 cards, and an empty place.
- `world-map.test.ts` and `state-of-world.test.ts`: the disc shows the fever of its region in that match, each place opens its sheet, the numbers have names for a screen reader, and small layouts keep the row.
- `DesignTokensTest`: the new colours.
- A press on a city at both sides of the map means that city, before and after zooming, cropping and resizing. A press on each of the six edge names means its city, at 1366 x 768 and 1280 x 720.
- Close view: zoom to a corner, open a sheet from the row of numbers, go back to the whole map. Each number is one stop for the keyboard.
- `MapPictureTest`: a match opens with only the new files installed.
- In the browser at 1920, 1440, 1366, 1280, 1024, 768 and 375 px, with one to four seats, day and evening, Swedish and English, keyboard only.
- The full test suite before the pull request.

### Day one

| Action                                      | Frequency           | Source                                          | Feature                  | Route                | First build | Check                                                               |
| ------------------------------------------- | ------------------- | ----------------------------------------------- | ------------------------ | -------------------- | ----------- | ------------------------------------------------------------------- |
| Look at the drawn board and say yes or no   | Once                | Decision 1                                      | The picture of step 1    | Sent in the chat     | T79, step 1 | The picture shows every place, city and route                       |
| Open a match and see the cards on the board | Every match         | "cards shall be placed on the board"            | Printed places and piles | `/games/four-fevers` | T79         | At 1440 x 900 the four piles lie on the board and open their sheets |
| See that a pile gets thinner                | Every turn          | "see that there are cards on top of each other" | `CardPile`               | The same match       | T79         | A pile of 48 is clearly thicker than one of 10                      |
| Find a cure and see its vial fill           | A few times a match | "all objects on the board to be in 3D"          | Cure vials               | The same match       | T80         | The vial of the cured fever is filled                               |

### Prior art & build-vs-reuse

- **Q1, what exists:** `PlayingCard`, `CardPlace` and `CardBack` in this repository, a one-edge `Deck` in Destination Göteborg, and the Blender and map scripts from T61 and T62. Outside: React packages for card stacks, found in one search and not opened.
- **Q2:** adapt our own cards and `Deck` into `CardPile`, reuse the scripts, skip the packages. They look like galleries, and a pile is a few lines of CSS.
- **Q3, the strongest case against:** a place on the board is smaller than a panel beside it. That is why small windows and Close view keep the row of numbers.
- **Q4:** the search changed nothing. Checks against our own code changed the places, the player piles and the file names.
- **Q5:** one search, no source opened, and it was done after the other model had read the plan. Another pass would not change the choice, because no new dependency is allowed without your yes.

### Alternatives

- **Only move the piles, keep the seats above.** Less work, but the map does not grow at all, because the height limits it.
- **Keep the dark map and only add places.** Cheapest, but it is the mood you want to leave.
- **Shared board kit first.** Slower, and it guesses what Destination Göteborg needs before its reference is here.
- **Copy the printed board's cities and routes.** Closest, but undoes T44 and brings the rights problem.

### Trade-offs

- The map drawn in T61 is replaced a day after it was merged. Its script, coasts and checks are used again.
- Seats in the column are narrower: about 143 px each with four players.
- At 1280 x 720 with three or four seats the six actions do not fit, and open with the "Actions" button. The same happens in low windows today.
- At 1024 x 768 the piles stay beside the map.
- Destination Göteborg stays in beta longer.

### What can't be undone

The issues are public and send notifications. They can be closed or edited, but the first text may have been read. Everything else is code, pictures and documents that a revert brings back. No match, account or rule is touched.

### What's still uncertain

- Which printed board Destination Göteborg should follow, and if it has places for cards at all. Your photo settles it.
- The exact blue. Your eyes on step 1 settle it, inside the contrast limits.
- The places are calculated with estimated name widths, and not yet seen. Step 1 checks both.
- No real phone was used in T62, and none is planned here. Your own check before release stands.

## Review record

- F1: fixed: the map files get names without a width, changed together in the script, server and page, with a test
- F2: fixed: all places are recalculated against the six edge names, and each edge name gets a press test
- F3: fixed: Close view keeps the compact row of numbers in sight, without double keyboard stops
- F4: fixed: `objects.py` is updated in T79 and checks today's pieces against the new board before the blue is accepted
- F5: fixed: one shared left edge for drawing, presses and zoom, with press tests on both sides
- F6: fixed: every place is at least 44 px at the smallest scale that has places, and the row of numbers is the way out if real text does not fit
- F7: fixed: T80 blocks the release of Four Fevers, T77
- F8: fixed: a game without a printed edition starts from a sketch of its own
