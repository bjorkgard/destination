# Sources of the world map and the 3D objects

Every input of the drawn world of Four Fevers: `land.json` and the four pictures `map-*` in `resources/games/four-fevers/`. `map.py` draws them. The last part is about the 3D objects, `objects.*` in the same folder, which `objects.py` makes.

"To a generator" says whether we may give the input to an image generator. It is our own rule. Nothing in this list was given to one, and no part of the map comes from one.

## Our own drawing

Coasts, borders, relief, woods, deserts, ice, waves, ships and the compass rose are our own drawing. **All rights reserved.** The coasts are drawn by hand round the cities of the game and are no map data: they evoke the continents and are not correct. The way a line is made to look drawn comes from `resources/art/landing/board.py`.

- **May be published:** yes, by us. While the game is beta the files are not in the public build. The route `four-fevers.map-pictures.show` sends the pictures behind the check for beta access, and the land comes with the page of a match.
- **To a generator:** yes, but there is no need.

## Cities and links

- **What:** the places of the cities, their names and the links in `resources/games/four-fevers/map.json`, which are our own. The script also reads where the page draws names, in `resources/js/games/four-fevers/lib/` and `components/world-map.tsx`, the Swedish names in `lang/sv.json`, and the colours of `.four-fevers` in `resources/css/app.css`. The colour of the board is painted into the sea.
- **SHA-256** when the map was drawn: `map.json` `9eaa3181fe4fd89333e602be18b4427c992938e47aad7b0e6e087f30548a41e1`.
- **May be published:** yes, when the game is released.
- **To a generator:** yes.

## Paper grain

