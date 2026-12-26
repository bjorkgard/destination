# Sources of the landing page's picture

Every input of the stills in `public/landing/destination-goteborg/` and of the pieces in its folder `layer/`, which are renders of the same scene (`layer.py`). `scene.py` stops when the SHA-256 of a file in `work/` or `cards/` differs. The credits page of the site carries the credits, from `resources/games/destination-goteborg/landing/credits.*.md`. The lid picture of Destination Göteborg in the lobby is made from one of these files, so it is listed here too.

"To a generator" says whether we may give the input to an image generator. It is our own rule for this picture. Nothing in this list was given to one.

## Our own pictures

The stills in `public/landing/destination-goteborg/`, the pieces of the moving layer in its folder `layer/`, the card drawings in `cards/`, the lid picture of Destination Göteborg, the board print, the ticket and the 3D scene are ours. **All rights reserved.**

| Picture                                                                   | May be published                                                    | To a generator                |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------- |
| Stills, `public/landing/destination-goteborg/table-*`                     | Yes, by us                                                          | No, they show map data        |
| Pieces of the moving layer, `public/landing/destination-goteborg/layer/*` | Yes, by us                                                          | No, they show map data        |
| Card drawings, `cards/*.webp`                                             | Yes, by us                                                          | Yes                           |
| Lid picture, `resources/js/games/destination-goteborg/lid-*`              | Yes, by us                                                          | Yes                           |
| Board print, `work/board.png`, not in git                                 | In the stills and the pieces only, with the credit to OpenStreetMap | No, it is drawn from map data |
| Ticket, `work/ticket.png`, not in git                                     | Yes, by us                                                          | Yes                           |

SHA-256:

- `cards/tram.webp`: `fc3fba5bc5f417f45036f423e5bdfddedc9d468ea205178054097b84e9cf6846`
- `cards/ferry.webp`: `83fb3d6b8c55376fde2e844ca42b6431550f173ba1269edf1d9e4ed36fa23174`
- `work/board.png`: `a4ed362f9234e9aefa6ffe37c5a0329265a43c722bf4006108a650375378a17d`
- `work/ticket.png`: `14b8a83808af220f284db475c516a10389cc19cf0911d66425cdb79b3fef523b`

`board.py` draws the board print and the ticket. The bridge and the harbour basin on the board are our own drawing.

A new Chrome can give other bytes for the board print and the ticket. Then look at the new prints, and update the SHA-256 here and in `INPUTS` in `scene.py`.

## Wood

