# Sources of the world map

Every input of the drawn world of Four Fevers: `land.json` and the four pictures `map-*` in `resources/games/four-fevers/`. `map.py` draws them.

"To a generator" says whether we may give the input to an image generator. It is our own rule. Nothing in this list was given to one, and no part of the map comes from one.

## Our own drawing

Coasts, borders, relief, woods, deserts, ice, waves, ships and the compass rose are our own drawing. **All rights reserved.** The coasts are drawn by hand round the cities of the game and are no map data: they evoke the continents and are not correct. The way a line is made to look drawn comes from `resources/art/landing/board.py`.

- **May be published:** yes, by us. While the game is beta the files are not in the public build. The route `four-fevers.map-pictures.show` sends the pictures behind the check for beta access, and the land comes with the page of a match.
- **To a generator:** yes, but there is no need.

## Cities and links

- **What:** the places of the cities, their names and the links in `resources/games/four-fevers/map.json`, which are our own. The script also reads where the page draws names, in `resources/js/games/four-fevers/lib/` and `components/world-map.tsx`, the Swedish names in `lang/sv.json`, and the colours of `.four-fevers` in `resources/css/app.css`. The colour of the board is painted into the sea.
- **SHA-256** when the map was drawn: `map.json` `e6adf24f382e9bed888b6f0cfac0c892368374c24ca0fd8eef72517978fc58e3`.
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

The script stops, and writes nothing, when a city is not on the land of its region, a land route runs into water, a sea route has less than 20 units of open water in one stretch, a drawn thing comes within 16 units of a route, 34 of a city or under a name, or a file is over its limit. It then decodes the four files and stops when a route or a fever has less than 3:1 or a name less than 4.5:1 to the lightest pixel under it, over the board and all four tints, without the lamp, in its light and in its shade. It also stops when the drawing hides more than half of the fever on most of a region, or does not end clear at the edges.

The full-size names of a picked move at 375 px may cross trees and peaks. The owner decided that, and they are not measured.

Run it again when one of the inputs changes, and update the SHA-256 and the table. The page's saved answer `tests/Fixtures/Games/FourFevers/answers/page.json` holds the land and a short hash of each picture, so regenerate that too.

| File            | Quality | Bytes   | Limit   | Routes | Fevers | Names |
| --------------- | ------- | ------- | ------- | ------ | ------ | ----- |
| `map-1200.avif` | 65      | 146,177 | 150,000 | 3.19   | 3.06   | 7.02  |
| `map-1200.webp` | 79      | 182,176 | 187,500 | 3.18   | 3.06   | 7.00  |
| `map-2400.avif` | 66      | 348,906 | 350,000 | 3.18   | 3.06   | 7.01  |
| `map-2400.webp` | 76      | 429,756 | 437,500 | 3.17   | 3.03   | 6.99  |

The last three columns are the lowest contrast, which is always in the light of the lamp. A new Chrome or another version of an encoder can give other bytes.
