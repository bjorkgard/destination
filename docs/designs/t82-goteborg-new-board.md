# Destination Göteborg gets its new board

## ELI5

The dark night map in the match becomes the bright, printed-looking map that you approved in T81.
Land is sand-coloured, the sea is pale blue, and the ink is brown.
A small script draws the map as a picture. We change that script and run it again.
Every route keeps its colour and its place, and still lies on a dark strip, so it stands out on the pale map.
Many marks on the board are white today and would vanish on sand. They get a dark line round them or turn dark.
On wide windows a frame of tram rail goes round the map, with all 100 numbers of the score track.
Cards, decks and seats stay where they are now. T83 moves them.
Trams, stations and markers stay flat. T84 makes them solid.
No rule, route, trip, station or saved match changes.

## Before → after

| What                       | Today                                           | After                                                                                             |
| -------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Map                        | Navy night map with lit houses, darkened by 30% | Sand, pale blue sea, brown ink, a few faint sepia drawings with a crane among them. No dark layer |
| Strip under a route        | Navy                                            | Brown-black, same size                                                                            |
| Stations and names         | White rings, white text with a navy edge        | Flat copper buttons with a dark ring, brown-black text with a pale edge                           |
| Score track (from 1435 px) | Thin lines, every fifth number                  | Blue discs with white numbers on tram rail, all 100 numbers                                       |
| Name of the game           | A sign in the lower right corner of the picture | A printed sign at the upper left, drawn by the page                                               |
| Points for each length     | On the slip and in the rules                    | Also a small printed table on the sea, close up                                                   |
| Round the map              | Navy                                            | The wooden table, as in the approved pictures                                                     |
| While you choose           | The board is shaded by 50%                      | Shaded by 25%, so that routes and names can still be read                                         |

## Why it matters

A person who knows the printed game recognises the table at once, and a pale map is easier to read by day. T83 (cards on the board), T84 (solid pieces) and T85 (the start page) all wait for this board, and so does the release (T35).

## What caused this work

Issue #169 is T82 in `TODOS.md`. Its blocker, T81, was approved and merged on 2026-12-30. That plan, `t81-destination-board-plan.md`, settles the look, the colours and the places. This plan only settles how to build it, and what the T81 plan did not see.

## Big decisions

1. **The coast line fades beside routes, unlike in the approved picture.** Pick: yes. In the trial picture the dark coast runs right beside the dark strips, and 25 of the 86 routes then have places where the strip and the map cannot be told apart (1.13:1 at worst, 3:1 is needed). The script already has a mask that fades drawn lines near routes and names. Keeping it means every pixel can still be checked. The other way is to keep the coast whole and accept those spots.
2. **Area names (HISINGEN, Göta älv) are darker than in the approved picture.** Pick: `#33241a`, as the station names. The approved brown `#5a3d26` is fine in normal light, but while you choose and the board is shaded it falls to about 3 to 3.7, and text needs 4.5.
3. **The new colours belong to this board only.** Pick: a new class on the board, `goteborg-board`. The profile's map, the shared flight page and the card backs keep the old class and look the same. The T81 plan listed the card backs and `your-flight.tsx` here, but with an own class they need no change. T83 gives the backs their new colours.
4. **The strip of land on the right waits for T83.** Pick: yes. The picture stays 1200 x 800 now. The lake, the compass, the sign and the points table get their final places at once, so that nothing on the map jumps in T83.
5. **All letters on the board are 16 units, not 12.5 to 15.5.** Pick: yes, for the score track, the points table and the four district names, which are 14 today. The design manual allows no text under 12 px on the screen, and at 1440 x 900 those would be 9.5 to 11.7 px. Measured: all seven area names are still clear of routes, stations and other names. The sign is artwork and exempt.
6. **Bigger outcome (recommended off): none beyond the shared board kit of the T81 plan.** Decide that one after T83, when we can see what the two games really share.

## Implementation plan

