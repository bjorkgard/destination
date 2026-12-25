# Sources of the module's pictures

## The board map

Every input of the night map in `resources/js/games/destination-goteborg/board-*`, the ground under the routes of Destination Göteborg. `board.py` draws it. The credits page of the site carries the credits.

"To a generator" says whether we may give the input to an image generator. It is our own rule. Nothing in this list was given to one, and no part of the map comes from one.

### Our own picture

The map is our own drawing. **All rights reserved.** Hills, houses, woods, islets, the lake, the harbour basin, the bridge, the boats, the compass rose and the sign are invented or simplified, and are no map data. Houses, trees, boats and the bridge are drawn by `resources/art/landing/board.py`, in night colours.

- **May be published:** yes, by us, with the credit to OpenStreetMap.
- **To a generator:** no, it shows map data.

### Map data

- **What:** the stations and routes in `resources/maps/goteborg.json` and the coast and parks in `resources/js/lib/land.ts`, simplified for the game. The places of the station names and the area names in `resources/js/components/game/board-shapes.tsx` and the route colours in `resources/css/app.css` are our own, and are read too. So are the distance between parallel routes, from `resources/js/games/destination-goteborg/lib/board-view.ts`, and the moved routes, from `resources/js/lib/game.ts`. The pictures in the repository were drawn before the routes moved (Destination Göteborg 1.9.0), so a new run gives a slightly different picture.
- **Creator:** OpenStreetMap contributors.
- **Licence:** [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- **Address:** <https://www.openstreetmap.org/copyright>
- **SHA-256** when the map was drawn: `goteborg.json` `c41f825a1b582d649b66484070d69b71e4542d746ee10d1564ea478e02873601`, `land.ts` `f19b0e0ffa41ec078634e7eff7193d81fff60ce24c2eb0bf4af1ef30da5cd5ad`.
- **May be published:** yes, with the credit "© OpenStreetMap contributors".
- **To a generator:** no.

### Paper grain

- **What:** `public/materials/paper.webp`, our tile from Paper 001 of ambientCG. `resources/art/materials/SOURCES.md` lists the scan.
- **Licence:** [CC0](https://docs.ambientcg.com/license/).
- **SHA-256:** `e747ca3c256b9ce70415cd5d82701ab07786abd9c4b146db4112a32d70ffd164`
- **May be published:** yes.
- **To a generator:** yes.

### Letters on the sign and the compass rose

- **What:** Familjen Grotesk Bold, `resources/art/landing/work/familjen-grotesk-700.woff2`, which is not in git. It is the file that `npm run build` writes to `public/build/assets/`. `board.py` stops when its SHA-256 differs.
- **Creator:** The Familjen Grotesk Project Authors.
- **Licence:** SIL Open Font License 1.1.
- **Address:** <https://github.com/Familjen-Sthlm/Familjen-Grotesk>, downloaded by the build from <https://fonts.bunny.net/family/familjen-grotesk>
- **SHA-256:** `e1ebaed103ed999431a836736057a12e8e2d2b1e97d79c751cd1cb75776d5bee`
- **May be published:** yes, the picture without conditions and the font file with its licence.
- **To a generator:** no, there is no need.

### How the files are made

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

## The card drawings

The nine pictures on the cards, `resources/js/games/destination-goteborg/cards/`. The credits page of the site carries the credits. They are our own drawings. **All rights reserved.**

- **May be published:** yes, by us.
- **To a generator:** yes.

Type 1 and the ferry are the front page's drawings, `resources/art/landing/cards/tram.webp` and `ferry.webp`. `resources/art/landing/SOURCES.md` records them. The other seven are in `cards/` here.

### How the seven were made

- **Generator:** OpenAI, model `gpt-image-2.6-sunburst`, quality `high`, 1440 x 2016 px, one picture per request, two tries for each prompt and one of them chosen, no picture given as input.
- **Date:** 2026-12-25.
- **Terms:** [OpenAI's services agreement](https://openai.com/policies/services-agreement/) gives the customer the output.
- **Changed afterwards:** each colour channel was scaled so that the empty paper is (252, 252, 250). Saved as WebP quality 95 without metadata.

SHA-256:

- `cards/2.webp`: `fa0f2696d581160bed477281c85fd9bb5008769365f4e9be5f54733c60a586d2`
- `cards/3.webp`: `4bb61a5d93838e10cb76d34a83f713feeb18aaac4b5923ffc603e97a3735dc3f`
- `cards/4.webp`: `4847aedf661ed8673651bbbb4f89990ed22d3372af339ef61642caefea7e63fd`
- `cards/5.webp`: `1e91f50e57b0b6e1fb0a0736ffb11449bf0e278c3f786120fdac15093879749c`
- `cards/8.webp`: `0cb53f8d022e49a0d9162a21099ca100fc5f699d370e1c1263697cf1b00cf750`
- `cards/bike.webp`: `95acd725b5d13ad2e3d5537cf9f0c77dbcd329a1da58894ddce59ea7799d5be8`
- `cards/taxi.webp`: `c7c26d2ff94fc342efc686c41a842e5400d8f6e4befab6ad5cab57881e4c9199`

Prompt for `cards/2.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a boxy 1960s single tram car with a raked flat front, a blank roof box, folding doors, a row of rectangular windows and a diamond pantograph, on a short piece of rail. An invented tram, not a copy of a real model. Body painted warm orange (#f28026) with a cream upper half. No blue on the tram. Blank unlettered panels. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

Prompt for `cards/3.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a 1930s streamlined single tram car with a rounded front, one large round headlamp in the middle, soft curved corners, a row of windows with rounded corners and a single trolley pole, on a short piece of rail. An invented tram, not a copy of a real model. The whole body, from the roof edge to the skirt and also around the windows, painted one clear bright blue (#408cff), with a dark graphite roof and small brass details. No white, no cream and no stripe on the tram. Blank unlettered panels. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

Prompt for `cards/4.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a 1980s tram of two sections joined by a dark bellows, with an upright flat front, two square headlamps, a large windscreen, folding doors and a single-arm pantograph, on a short piece of rail. An invented tram, not a copy of a real model. Body painted fresh green (#33b359) with a continuous dark band around the windows and a dark grey roof. No blue and no white on the tram. Blank unlettered panels. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

Prompt for `cards/5.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a modern low-floor tram of three short sections, with a round friendly nose, one very large curved windscreen, wide doors with big panes and a single-arm pantograph, on a short piece of rail. An invented tram, not a copy of a real model. Body painted coral red (#f25959) with dark tinted glass and a dark grey roof. No blue and no white on the tram. Blank unlettered panels. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

Prompt for `cards/8.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: the newest kind of tram, long, low and very smooth, of several sections, with a tall curved windscreen that flows into the roof, one slim horizontal line of light across the front, wide glass doors and a flat pantograph, on a short piece of rail. An invented tram, not a copy of a real model. Body painted soft violet (#b380ff) with dark tinted glass and dark grey details. No blue and no white on the tram. Blank unlettered panels. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

Prompt for `cards/bike.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a sturdy city bicycle with a low step-through frame of thick tubes, wide mudguards, a woven basket in front, a comfortable brown saddle, a round front lamp and a chain guard, standing on its stand on a hint of paving, pointing to the right. No rider. An invented bicycle without a brand. Frame, mudguards and chain guard painted clear warm pink (#ff80bf). The wash behind it is a pale grey-green so that the pink stands out clearly. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

Prompt for `cards/taxi.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a friendly boxy estate-car taxi, painted white, with a small blank unlit roof light, seen from the front at an angle on a hint of street. An invented car without a brand. The wash behind it is a soft grey-blue so that the white car stands out clearly. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

### How the card files are made

Each quality is the highest at which all nine files of that size and format are within the limit. From the root of the repository, with `magick`, `avifenc` and `cwebp` installed:

```bash
cards() { # width, height, AVIF quality, WebP quality
    local png type source target
    png="$(mktemp -d)/card.png"
    for type in 1 2 3 4 5 8 ferry bike taxi; do
        case "$type" in
            1) source=resources/art/landing/cards/tram.webp ;;
            ferry) source=resources/art/landing/cards/ferry.webp ;;
            *) source="resources/art/destination-goteborg/cards/$type.webp" ;;
        esac
        target="resources/js/games/destination-goteborg/cards/$type-$1"
        magick "$source" -alpha off -strip -filter Lanczos -resize "$1x$2!" "$png"
        avifenc -q "$3" -s 4 -d 10 -y 444 --cicp 1/13/6 --ignore-exif --ignore-xmp --ignore-profile "$png" "$target.avif"
        cwebp -quiet -q "$4" -m 6 -sharp_yuv -metadata none "$png" -o "$target.webp"
    done
}
cards 240 336 69 86
cards 480 672 69 85
```

Another version of an encoder can give other bytes.

| Files        | Quality | Largest       | Limit  |
| ------------ | ------- | ------------- | ------ |
| `*-240.avif` | 69      | 12,842 (bike) | 13,000 |
| `*-480.avif` | 69      | 43,768 (bike) | 45,000 |
| `*-240.webp` | 86      | 16,120 (bike) | 16,250 |
| `*-480.webp` | 85      | 54,232 (bike) | 56,250 |