- **What:** Wood Table Worn, 8K JPG: colour, roughness and normal map.
- **Creator:** Dimitrios Savva (photography) and Rico Cilliers (processing), Poly Haven.
- **Licence:** [CC0](https://polyhaven.com/license).
- **Address:** <https://polyhaven.com/a/wood_table_worn>
- **May be published:** yes, also the files themselves. They are not in git because of their size.
- **To a generator:** yes.

| File in `work/`                 | Address                                                                                                 | SHA-256                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `wood_table_worn_diff_8k.jpg`   | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/8k/wood_table_worn/wood_table_worn_diff_8k.jpg>   | `ddd429aed0fa613c2047b5986e91adf330764628eee3980b3661f55330350ebd` |
| `wood_table_worn_rough_8k.jpg`  | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/8k/wood_table_worn/wood_table_worn_rough_8k.jpg>  | `00ba5894211b4676c186e95fa85869fb10205e5cc449e1780da6560cd90cfed2` |
| `wood_table_worn_nor_gl_8k.jpg` | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/8k/wood_table_worn/wood_table_worn_nor_gl_8k.jpg> | `d85d6f4fc767dd78e65d471a335bdb5ed376272a538c434e0bcca17ff82ac0dc` |

## Map data

- **What:** the stations and routes in `resources/maps/goteborg.json` and the coast and parks in `resources/js/lib/land.ts`, simplified for the game. The pictures show the older layout: Destination Göteborg 1.15.0 moved the stations and shores afterwards, and the start page was not drawn again. The files as they were then are in git, before that version.
- **Creator:** OpenStreetMap contributors.
- **Licence:** [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- **Address:** <https://www.openstreetmap.org/copyright>
- **SHA-256** when the board was drawn: `goteborg.json` `c41f825a1b582d649b66484070d69b71e4542d746ee10d1564ea478e02873601`, `land.ts` `f19b0e0ffa41ec078634e7eff7193d81fff60ce24c2eb0bf4af1ef30da5cd5ad`.
- **May be published:** yes, with the credit "© OpenStreetMap contributors".
- **To a generator:** no.

## The number on the tram card

- **What:** Familjen Grotesk Bold, `work/familjen-grotesk-700.woff2`. It is the file that `npm run build` writes to `public/build/assets/`.
- **Creator:** The Familjen Grotesk Project Authors.
- **Licence:** SIL Open Font License 1.1.
- **Address:** <https://github.com/Familjen-Sthlm/Familjen-Grotesk>, downloaded by the build from <https://fonts.bunny.net/family/familjen-grotesk>
- **SHA-256:** `e1ebaed103ed999431a836736057a12e8e2d2b1e97d79c751cd1cb75776d5bee`
- **May be published:** yes, the picture without conditions and the font file with its licence.
- **To a generator:** no, there is no need.

## The ship on the ferry card

- **What:** the `ship` symbol of Lucide 0.475.0, `node_modules/lucide-react/dist/esm/icons/ship.js`.
- **Creator:** Lucide Contributors.
- **Licence:** [ISC](https://lucide.dev/license).
- **Address:** <https://lucide.dev/icons/ship>
- **SHA-256:** `39e9916b4a7f2587f9fc8c7fcf51bab5985b88be2e35370cca12795cd7c81e77`
- **May be published:** yes. Copies of the symbol file itself keep the licence text.
- **To a generator:** no, there is no need.

## How the card drawings were made

- **Generator:** OpenAI, model `gpt-image-2.6-sunburst`, quality `high`, 1440 x 2016 px, one picture per prompt, no picture given as input.
- **Date:** 2026-12-22.
- **Terms:** [OpenAI's services agreement](https://openai.com/policies/services-agreement/) gives the customer the output.
- **Changed afterwards:** the colours a little, so that the paper is lighter and less yellow. Saved as lossless WebP.

Prompt for `cards/tram.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: an early 1900s electric tram, a short single car with a raised roof strip, open end platforms with railings, tall arched windows, one trolley pole and four wheels on one open truck, on a short piece of rail. An invented tram, not a copy of a real model. Body painted clear warm yellow (#e6bf26) with cream window frames and dark brown details. No blue on the tram. Blank unlettered panels. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

Prompt for `cards/ferry.webp`:

> Illustration for a printed board game card, portrait format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage transport print coloured by hand. One subject only, seen from the front at an angle, whole and uncut, filling about two thirds of the picture, placed slightly below the middle. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges; the top sixth of the picture is nearly empty paper. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a small double-ended harbour passenger ferry with a rounded bow, one row of large windows, a small wheelhouse in the middle and a short mast, moving through calm water with a small bow wave. An invented vessel, not a copy of a real one. Hull painted turquoise (#26bfd9), white upper parts, warm wooden details. No name on the hull, no flag. Absolutely no text, letters, numbers, logos, emblems, coats of arms, signs with writing, border, frame, people or signature anywhere.

## The lid picture of Destination Göteborg

`resources/js/games/destination-goteborg/lid-448` and `lid-896`, each as `.avif` and `.webp`, are the tram of `cards/tram.webp` without the empty paper above it. They are on the game's box in the lobby, not in the stills. The encoder options are those of `encode.py`. Each quality is the highest whose file is within the limit: one step more is over it. Each file was looked at.

| File           | Quality | Bytes   | Limit   |
| -------------- | ------- | ------- | ------- |
| `lid-448.avif` | 66      | 28,716  | 30,000  |
| `lid-896.avif` | 62      | 95,280  | 100,000 |
| `lid-448.webp` | 82      | 36,960  | 37,500  |
| `lid-896.webp` | 78      | 120,546 | 125,000 |

From the root of the repository, with `magick`, `avifenc` and `cwebp` installed:

```bash
lid() { # width, AVIF quality, WebP quality
    local png target
    png="$(mktemp -d)/lid.png"
    target="resources/js/games/destination-goteborg/lid-$1"
    magick resources/art/landing/cards/tram.webp -crop 1440x1440+0+531 +repage -alpha off -strip \
        -filter Lanczos -resize "$1x$1!" "$png"
    avifenc -q "$2" -s 4 -d 10 -y 444 --cicp 1/13/6 --ignore-exif --ignore-xmp --ignore-profile "$png" "$target.avif"
    cwebp -quiet -q "$3" -m 6 -sharp_yuv -metadata none "$png" -o "$target.webp"
}
lid 448 66 82
lid 896 62 78
```

For another game, change the source, the crop and the target, and find the qualities again. Another version of an encoder can give other bytes.

## Reference only, not delivered

These showed us a light or a style. No part of them is in the picture, and they are not in git.

- Four mood pictures from the same generator, quality `medium`, 1536 x 864 px, 2026-12-22: narrow lamp (chosen for the light), late dusk, warm candle and crisp lamp. May be published: no, there is no need. To a generator: yes.
- The approved mockup of the platform from 2026-12-14, for the style of the cards. May be published: no. To a generator: no.
