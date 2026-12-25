# Illustrated board map of Göteborg

Task T28, issue [#29](https://github.com/bjorkgard/destination/issues/29). Branch `feat/illustrated-board-map`.

## ELI5

The map in the game is a few flat, dark shapes today. It should look like the board of a real board game.

We draw a proper map: the river and the harbour, islands, hills, woods, small houses, Älvsborgsbron, boats, a compass rose and a sign with the game's name. It has paper grain and a printed edge.

It is a map of Göteborg at night, in the dark blue that the game already has. The pale map on the start page is lovely, but the yellow tram line almost disappears on it.

A script makes the picture from the game's own map data, so stations and shores always fit. The routes, stations and names are drawn on top, as they are today.

If the picture is slow or fails, you see today's flat map, and the game works. No rules change, and only people with beta access see it.

## Before → after

|                   | Before                      | After                                                                                     |
| ----------------- | --------------------------- | ----------------------------------------------------------------------------------------- |
| Ground            | Flat land and two parks     | An illustrated night map with paper grain. The flat map stays under it as the fallback    |
| Places            | "HISINGEN" and "Göta älv"   | Up to nine names, lettered as on a printed board                                          |
| Decoration        | None                        | Compass rose, sign with the game's name, bridge, boats, houses, trees and hills           |
| Edge              | None                        | A plain printed frame in windows from 1435 px wide                                        |
| Route readability | Never measured on the board | Every route colour has at least 3:1 against the map along its own line, checked by a test |
| Game version      | 1.7.0                       | 1.8.0                                                                                     |

## Why it matters

The board is most of what a player looks at. T29 (routes) and through it T30 (pieces), T33 (game screen) and T34 (effects) wait for this ground.

## What caused this work

T28 is next in `TODOS.md`. Its only blocker, T27 (the table design), is done and merged.

## Big decisions

1. **A night map in navy, not the pale paper map from the start page.** Pick: navy. `docs/design/design-language.md` section 12 already says that the game keeps `#0d1a33`. Calculated on the pale land `#f1e4c6`, the line colours reach only 1.26 (taxi) to 2.62, and line 1 reaches 1.41; the limit is 3. On the navy land they have 4.24 or more. Cost: the board on the start page and the board in the game look like day and night versions of each other, not the same print.
2. **A script draws the picture from our map data, not an image generator.** Pick: the script. `resources/art/landing/board.py` already does this for the start page, and `SOURCES.md` beside it says that map data is not given to a generator. A generator also cannot be trusted to put 34 stations on the right shore.
3. **A plain frame now, the score spaces in T33.** Pick: yes. The table design gives T28 the edge, and T33 the score track with its markers. A track with numbers and no markers would look broken until then.
4. **Bigger outcome (recommended off): a living board, where water glitters, boats move, windows light up and the map follows the real hour in Göteborg.** It would be the thing people show their friends. It takes a layer of moving pieces, a speed budget for phones and a set of pictures for each time of day. It fits T34 (effects) better, and this plan does not stand in its way.

## Implementation plan

The problem: the ground is flat and looks like a diagram. The one idea: render an illustrated picture once, offline, from the same coordinates as the game, and lay it between the flat map and the routes. Added: one art script with its source list, four picture files, one small component, one test file. Little can be deleted: `LAND` and `PARKS` in `resources/js/lib/land.ts` stay, because the art script, the start page's print and the shore tests read them, and because they are the fallback.

### Owner's words

- Nathanael, 2026-12-25 09:31Z: "Create a branch for issue #29" → does it

### Day one

The first build is this branch, run locally. After the merge and a deploy it is on the site, for people with beta access.

| Action                               | Frequency   | Source        | Feature                         | Route                                                   | First build | Check                                                                                |
| ------------------------------------ | ----------- | ------------- | ------------------------------- | ------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| Open a match and see the whole board | Every match | owner words 1 | Illustrated map                 | `/games/destination-goteborg`, then a game against bots | This branch | Water, land, compass and sign are drawn, and every station stands on the right shore |
| Find a free route by its colour      | Every turn  | owner words 1 | Contrast on the map             | The same match                                          | This branch | All ten route colours stand out from the ground at normal zoom                       |
| Zoom in and pan around the city      | Every turn  | owner words 1 | Sharp picture and area names    | The zoom buttons on the board                           | This branch | The map stays sharp at 1.0, and the names touch no route or station                  |
| Tap a route or a station             | Every turn  | owner words 1 | Taps with and without the frame | The same match, in a window over and under 1435 px      | This branch | The route that was tapped opens                                                      |
| Play on a phone                      | Often       | owner words 1 | The small picture               | The same match at 360 x 640                             | This branch | The overview is calm, a tap zooms in, and scrolling is smooth                        |

### Files

| File                                                                        | Change                                                                |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `resources/art/destination-goteborg/board.py`                               | New. Draws, encodes and measures the map                              |
| `resources/art/destination-goteborg/SOURCES.md`                             | New. Inputs, licences and how to run it                               |
| `resources/js/games/destination-goteborg/board-{1200,2400}.{avif,webp}`     | New. The map, 1200 x 800 and 2400 x 1600, beside the lid pictures     |
| `resources/js/games/destination-goteborg/components/game/board-ground.tsx`  | New. Flat map, picture and frame                                      |
| `resources/js/games/destination-goteborg/components/game/board.tsx`         | Uses it, and takes the frame into its sizes                           |
| `resources/js/components/game/board-shapes.tsx`                             | `AreaLabels` gets the new names                                       |
| `resources/js/lib/game.test.ts` or a sibling                                | Tests for the frame's coordinates and the names                       |
| `tests/Feature/Games/DestinationGoteborg/BoardMapTest.php`                  | New. Sizes, bytes and contrast                                        |
| Manifest, `CHANGELOG.md`, `TODOS.md`, `docs/images/match.webp`, `README.md` | Version 1.8.0, T28 ticked, a new picture of a match with its alt text |

### Steps

1. **The script.** Import what `resources/art/landing/board.py` has (`read_shapes`, `hand_drawn`, `house`, `tree`, `bridge`, the boats, `is_inside`, `render`) and give it night colours. Where a function has a fixed pale colour, give it a parameter whose default is today's value, so that the start page's print does not change. Run the old script before and after and compare the files.
2. **What it draws,** from the bottom: water with depth and small waves; land; hills as soft shaded rises; Slottsskogen and Delsjön; houses and trees; a few small islets in the archipelago; the harbour basin, Älvsborgsbron and boats; compass rose in the open sea at the left; the sign "Destination Göteborg" in the empty lower right corner. Paper grain comes from the existing tile in `public/materials/`, because the design language forbids SVG noise as a texture. Light falls from the top left.
3. **Calm ground.** Nothing detailed stands within 15 units of a route or 22 of a station, the distances the old script uses, nor under a station name or a pin. The script also stops if the drawn shore has moved over a ferry route or under a land route, because its curves leave the straight lines that `land.test.ts` checks.
4. **Encode** as AVIF and WebP with the tools the other art scripts use. Limits, to be confirmed by looking: 150 KB for 1200 AVIF, 350 KB for 2400 AVIF, 25% more for WebP. The script decodes every file and measures it before it is moved into place.
5. **On the board.** A wrapper holds the flat map, a `<picture>` over it and today's SVG with routes on top. `sizes` is the shown width, so a phone in the overview loads the small file and a zoomed screen the large one. The picture is decorative for screen readers, takes no taps, and is hidden in forced colours and when the player asks for more contrast.
6. **Names** stay live text, so they are sharp at every zoom: HISINGEN, LUNDBY, MAJORNA, ÖRGRYTE, VÄSTRA FRÖLUNDA, SÖDRA SKÄRGÅRDEN, Göta älv, Slottsskogen, Delsjön. They are hidden in the overview, as today. A name that finds no free place is left out. The owner checks that each stands in the right part of town.
7. **The frame** is 28 units on each side, drawn in SVG with `board-line`, only from 1435 px. It makes the board 1256 x 856 units, so taps, centring, "Show whole map" and zoom add the offset. Station coordinates do not change.
8. **Finish.** Version, changelog, documents, new match picture, `graphify update .`, Pint and the test suites.

### What can fail

| Failure                                    | What happens                                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| The picture is slow or does not load       | The flat map shows. Nothing moves when the picture arrives                                            |
| A route colour drowns in the drawing       | The script stops, and the test fails                                                                  |
| The frame shifts taps by 28 units          | A test turns a tap back into board units with and without the frame                                   |
| The map data changes later                 | `SOURCES.md` keeps the SHA-256 of the inputs, and the test fails until the map is redrawn             |
| The large picture is heavy on an old phone | About 15 MB decoded at 2400 px. No 3600 px file is made. Scrolling is checked in a phone-sized window |

### Tests

- **Contrast, Pest:** reads the WebP, since the local PHP cannot decode AVIF. For each of the 86 routes it takes the pixels within 16 units of the line and requires 3:1 between the lightest one and the route's own colour. The strictest colour is line 5, which allows a ground with a luminance of at most 0.056. White names need 4.5 where they stand. The script makes the same check on the AVIF.
- **Files, Pest:** the four files exist with the right size, bytes and no metadata, and the SHA-256 of `goteborg.json` and `land.ts` are the ones the map was drawn from.
- **Board, JavaScript:** tap to board units with and without the frame; no area name touches a route, a station or a station name. `land.test.ts` stays unchanged.
- **By eye:** 360 x 640, 768 x 1024, 1280 x 800 and 1440 x 900, in the overview, the detail view and at 1.5 zoom, with free and claimed routes, and with the picture blocked.

### Prior art & build-vs-reuse

- **Q1, what exists:** `board.py` draws a full board from the same data; `make.py` and `encode.py` encode and measure; `lid-files.ts` shows how a game's pictures live in its module; `MaterialTilesTest.php` measures WebP pixels.
- **Q2, use of it:** adapt `board.py`, reuse the paper tile, the encoders and the test pattern. Nothing new is installed. Our own drawing; map data under ODbL and already credited in both credits files.
- **Q3, strongest evidence against:** the pale print already looks finished, and copying it would be less work. The contrast numbers in decision 1 rule it out.
- **Q4, what the research changed:** the plan was first a new drawing; it became an adaptation of `board.py` (origin: internal code audit). External decision shifts: 0.
- **Q5, where it stopped:** one pass in this repository, no outside sources. Would another pass change a decision? No, because look, palette, licence and tools are already settled in the repository.

### Alternatives

- **The pale map with dark casings round every route.** Closest to the start page. It reverses the design language, needs new station names, pins and marks, and pulls T29 into this task.
- **Draw everything as live SVG in the page.** Sharp at every zoom, but hundreds of houses and trees would be redrawn while you scroll on a phone.
- **An image generator.** Richest look. Map data may not be given to one under our own rule, and shores would not fit the stations.

### Trade-offs

- The picture is a little soft at 1.5 zoom on a sharp screen, in return for less data and memory.
- Moving a station or a shore means running the script again.
- The names, compass and sign are lost or tiny in the phone's overview. That is on purpose.
- The route lines keep today's look until T29, so the board is half new for a while. Only beta users see it.

### What can't be undone

Nothing: no saved games, rules or access change, and a revert brings back the flat map. The picture files are public addresses in the build, like the game's scripts, but the start page already shows this game's map.

### What's still uncertain

- If a night map drawn by script feels rich enough. The first render is shown to the owner before the rest is built.
- If the byte limits hold with paper grain. They are guesses until the first encode.
- Where the names fit. The nine are proposals until the test has placed them.

## Review record

- The review by another model did not run: its usage limit was reached. The owner approved the whole plan without it on 2026-12-25.
