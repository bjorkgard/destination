# Sources of the board map

Every input of the night map in `resources/js/games/destination-goteborg/board-*`, the ground under the routes of Destination Göteborg. `board.py` draws it. The credits page of the site carries the credits.

"To a generator" says whether we may give the input to an image generator. It is our own rule. Nothing in this list was given to one, and no part of the map comes from one.

## Our own picture

The map is our own drawing. **All rights reserved.** Hills, houses, woods, islets, the lake, the harbour basin, the bridge, the boats, the compass rose and the sign are invented or simplified, and are no map data. Houses, trees, boats and the bridge are drawn by `resources/art/landing/board.py`, in night colours.

- **May be published:** yes, by us, with the credit to OpenStreetMap.
- **To a generator:** no, it shows map data.

## Map data

- **What:** the stations and routes in `resources/maps/goteborg.json` and the coast and parks in `resources/js/lib/land.ts`, simplified for the game. The places of the station names and the area names in `resources/js/components/game/board-shapes.tsx` and the route colours in `resources/css/app.css` are our own, and are read too. So are the distance between parallel routes, from `resources/js/games/destination-goteborg/lib/board-view.ts`, and the moved routes, from `resources/js/lib/game.ts`. The pictures in the repository were drawn before the routes moved (Destination Göteborg 1.9.0), so a new run gives a slightly different picture.
- **Creator:** OpenStreetMap contributors.
- **Licence:** [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- **Address:** <https://www.openstreetmap.org/copyright>
- **SHA-256** when the map was drawn: `goteborg.json` `c41f825a1b582d649b66484070d69b71e4542d746ee10d1564ea478e02873601`, `land.ts` `f19b0e0ffa41ec078634e7eff7193d81fff60ce24c2eb0bf4af1ef30da5cd5ad`.
- **May be published:** yes, with the credit "© OpenStreetMap contributors".
- **To a generator:** no.

## Paper grain

- **What:** `public/materials/paper.webp`, our tile from Paper 001 of ambientCG. `resources/art/materials/SOURCES.md` lists the scan.
- **Licence:** [CC0](https://docs.ambientcg.com/license/).
- **SHA-256:** `e747ca3c256b9ce70415cd5d82701ab07786abd9c4b146db4112a32d70ffd164`
- **May be published:** yes.
- **To a generator:** yes.

## Letters on the sign and the compass rose

- **What:** Familjen Grotesk Bold, `resources/art/landing/work/familjen-grotesk-700.woff2`, which is not in git. It is the file that `npm run build` writes to `public/build/assets/`. `board.py` stops when its SHA-256 differs.
- **Creator:** The Familjen Grotesk Project Authors.
- **Licence:** SIL Open Font License 1.1.
- **Address:** <https://github.com/Familjen-Sthlm/Familjen-Grotesk>, downloaded by the build from <https://fonts.bunny.net/family/familjen-grotesk>
- **SHA-256:** `e1ebaed103ed999431a836736057a12e8e2d2b1e97d79c751cd1cb75776d5bee`
- **May be published:** yes, the picture without conditions and the font file with its licence.
- **To a generator:** no, there is no need.

## How the files are made

On macOS with Google Chrome in `/Applications`, with `avifenc`, `avifdec`, `cwebp` and `dwebp` installed and `numpy` and `Pillow` for Python, from the root of the repository:

```bash
python3 -I resources/art/destination-goteborg/board.py
```

Add a folder to also get `map.png` and `map-with-routes.png`, a print with today's routes, stations, station names and area names on it.

The script stops, and writes nothing, when the names in `board-shapes.tsx` or the places of the routes have a new form, when a moved route is unknown, when the drawn shore covers a ferry or leaves a route on land in the water, when a park lies under a route, when a drawn thing stands in the way of a route, a station, a pin or a name, when a file is over its limit, or when the lightest pixel within 16 units of a route gives less than 3.04:1 to its colour. Run it again when one of the inputs changes, and update the SHA-256 and the table.

| File              | Quality | Bytes   | Limit   | Lowest contrast |
| ----------------- | ------- | ------- | ------- | --------------- |
| `board-1200.avif` | 81      | 148,028 | 150,000 | 3.23            |
| `board-1200.webp` | 92      | 185,414 | 187,500 | 3.24            |
| `board-2400.avif` | 79      | 340,431 | 350,000 | 3.23            |
| `board-2400.webp` | 91      | 422,566 | 437,500 | 3.24            |

A new Chrome or another version of an encoder can give other bytes.