The board draws white and pale marks on navy, so a pale map breaks everything that lies directly on it. The one idea is to keep the dark strip under every route: then route and player colours stay, and only what touches the map needs new ink. Added are a new drawing in `board.py`, one block of colours in `app.css`, a printed frame, a sign and a points table. The night scenery, the 30% dark layer and the sign in the picture are deleted. The engine, database, map data, routes, translations and dependencies do not change.

### What the code says

Checked against `6a37c16`:

- `board-shapes.tsx` is a shared file, but of its parts only `StationName` is used outside this board (`line-map.tsx`). All others may change directly.
- `useFrame()` already answers "frame or no frame" for the board, the taps and the score track. T82 needs no new layout code. T83 adds the third answer.
- `DesignTokensTest` measures every board's text against every `--color-board-*` colour and navy. With dark ink on a pale board that is wrong, so a board that sets its own ground must be measured on that ground.
- `BoardMapTest` and `board.py` compare each route colour with the lightest pixel near it. On a pale map they must compare the strip with every pixel beside it, and each colour with the strip.
- `resources/art/landing/board.py` is imported for its drawing helpers and also draws the start page. It is not changed.

### Steps

**1. The picture.** `resources/art/destination-goteborg/board.py`:

- New colours, relief, sea, broken district borders and coast from the approved trial, which lies outside git in `.claude/scratch/t81-board-plan/map.py`. Its numbers move into the real script. Nothing imports the trial.
- Scenery is a few hills, boats, a ferry, the bridge, trams, a lighthouse and a crane, in sepia at about 60%. Houses, woods, lamps and glow are deleted with their code.
- The crane is new: the trial has it at size 0. It gets a free place by the harbour. `Ground.claim` stops the script if it touches a route, station, pin or name.
- `Ground.claim` also keeps the sign (10, 68 to 222, 200; the plate itself ends at 174), the points table (6, 248 to 152, 400) and the compass (22, 410 to 122, 530) free. The lake is flatter.
- The masks that fade lines near routes and station names stay, and cover the area names too.
- The check becomes: the strip has at least 3.04:1 to every pixel from its edge to 16 units from the line, each route colour at least 3:1 to the strip, and names and area names at least 4.5:1 to the ground under them, both in normal light and shaded by 25%. As today, nothing is written unless all four files pass.
- `map-with-routes.png` is drawn with the new marks. The four files keep their names, sizes and byte limits.

**2. The colours.** `resources/css/app.css` gets one block, `.goteborg-board`, with these values, the same by day and in the evening: land `#e6d2a8`, sea `#bccfda`, strip `#2a2320`, ink `#33241a`, pale edge of names `#f3e6c8`, copper `#b5541c`, disc `#1f4f6b`, a park colour, a shade of 25%, and no light or shade from the lamp on the map. None of the names starts with `--color-board-`, except the two that every board must set. The global `--color-board-land` and `--color-board-park` are deleted.

**3. The ground.** `board-ground.tsx`: the flat map gets a sea of its own, since the surface behind it is now the wooden table. The 30% layer goes. The frame is rail and sleepers of our own, with copper corners. The sign and the points table are drawn here, hidden from screen readers. The table reads the points from the match's rules, and its heading uses "Points", which is translated already. The sign shows from scale 0.5, the points table in the detail view.

**4. The marks.** In `board-shapes.tsx`, `score-edge.tsx` and `board.tsx`:

| Mark                                                           | New look                                                                                                      |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Strip of a route                                               | `#2a2320`                                                                                                     |
| Line round a route you can claim, whole map                    | White with a dark line outside. All dark lines go under all white ones, or one would cover a parallel route's |
| Picked route, last move                                        | The same dark line outside the white one, whole and dashed                                                    |
| Closed route                                                   | Dashed in ink                                                                                                 |
| Trip line, and the line from a pin that moved to its station   | Sky blue on a dark line                                                                                       |
| Station, picked station                                        | Copper with a dark ring, and a sky ring with a dark edge                                                      |
| Station names                                                  | `on-board` ink with a pale edge from the block. Without the block they fall back to white and navy            |
| Area names                                                     | Ink with the same pale edge, 16 units. A trip line can pass right under them                                  |
| Score track                                                    | A disc and a white number of 16 units on all 100 spaces                                                       |
| Focus line of the map, dashed pointer of the guide, scrollbars | Dark, or white with a dark line. Pale scrollbars                                                              |

