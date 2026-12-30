# Sources of the world map and the 3D objects

Every input of the drawn world of Four Fevers: `land.json` and the four pictures `map-*` in `resources/games/four-fevers/`. `map.py` draws them. The last part is about the 3D objects, `objects.*` in the same folder, which `objects.py` makes.

"To a generator" says whether we may give the input to an image generator. It is our own rule. Nothing in this list was given to one, and no part of the map comes from one.

## Our own drawing

Coasts, relief, the grid of the sea, the ship and the compass rose are our own drawing. **All rights reserved.** The coasts are drawn by hand round the cities of the game and are no map data: they evoke the continents and are not correct. The way a line is made to look drawn comes from `resources/art/landing/board.py`.

- **May be published:** yes, by us. While the game is beta the files are not in the public build. The route `four-fevers.map-pictures.show` sends the pictures behind the check for beta access, and the land comes with the page of a match.
- **To a generator:** yes, but there is no need.

## Cities and links

- **What:** the places of the cities, their names and the links in `resources/games/four-fevers/map.json`, which are our own. The script also reads where the page draws names, in `resources/js/games/four-fevers/lib/` and `components/world-map.tsx`, the Swedish names in `lang/sv.json`, and the colours of `.four-fevers` in `resources/css/app.css`. The sea and the land are painted in the colours of the page, a little lighter and darker.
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

- **What:** Familjen Grotesk SemiBold, the file that `npm run build` writes to `public/build/assets/`. The script measures with it how much room each name takes. No letter is in the drawing.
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

It takes about a minute. The folder gets the drawing as `map.png`. Routes, discs, names, the frame and the title are not in it: the page draws them.

The script stops, and writes nothing to the game, when a city is not on the land of its region, a land route runs into water, a sea route has less than 20 units of open water in one stretch, or a file is over its limit. It then decodes the four files and stops when a route or the light line round a disc has less than 3:1, or a name less than 4.5:1, to the lightest pixel of the board near it, without the lamp, in its light and in its shade. Near is within 5 units of a route, 33 of a city, and where a name can stand.

The picture has the whole board, 1350 x 900 units from x = -75. A small window shows the 1200 units in the middle, with names at other places along the edge. Both are measured.

A name can stand anywhere from its place beside an empty city to its place beside the largest box that a city can have, `LARGEST` in `city-picture.ts`. That counts at every scale with names, in both languages.

Below scale 0.55 only the cities of a picked move have names, and they are not measured. The owner decided that.

Run it again when one of the inputs changes, and update the SHA-256 and the table. The page's saved answer `tests/Fixtures/Games/FourFevers/answers/page.json` holds the land and a short hash of each picture, so regenerate that too.

| File             | Size        | Quality | Bytes   | Limit   | Routes | Discs | Names |
| ---------------- | ----------- | ------- | ------- | ------- | ------ | ----- | ----- |
| `map-small.avif` | 1350 x 900  | 85      | 142,286 | 150,000 | 4.05   | 4.02  | 4.83  |
| `map-small.webp` | 1350 x 900  | 93      | 178,178 | 187,500 | 4.01   | 4.01  | 4.77  |
| `map-large.avif` | 2700 x 1800 | 85      | 334,035 | 350,000 | 3.95   | 4.05  | 4.84  |
| `map-large.webp` | 2700 x 1800 | 92      | 425,630 | 437,500 | 4.07   | 4.06  | 4.75  |

The last three columns are the lowest contrast. The lamp adds neither light nor shade to the board. A new Chrome or another version of an encoder can give other bytes.

## The 3D objects

The four fevers in three bodies each, living and cured, the broken or overgrown ground under three of them, four pawns and a research station: 37 objects, each with its shadow as a picture of its own. The models, their materials and their light are our own, made in Blender by the scripts. **All rights reserved.** Nothing comes from outside: no model, no texture and no font.