- **What:** `public/materials/paper.webp`, our tile from Paper 001 of ambientCG. `resources/art/materials/SOURCES.md` lists the scan.
- **Licence:** [CC0](https://docs.ambientcg.com/license/).
- **SHA-256:** `e747ca3c256b9ce70415cd5d82701ab07786abd9c4b146db4112a32d70ffd164`
- **May be published:** yes.
- **To a generator:** yes.

## Letters

- **What:** Familjen Grotesk SemiBold, the file that `npm run build` writes to `public/build/assets/`. The script measures with it how much room each name takes. No letter is in the drawing, only in the pictures to look at.
- **Creator:** The Familjen Grotesk Project Authors.
- **Licence:** SIL Open Font License 1.1.
- **Address:** <https://github.com/Familjen-Sthlm/Familjen-Grotesk>, downloaded by the build from <https://fonts.bunny.net/family/familjen-grotesk>
- **SHA-256:** `4becdcd6d182685a5bc7f961e49f8991538cd42acabf4ffbba72654f26743620`
- **May be published:** yes, the font file with its licence.
- **To a generator:** no, there is no need.

## How the files are made

On macOS with Google Chrome in `/Applications`, after `npm run build`, with `avifenc`, `avifdec`, `cwebp` and `dwebp` installed and `numpy` and `Pillow` for Python, from the root of the repository:

```bash
python3 -I resources/art/four-fevers/map.py <folder>
```

It takes two to three minutes, most of it for the large WebP. The folder gets the drawing as `map.png` and four pictures to look at.

The script stops, and writes nothing, when a city is not on the land of its region, a land route runs into water, a sea route has less than 20 units of open water in one stretch, a drawn thing comes within 16 units of a route, 34 of a city or where a name can stand, or a file is over its limit. It then decodes the four files and stops when a route or a fever has less than 3:1 or a name less than 4.5:1 to the lightest pixel under it, over the board and all four tints, without the lamp, in its light and in its shade. It also stops when the drawing hides more than half of the fever on most of a region, or does not end clear at the edges.

A name can stand anywhere from its place beside an empty city to its place beside the largest box that a city can have, `LARGEST` in `city-picture.ts`. That counts at every scale with names, in both languages.

Below scale 0.55 only the cities of a picked move have names, and they may cross trees and peaks. The owner decided that, and they are not measured.

Run it again when one of the inputs changes, and update the SHA-256 and the table. The page's saved answer `tests/Fixtures/Games/FourFevers/answers/page.json` holds the land and a short hash of each picture, so regenerate that too.

| File            | Quality | Bytes   | Limit   | Routes | Fevers | Names |
| --------------- | ------- | ------- | ------- | ------ | ------ | ----- |
| `map-1200.avif` | 66      | 146,223 | 150,000 | 3.19   | 3.06   | 7.02  |
| `map-1200.webp` | 81      | 184,958 | 187,500 | 3.17   | 3.06   | 6.98  |
| `map-2400.avif` | 67      | 349,401 | 350,000 | 3.20   | 3.06   | 7.02  |
| `map-2400.webp` | 78      | 430,342 | 437,500 | 3.18   | 3.03   | 6.99  |

The last three columns are the lowest contrast, which is always in the light of the lamp. A new Chrome or another version of an encoder can give other bytes.

## The 3D objects

The four fevers in three bodies each, living and cured, the broken or overgrown ground under three of them, four pawns and a research station: 37 objects, each with its shadow as a picture of its own. The models, their materials and their light are our own, made in Blender by the scripts. **All rights reserved.** Nothing comes from outside: no model, no texture and no font.

- **What it reads:** `objects_models.py`, which has the models. To measure the contrast it also reads `map-2400.webp` and the cities in `map.json`, and the colours of `.four-fevers` and `shade-down` in `resources/css/app.css`. None of these three changes the pictures.
- **May be published:** yes, by us. While the game is beta the files are not in the public build. The route `four-fevers.map-pictures.show` sends the pictures too, behind the check for beta access, and `objects.json` comes with the page of a match.
- **To a generator:** yes, but there is no need.

On a Mac with Blender 5.2.3 in `/Applications`, and `numpy` and `Pillow` for Python, from the root of the repository:

```bash
python3 -I resources/art/four-fevers/objects.py <folder>
```

It takes 15 to 40 minutes, by what else the computer does, nearly all of it in Blender. The folder gets the sheet without loss as `objects.png`, and `large.png` with every object on the board's colour. A second run does not give exactly the same bytes, since a few pixels of the light differ. The boxes do not count stray pixels, so `objects.json` was the same from two separate runs. On the board's colour 0.02% of the visible pixels of `objects.png` then differed by more than 1 of 255, and none by more than 6. Encoding makes more of it: the AVIF differed by 3 on average and the WebP by 1.6.

The script stops, and leaves the files of the game as they were, when a render is empty or lacks a part of its model, a shadow reaches the edge of its render, a cell is cut off, not what was rendered or not in its place, two cells lie on each other, or an outline has less than 1.75:1 to the map. It also stops when a file is over its limit, has metadata or does not decode to the size in `objects.json`.

Run it again when a model or the light changes. When the map or one of the colours changes, run it to measure again.

| File           | Size       | Quality | Bytes   | Limit   |
| -------------- | ---------- | ------- | ------- | ------- |
| `objects.avif` | 1440 x 808 | 59      | 149,644 | 150,000 |
| `objects.webp` | 1440 x 808 | 85      | 246,094 | 250,000 |
| `objects.json` |            |         | 11,369  |         |

`objects.json` says where the cell of each object and each shadow lies on the sheet. It also says what the cell covers of the board, and where the object itself lies, both in the units of `map.json` from the point where the object stands. These are for an object alone in its city.

Lowest contrast of the outline, over all bodies, with the map 800 and 375 px wide and one screen pixel to a point. An object is lit on one side and dark on the other, so what counts is the mean light of its outline. It is measured against the lightest and the darkest pixel within 34 units of a city, over the sea and all four tints, and against the ground of its own fever. The goal is 3, and 2.62 with the lamp down.

| Object            | On the map | With the lamp down | On its own ground | With the lamp down |
| ----------------- | ---------- | ------------------ | ----------------- | ------------------ |
| Ember, living     | 2.07       | 1.33               | 2.98              | 1.53               |
| Glass, living     | 4.38       | 2.08               | 1.61              | 1.34               |
| Moss, living      | 3.25       | 1.71               | 2.26              | 1.51               |
| Static, living    | 1.81       | 1.25               | 2.06              | 1.33               |
| Ember, cured      | 3.49       | 1.77               | 3.33              | 1.80               |
| Glass, cured      | 3.02       | 1.63               | 3.20              | 1.68               |
| Moss, cured       | 4.50       | 2.06               | 3.02              | 1.80               |
| Static, cured     | 3.02       | 1.63               | 1.66              | 1.30               |
| Pawn, ball        | 4.03       | 1.93               | -                 | -                  |
| Pawn, three-sided | 2.51       | 1.48               | -                 | -                  |
| Pawn, cube        | 4.88       | 2.19               | -                 | -                  |
| Pawn, diamond     | 3.14       | 1.66               | -                 | -                  |
| Station           | 3.99       | 1.95               | -                 | -                  |

The mean hides that much of the outline of Static is weaker than its number: at the worst city 50 to 63% of the outline of a cured piece, and 30 to 52% of a living one, has under 1.5:1 to the pixels beside it.

Below the goal are living Ember and Static and the three-sided pawn on the map, five of the eight on their own ground, and all with the lamp down. More light would change the look that the owner approved, so only cured Glass and cured Static got a little more, 7 and 15%, which took them over 3 on the map. Shape, place and number carry the rest. Broken ground is not in the table, since it is no sign of its own.