`edge-marker.tsx` already has a dark edge round its white arrow. It is only looked at.

**5. Documents.** `table-design.md` of the game (sections 3, 6, 7 and 8), the lines about this board in `design-language.md` (sections 3, 4 and 12), `SOURCES.md` with the new sums and contrast, and `docs/images/match.webp` with its alt text in `README.md`. The game goes from 1.17.2 to 1.18.0 with a changelog entry. T82 is ticked in `TODOS.md`, and the pull request closes #169.

### What can fail

| Failure                                                | What happens                                                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| The picture is slow or missing                         | The flat sand and sea show, with the frame, all routes and names. The match can be played       |
| A white mark is forgotten                              | A test lists every mark on the map with its colour and contrast                                 |
| The drawing gets in the way of a route or a name       | `board.py` stops and writes nothing                                                             |
| The paper texture makes the files too large            | `board.py` stops at the limit. Then the texture is made calmer, and the limit stays             |
| The profile's map changes by mistake                   | A test holds its station names white on navy                                                    |
| More contrast, or forced colours                       | No picture. The drawing keeps its own colours on the flat map, as the board of Four Fevers does |
| The board buttons lie on the sign in a narrow window   | Looked at from 1024 px. If they touch, the sign is left out in that view                        |
| Placed pieces of others become louder than free routes | Looked at with a full match of five. Then those pieces are dimmed more, never the routes        |

### Tests

Written first, and red before the change where they concern behaviour:

- `BoardMapTest`: sizes and bytes as today. The strip against every pixel beside all 86 routes. Station names and the 7 area names against their pale edge, and the area names also against every pixel under them, in normal light and shaded. `board-names.test.ts` runs with the larger district names.
- `DesignTokensTest`: a board with its own ground is measured on it. All ten route colours on the strip, in normal light and at 25% shade. The other boards are measured as before.
- `board-routes.test.ts`: every line round a route has a dark line outside, and no dark line covers the white line of a parallel route. Closed routes, trip lines and the line from a moved pin (t09, t14 and t18 together at Lindholmen) are not pale on sand or sea. With t20 and t22 at Vårväderstorget no pin touches the sign at scale 0.5 or 0.6, and with t22 LUNDBY keeps its pale edge over the trip line.
- `score-edge.test.ts`: 100 numbers. `board-ground.test.ts`: the flat sea, no dark layer, the sign on both sides of scale 0.5, the points table on both sides of 0.75 with the rules' numbers.
- `board.test.ts`: the board has the new class and the card backs do not. A test of `line-map.tsx` holds its names white.
- `php artisan games:check-versions`, `graphify update .`, Pint, the linters, and then the full suite once.

In the browser at 375, 768, 1024, 1280, 1366, 1440 and 1920 px: day and evening, Swedish and English, two and five seats, a full match, a picked route, a closed route, the trips deck picked, keyboard only, more contrast, forced colours and less motion. Pictures before and after of the profile and the shared flight page must match.

### How it is built

In the worktree `.claude/worktrees/goteborg-new-board`, on the branch `feat/goteborg-new-board` from `origin/main`. It needs its own `vendor`, `node_modules`, `.env` and database, so that the unfinished work on Four Fevers (T57) is not touched. The font that `board.py` needs is copied from the main folder. It is not in git.

1. One developer does step 1 and stops with the picture. You see it before the rest is built.
2. The same developer does steps 2 to 5.
3. A reviewer and a refuter check it, each on their own.