- **What it reads:** `objects_models.py`, which has the models. To measure the contrast it also reads `map-large.webp` and the cities in `map.json`, the colours of `.four-fevers` and `shade-down` in `resources/css/app.css`, and the sizes and places of discs and objects from the code of the page. None of these changes the pictures.
- **May be published:** yes, by us. While the game is beta the files are not in the public build. The route `four-fevers.map-pictures.show` sends the pictures too, behind the check for beta access, and `objects.json` comes with the page of a match.
- **To a generator:** yes, but there is no need.

On a Mac with Blender 5.2.3 in `/Applications`, and `numpy` and `Pillow` for Python, from the root of the repository:

```bash
python3 -I resources/art/four-fevers/objects.py <folder>
```

It takes 15 to 40 minutes, by what else the computer does, nearly all of it in Blender. The folder gets the sheet without loss as `objects.png`, and `large.png` with every object on the board's colour. A second run does not give exactly the same bytes, since a few pixels of the light differ. The boxes do not count stray pixels, so `objects.json` was the same from two separate runs. On the board's colour 0.02% of the visible pixels of `objects.png` then differed by more than 1 of 255, and none by more than 6. Encoding makes more of it: the AVIF differed by 3 on average and the WebP by 1.6.

The script stops, and leaves the files of the game as they were, when a render is empty or lacks a part of its model, a shadow reaches the edge of its render, a cell is cut off, not what was rendered or not in its place, two cells lie on each other, or an outline has less than 1.75:1 to the map. It also stops when a file is over its limit, has metadata or does not decode to the size in `objects.json`.

Run it again when a model or the light changes. When the board or one of the colours changes, measure today's files again. That takes some seconds and needs no Blender:

```bash
python3 -I resources/art/four-fevers/objects.py --contrast
```

| File           | Size       | Quality | Bytes   | Limit   |
| -------------- | ---------- | ------- | ------- | ------- |
| `objects.avif` | 1440 x 808 | 59      | 149,644 | 150,000 |
| `objects.webp` | 1440 x 808 | 85      | 246,094 | 250,000 |
| `objects.json` |            |         | 11,369  |         |

`objects.json` says where the cell of each object and each shadow lies on the sheet. It also says what the cell covers of the board, and where the object itself lies, both in the units of `map.json` from the point where the object stands. These are for an object alone in its city.

Lowest contrast of the outline, over all bodies, at 0.65 and 0.3125 pixels to a unit and one screen pixel to a point. An object is lit on one side and dark on the other, so what counts is the mean light of its outline. The page draws a dark edge of one pixel round every object, since the bright land is as light as Ember and Static. The outline is measured against that edge and what lies beside it: the darkest, the middle and the lightest pixel within 34 units of a city, each also with the disc of all four fevers, and the ground of its own fever. The goal is 3, and 2.62 with the lamp down. Less than 1.75 on the map stops the script.

| Object            | On the map | With the lamp down | On its own ground | With the lamp down |
| ----------------- | ---------- | ------------------ | ----------------- | ------------------ |
| Ember, living     | 2.84       | 1.51               | 3.09              | 1.55               |
| Glass, living     | 5.77       | 2.32               | 6.03              | 2.36               |
| Moss, living      | 4.40       | 1.93               | 4.68              | 1.97               |
| Static, living    | 2.31       | 1.39               | 2.71              | 1.46               |
| Ember, cured      | 4.27       | 1.92               | 5.05              | 2.04               |
| Glass, cured      | 3.91       | 1.80               | 4.30              | 1.86               |
| Moss, cured       | 6.19       | 2.35               | 6.51              | 2.39               |
| Static, cured     | 3.51       | 1.75               | 4.21              | 1.85               |
| Pawn, ball        | 5.74       | 2.21               | -                 | -                  |
| Pawn, three-sided | 3.57       | 1.70               | -                 | -                  |
| Pawn, cube        | 6.69       | 2.47               | -                 | -                  |
| Pawn, diamond     | 4.13       | 1.87               | -                 | -                  |
| Station           | 4.57       | 2.07               | -                 | -                  |

Below the goal are living Ember and Static, and nearly all with the lamp down. Shape, place, number and the dark edge carry the rest. Broken ground is not in the table, since it is no sign of its own.
