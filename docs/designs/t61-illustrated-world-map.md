# Illustrated world map for Four Fevers

Task T61, issue [#122](https://github.com/bjorkgard/destination/issues/122). Branch `feat/four-fevers-world-map`, from `main` at 27e83e5.

## ELI5

The board of Four Fevers has no real map today. The land is soft circles round the cities and thick bands along the land routes.

We draw a proper map: coasts, islands, mountains, forests, deserts, ice, waves and a few ships, like the print on a real board.

The cities stand where the game needs them, not where they are on a globe. So we draw our own world round them. You recognise the continents, but the shapes are ours.

Each match gives the four parts of the world a fever by chance, and the land takes that fever's colour. One finished picture cannot do that. So the colour lies at the bottom, and a see-through drawing lies on top.

The routes, cities, pieces and names are drawn over it, exactly as today. If the picture is slow or fails, you still see the new coasts in flat colours, and the game works.

No rules change. Only people with beta access see the map in the game.

## Before → after

|                     | Before                                         | After                                                                        |
| ------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------- |
| Land                | Circles of 62 units and bands of 88            | Drawn coasts, one shape for each region                                      |
| Sea                 | A flat colour, and some sea routes run on land | Every sea route crosses open water, and every land route stays on land       |
| Decoration          | None                                           | Relief, woods, deserts, ice, waves, ships and a compass rose, away from play |
| Colour of the fever | On the circles and bands                       | On the whole region, under the drawing                                       |
| Without the picture | -                                              | The new coasts in flat colour                                                |
| Contrast            | Checked for the flat colours only              | Checked on the pixels of the picture, for all four fevers and under the lamp |
| Game version        | 1.8.0                                          | The next minor version (1.10.0, since T56 takes 1.9.0)                       |

## Why it matters

The map is most of what a player looks at. T63 (cards, pawns and one table) waits for it, and T64 (vehicles) and T65 (outbreaks) wait for T63.

## What caused this work

T61 is next in the art phase of `TODOS.md`. Its only blocker, T55 (the playable board), was merged on 2026-12-29 as pull request 161.

## Big decisions

1. **A see-through drawing over live colours, not one finished picture.** Pick: see-through. Chance decides which fever a region gets, so a finished picture would need 24 versions, or could not show the fever on the land at all.
2. **Our own coasts, drawn round the game's cities, not real map data.** Pick: our own. The cities stand far from their true places, so real coasts would put many of them in the sea. `TODOS.md` also asks for our own drawing. Cost: a map that is recognisable, not correct.
3. **The drawing keeps the dark sea and the dark land of today.** Pick: dark. With the lamp on, two fevers have 3.07 and 3.08 against the land, and the limit is 3. A lighter map would hide them. Detail is therefore mostly darker than the land, and light lines stay away from cities, routes and names.
4. **You see one picture of the map before the rest is built.** Pick: yes. Look is a matter of taste, and it is cheap to change at that point.
5. **The picture is behind the beta check, not in the public build.** Pick: behind it. T47 decided that the map never becomes a public file while the game is beta. So the pictures lie in `resources/games/four-fevers/`, and an address of the game sends them. Cost: PHP sends each picture once per browser, and at release the owner may choose to move them to the build.
6. **Bigger outcome (recommended off): a living world map.** The land would visibly fall ill during a match: colour drains, lights go out and ships stop as a region gets worse, and it heals after a cure. That is what people would tell friends about. It takes a drawing for each condition, rules for when they show and a speed budget for phones. It fits T65 better, and this plan does not stand in its way.

## Implementation plan

The problem: the board has placeholder land, and a painted map cannot know which fever a region gets. The one idea: a script draws the world once, from the game's own cities and links, and gives two things: the coast of each region as shapes, and a transparent picture of everything drawn on them. The page fills the shapes with the match's colours and lays the picture over them. Added: one art script with its source list, one file with shapes, four picture files, one small component, one controller that sends the pictures, and tests. Deleted: the circles and bands, and the constant `LAND`, in `world-map.tsx`.

### Owner's words

- Nathanael, 2026-12-29: "Create a branch for issue #122 and start a review" → does it

### Day one

The first build is this branch, run locally. After the merge and a deploy it is on the site, for people with beta access.

| Action                             | Frequency   | Source        | Feature                  | Route                                 | First build | Check                                                           |
| ---------------------------------- | ----------- | ------------- | ------------------------ | ------------------------------------- | ----------- | --------------------------------------------------------------- |
| Open a match and see the whole map | Every match | owner words 1 | Drawn world              | `/games/four-fevers/play`, then start | This branch | Continents are recognised, and every city stands on land        |
| See which fever a region has       | Every match | owner words 1 | Colour under the drawing | The same match                        | This branch | Four regions have four colours, and a new match can change them |
| Tell a land route from a sea route | Every turn  | owner words 1 | Land and water           | The same match                        | This branch | Whole lines on land, dashed lines over water, in greyscale too  |
| Come close and move the map        | Every turn  | owner words 1 | The large picture        | "Whole map" in the same match         | This branch | The drawing is sharp, and no name lies on detail                |
| Play on a phone                    | Often       | owner words 1 | The small picture        | The same match at 375 x 812           | This branch | Calm shapes, and scrolling is smooth                            |

### Files

| File                                                                                           | Change                                                                 |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `resources/art/four-fevers/map.py`                                                             | New. Coast points, drawing, checks, encoding and measuring             |
| `resources/art/four-fevers/SOURCES.md`                                                         | New. Inputs with SHA-256, licences and how to run it                   |
| `resources/games/four-fevers/land.json`                                                        | New, made by the script. One SVG path for each of the four regions     |
| `resources/games/four-fevers/map-{1200,2400}.{avif,webp}`                                      | New, made by the script. 1200 x 900 and 2400 x 1800, with transparency |
| `app/Games/FourFevers/Http/Controllers/MapPictureController.php`, `routes.php`                 | New. Sends one of the four files, behind the game's beta check         |
| `app/Games/FourFevers/Http/Controllers/MatchController.php`                                    | `map` also holds the land and the addresses of the pictures            |
| `resources/js/games/four-fevers/types.ts`, `tests/Fixtures/Games/FourFevers/answers/page.json` | The land and the addresses in the map                                  |
| `resources/js/games/four-fevers/components/world-ground.tsx`                                   | New. Flat land in the match's colours, and the picture over it         |
| `resources/js/games/four-fevers/components/world-map.tsx`                                      | `Land` and `LAND` go; it uses the new component                        |
| `resources/js/games/four-fevers/components/world-ground.test.ts`                               | New. Which colour each region gets, and the picture's attributes       |
| `tests/Feature/Games/FourFevers/MapPictureTest.php`                                            | New. Files, inputs, land and water, contrast                           |
| `app/Games/FourFevers/docs/table-design.md`                                                    | Section 2: the land shapes. Section 9: the new measurement             |
| Manifest, `CHANGELOG.md`, `VERSION`, `TODOS.md`                                                | New minor version, T61 ticked                                          |

### Steps

1. **Coasts.** The script holds a short list of hand-placed coast points for each landmass, in board units, and roughens them with a fixed seed. It reads cities and links from `resources/games/four-fevers/map.json`.
2. **It stops if the world is wrong.** Every city lies on land of its own region. Every land route lies on land the whole way. The routes are the lines that `linkPaths` in `map-view.ts` draws, not straight lines between cities: the curve from Vancouver to Panama City, and both ends of the three routes that go over the edge. Every sea route has at least 20 units of open water in one stretch. I measured the current data: all 44 sea routes have room for 25 units or more, so this can be met. The tightest are Cape Town and Dar es Salaam to Antananarivo.
3. **Borders.** Three land routes go from one region to another, all to Tashkent: from Krakow, Helsinki and Muscat. The land is split there, so that each side takes its own fever's colour. A faint dotted border is drawn on the split.
4. **The drawing,** from the bottom: shallow water along the coasts, small waves, a coast line, mountains, woods, deserts, ice, a few ships and a compass rose in open sea. It evokes each part of the world without flags, monuments or brands. Light falls from the top left. Grain comes from the tile in `public/materials/`, not from generated noise. The sea fades to nothing at the edges, because the board is often higher than the map and shows plain felt there.
5. **Calm ground.** No detail within 16 units of a route, 34 of a city or under a name. A name takes room where the page really draws it: in English and Swedish, at each of the four scales, the six names at the edges, and beside a crowded city. One exception, decided by the owner after the first look: at 375 px the full-size name of a picked move may cross trees and peaks. Clearing them would leave 35% of the map for detail instead of 49%, and the names have a dark outline. No drawn line in the sea looks like a route: no dashes, no straight lanes, no grid. The shipping lanes are the dashed routes that the page draws.
6. **First look.** The script also writes a preview with routes, cities and names in one draw of the fevers. **The owner sees it before step 7.**
7. **Encode** as AVIF and WebP with `encode_within` from `resources/art/landing/encode.py`, as Destination Göteborg does. The helpers there and in `materials/make.py` are made for solid pictures: `decode` drops the transparency, and `has_metadata` takes a transparent WebP for one with metadata. The new script therefore decodes all four channels itself and looks for the real EXIF, XMP and ICC parts. The old helpers stay as they are, since other pictures depend on them. Limits, to be confirmed by looking: 150 KB for the small AVIF, 350 KB for the large, 25% more for WebP.
8. **Sending it.** `GET games/four-fevers/map/{file}`, limited to the four names, inside the game's route group, so everyone without beta access gets 404. It answers with `Cache-Control: private` and a long life, and the address carries a short hash of the file, so a new picture is fetched at once. The land goes with the page in `map`, as the cities do.
9. **On the page.** `WorldGround` fills the four paths with `--color-land-<fever>` and lays a `<picture>` over them, built like `board-ground.tsx` of Destination Göteborg: `sizes` is the shown width, `alt` is empty, it takes no presses, and it is hidden in forced colours and when the player asks for more contrast. All of it stays under the lamp's layers, where the land is today.
10. **Finish.** Version, changelog, documents, `graphify update .`, Pint and the test suites.

T56 is being built in another checkout and also changes `world-map.tsx`, for the dotted mark on protected cities. That is another part of the file. This branch takes in `main` after T56 is merged, and gets its version number then.

### What can fail

| Failure                                          | What happens                                                                  |
| ------------------------------------------------ | ----------------------------------------------------------------------------- |
| The picture is slow or does not load             | The new coasts in flat colour. Nothing moves when the picture arrives         |
| A city, route or name moves in `map.json`        | The test fails on the SHA-256 until the script is run again                   |
| The drawing hides a fever, route or name         | The script stops, and the test fails                                          |
| The transparent picture leaves a visible edge    | It fades out before the edge, and a test reads the outermost pixels           |
| The large picture is heavy on an old phone       | About 17 MB decoded at 2400 px. A phone in the whole view loads the small one |
| Someone without beta access asks for the picture | 404, as for every address of the game                                         |

### What people see

- **First:** continents they recognise, in four faint colours, with cities and routes clearly on top.
- **While it loads, or if it fails:** the same coasts, flat.
- **On a phone at 375 px:** calm shapes. Small detail is lost there on purpose.
- **With more contrast or forced colours:** plain board, as today.

### Tests

- **Files, Pest:** four files with the right size, bytes and transparency, no metadata, and the SHA-256 of `map.json` that they were drawn from.
- **Land and water, Pest:** reads `land.json` and `map.json`. Each city lies in its region's shape, land routes stay on land, and sea routes cross at least 20 units of water.
- **Contrast, Pest:** reads the WebP, since not every PHP decodes AVIF. The pixels under each route as `linkPaths` draws it, each city and each name in the places of step 5 are laid over all four land colours and the board, without the lamp, lit and in shade. Routes and fevers need 3, names 4.5. The script makes the same check on the AVIF.
- **Colour shows through, Pest:** a pixel deep inside each region changes visibly between the four fevers, in every WebP. The script checks the AVIF. Clear edges alone could hide a solid middle.
- **Access, Pest:** a guest and a user without beta access get 404 for each picture, a tester gets the file with private caching, and an unknown name gets 404.
- **Page, JavaScript:** each region gets the colour of its fever in that match, and the picture has an empty `alt` and the right `sizes`. The existing map tests stay unchanged.
- **By eye, in the browser:** 375, 768 and 1440 px, whole and close, by day and in the evening, with the picture blocked. Also in greyscale, to see that solid and dashed routes can be told apart.

### Prior art & build-vs-reuse

- **Q1, what exists:** `resources/art/destination-goteborg/board.py` draws, encodes and measures a map from game data; `board-ground.tsx` shows it; `BoardMapTest.php` measures it. Outside: Natural Earth has real coasts.
- **Q2, use of it:** adapt the script, the component and the test pattern. Do not copy its way of delivery: that puts the files in the public build. Skip Natural Earth, because the cities do not stand at their true places. Nothing new is installed.
- **Q3, strongest evidence against:** hand-placed coasts can look clumsy, and real ones never do. The first look in step 6 is there for that.
- **Q4, what the research changed:** the code showed that fevers are given to regions by chance, so one finished picture became shapes and a see-through drawing (origin: internal code audit). External decision shifts: 0.
- **Q5, where it stopped:** one pass, with one web search. Invariance check: would another pass flip a disposition, license constraint or architectural fork? No, because tools, look and licence are settled in this repository.

### Alternatives

- **One finished picture in neutral colours, with the fever's colour laid over it.** Simpler files. The colour would lie on the drawing and dull it, or need a blend mode that costs speed while you scroll on a phone.
- **24 finished pictures, one for each draw.** The best control of colour, but 96 files to make and measure.
- **Real coasts, bent to fit the cities.** More correct. Europe is so enlarged here that coasts would fold over each other, and it would not be our own drawing.
- **Everything as live SVG.** Sharp at every zoom, but thousands of shapes would be redrawn while you scroll.
- **An image generator.** Rich look, but it cannot be trusted to keep 48 cities on land and 44 routes over water.

### Trade-offs

- The map stays dark. That is the price for fevers and routes that can be read.
- Moving a city means running the script again, on a Mac with Chrome.
- The picture is a little soft at the closest zoom on very sharp screens.
- Transparent files are somewhat larger than solid ones.
- The pictures pass through PHP instead of coming straight from the web server. That is up to 440 KB, once per browser.

### What can't be undone

Nothing: no saved matches, rules or access change, and a revert brings back the circles. The pictures are never public while the game is beta. A tester's browser may keep its copy.

### What's still uncertain

- If a map drawn by a script feels rich enough in such dark colours. The first look answers it.
- If the size limits hold with transparency and grain. They are guesses until the first encode.
- If the web server on Laravel Forge has a rule of its own for `.webp` and `.avif` addresses. If so, the picture fails and the flat coasts show. The owner checks it after the deploy.
- How much light detail the lamp allows. Two fevers have almost no margin near cities.

## Review record

- F1: fixed: the pictures and the land stay out of the public build. A route behind the beta check sends the pictures, and the land goes with the page, with tests for 404 and for a tester
- F2: fixed: names are cleared and measured where the page draws them, in both languages, at the edges and beside a crowded city. The owner later let the names of a picked move at 375 px cross the drawing
- F3: fixed: all checks use the lines of `linkPaths`, with the curve and the ends at the edge
- F4: fixed: the new script keeps and checks all four channels and reads the real metadata parts, and a test shows that the fever's colour comes through inside each region