T57 also changes `lang/sv.json` and shared files, but none that this plan changes.

### Owner's words

- Owner, 2026-12-30: "Create a branch for issue #169 and start a review." → does it

### Day one

| Action                                  | Frequency    | Source                                                               | Feature                        | Route                                    | First build | Check                                                             |
| --------------------------------------- | ------------ | -------------------------------------------------------------------- | ------------------------------ | ---------------------------------------- | ----------- | ----------------------------------------------------------------- |
| Look at the drawn map and say yes or no | Once         | T81 plan, approved 2026-12-30                                        | The picture from `board.py`    | Sent in the chat                         | Step 1      | Every route and name can be read on the picture with routes on it |
| Open a match and see the bright map     | Every match  | T82 in `TODOS.md`: "Sand-coloured land, pale blue sea and brown ink" | The new map and marks          | A match of `/games/destination-goteborg` | T82         | Every route, station and name can be read at 375, 768 and 1440 px |
| Read the scores on the track            | Every turn   | T82 in `TODOS.md`: all 100 numbers                                   | The frame of tram rail         | The same match, from 1435 px             | T82         | All 100 numbers show at 1440 x 900, at least 12 px high letters   |
| Pick a route and claim it               | Most turns   | T82 in `TODOS.md`: contrast is checked                               | Dark lines round white marks   | The same match                           | T82         | The picked route is found at once, by day and in the evening      |
| Open a profile and see the old dark map | Now and then | T82 in `TODOS.md`: the profile's map looks the same as before        | The colour class for the board | The player's profile                     | T82         | A picture before and one after are the same                       |

### Prior art & build-vs-reuse

- **Q1, what exists:** the map script with its checks, the approved trial, `ScoreEdge`, `BoardGround`, and the class for its own board that Four Fevers has.
- **Q2:** adapt all of them. No outside package is considered, since dependencies may not change without your yes.
- **Q3, the strongest case against:** the dark strips make the map heavier than the printed one. Without them no route colour reaches 3:1 on sand.
- **Q4:** measuring the trial changed two things: the coast fades beside routes, and the area names are darker. External decision shifts: 0.
- **Q5:** no outside search was made.

### Alternatives

- **Change the shared colours instead of a class for the board:** less code, but the profile's map, the shared flight page and the card backs would change too.
- **Recolour the night map and keep houses and woods:** less drawing work, but it is not the picture you approved, and the scenery competes with the routes.
- **Draw the frame, the sign and the points table into the picture:** fewer elements on the page, but the text could not be translated, would be blurred when zoomed, and would be missing with more contrast.
- **Build T82 and T83 together:** the board would change once instead of twice for beta testers, but in one very large pull request.

### Trade-offs

- The night map from T28 and its lit windows go away.
- Until T83 and T84, a pale board lies beside navy card backs, with flat stations and trams on it. Only beta testers see that.
- The start page shows a piece of the old board until T85.
- The map is brighter in the evening than the rest of the table.
- A choice shades this board less than other tables, so the lamp's effect is weaker.

### What can't be undone

Nothing: a revert brings back the old pictures and colours, and no saved match or data changes. The pull request is public, so what is written there may have been read before a revert.

### What's still uncertain

- If the picture still looks as good with the coast faded beside routes. You see it after step 1.
- If the paper texture fits in 150 kB and 350 kB. The trial was never encoded with those limits.
- The look in the evening, of a picked route and of closed routes. No trial picture shows them.
- The best place for the crane.

## Review record

- F1: fixed: the line from a moved pin to its station gets a dark line too, with a test at Lindholmen
- F2: fixed: area names get the same pale edge as station names. Measured: the line of t22 passes 0.6 units from the middle of LUNDBY
- F3: kept: the pin does not reach the sign. At scale 0.6 the pin starts at 116.2 px from the top and the plate ends at 104.4 px, and at 0.5 it is 91.5 against 87. A test now holds both
- F4: fixed: district names are 16 units, and measured clear of everything
