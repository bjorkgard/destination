# Sources of the world map, the 3D objects and the card drawings

Every input of the drawn world of Four Fevers: `land.json` and the four pictures `map-*` in `resources/games/four-fevers/`. `map.py` draws them. Then come the 3D objects, `objects.*` in the same folder, which `objects.py` makes, and last the drawings on the cards, `cards.*`.

"To a generator" says whether we may give the input to an image generator. It is our own rule. Nothing in this list was given to one. No part of the map or the objects comes from one, but the card drawings do.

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

The four fevers in three bodies each, living and cured, the broken or overgrown ground under three of them, four pawns, a research station, the markers of the two tracks, four vials, empty and full, and a plane, a boat and a helicopter in eight directions: 71 objects, each with its shadow as a picture of its own. The models, their materials and their light are our own, made in Blender by the scripts. **All rights reserved.** Nothing comes from outside: no model, no texture and no font.

- **What it reads:** `objects_models.py`, which has the models. To measure the contrast it also reads `map-large.webp` and the cities in `map.json`, the colours of `.four-fevers` and `shade-down` in `resources/css/app.css`, and from the code of the page the sizes and places of discs, objects and printed places. None of these changes the pictures.
- **May be published:** yes, by us. While the game is beta the files are not in the public build. The route `four-fevers.map-pictures.show` sends the pictures too, behind the check for beta access, and `objects.json` comes with the page of a match.
- **To a generator:** yes, but there is no need.

On a Mac with Blender 5.2.3 in `/Applications`, and `numpy` and `Pillow` for Python, from the root of the repository:

```bash
python3 -I resources/art/four-fevers/objects.py <folder>
```

It takes 25 to 60 minutes, by what else the computer does, nearly all of it in Blender. The folder gets the sheet without loss as `objects.png`, and `large.png` with every object on the board's colour. A second run does not give exactly the same bytes, since a few pixels of the light differ. The boxes do not count stray pixels, so `objects.json` was the same from two separate runs. On the board's colour 0.02% of the visible pixels of `objects.png` then differed by more than 1 of 255, and none by more than 6. Encoding makes more of it: the AVIF differed by 3 on average and the WebP by 1.6.

The script stops, and leaves the files of the game as they were, when a render is empty or lacks a part of its model, a shadow reaches the edge of its render, a cell is cut off, not what was rendered or not in its place, two cells lie on each other, an outline has less than 1.75:1 to the map or to its printed place, or the number on a marker has less than 4.5:1 to a pixel under it. It also stops when a file is over its limit, has metadata or does not decode to the size in `objects.json`.

Run it again when a model or the light changes. When the board or one of the colours changes, measure today's files again. That takes some seconds and needs no Blender:

```bash
python3 -I resources/art/four-fevers/objects.py --contrast
```

| File           | Size        | Quality | Bytes   | Limit   |
| -------------- | ----------- | ------- | ------- | ------- |
| `objects.avif` | 1440 x 1046 | 58      | 194,843 | 195,500 |
| `objects.webp` | 1440 x 1046 | 84      | 330,232 | 331,000 |
| `objects.json` |             |         | 21,584  |         |

`objects.json` says where the cell of each object and each shadow lies on the sheet. It also says what the cell covers of the board, and where the object itself lies, both in the units of `map.json` from the point where the object stands. These are for an object alone in its city. A marker and a vial have the size that they have in their place.

A vehicle is 40 units long in all eight directions, and its point is its own middle, since the page moves and turns it round that. Number 0 points to the right, and each next one is turned 45 degrees clockwise. It is drawn out like the board, so that a trip down the map looks as long as one across. Its shadow is that of a vehicle that stands on the board, and the page moves it away when it flies. A vehicle has 2 pixels to a unit, since it is never drawn wider than 40 px.

Lowest contrast of the outline, over all bodies and directions, at 0.65 and 0.3125 pixels to a unit and one screen pixel to a point. An object is lit on one side and dark on the other, so what counts is the mean light of its outline. The page draws a dark edge of one pixel round every object, since the bright land is as light as Ember and Static. The outline is measured against that edge and what lies beside it: the darkest, the middle and the lightest pixel within 34 units of a city, each also with the disc of all four fevers, and the ground of its own fever. A marker or a vial is measured at 0.65 only, in its printed place over the darkest, the middle and the lightest pixel of the board there, and an outbreak marker also on the red of the last place. A vehicle is measured at 40 and at 28 px wide, which are its sizes on the page at the two scales, and over the middle of a disc. The goal is 3, and 2.62 with the lamp down. Less than 1.75 on the map or in its place stops the script.

| Object            | On the map | With the lamp down | On its own ground | With the lamp down |
| ----------------- | ---------- | ------------------ | ----------------- | ------------------ |
| Ember, living     | 2.84       | 1.51               | 3.09              | 1.55               |
| Glass, living     | 5.78       | 2.32               | 6.03              | 2.36               |
| Moss, living      | 4.41       | 1.93               | 4.69              | 1.97               |
| Static, living    | 2.31       | 1.39               | 2.71              | 1.45               |
| Ember, cured      | 4.27       | 1.92               | 5.05              | 2.04               |
| Glass, cured      | 3.91       | 1.80               | 4.30              | 1.86               |
| Moss, cured       | 6.19       | 2.35               | 6.51              | 2.39               |
| Static, cured     | 3.51       | 1.75               | 4.19              | 1.84               |
| Pawn, ball        | 5.66       | 2.20               | -                 | -                  |
| Pawn, three-sided | 3.57       | 1.70               | -                 | -                  |
| Pawn, cube        | 6.67       | 2.47               | -                 | -                  |
| Pawn, diamond     | 4.13       | 1.87               | -                 | -                  |
| Station           | 4.57       | 2.07               | -                 | -                  |
| Plane             | 6.28       | 2.47               | -                 | -                  |
| Boat              | 3.82       | 1.88               | -                 | -                  |
| Helicopter        | 5.26       | 2.12               | -                 | -                  |

| In its printed place | Outline | Lamp down | Its number, on the darkest pixel under it |
| -------------------- | ------- | --------- | ----------------------------------------- |
| Outbreak marker      | 5.65    | 2.18      | 9.45                                      |
| Rate marker          | 6.82    | 2.45      | 11.86                                     |
| Vials, empty         | 6.07    | 2.30      |                                           |
| Vials, full          | 6.01    | 2.29      |                                           |

Below the goal are living Ember and Static, and nearly all with the lamp down. Shape, place, number and the dark edge carry the rest. Broken ground is not in the table, since it is no sign of its own.

## The card drawings

The twelve drawings on the cards: the seven roles and the five events. The sources are in `cards/` here, 1536 x 1024 px. The game reads them from one sheet, `cards.avif` and `cards.webp` in `resources/games/four-fevers/`. They are our own drawings. **All rights reserved.** The pictures on the city cards are parts of the map, and the symbols of the roles are drawn in code.

- **May be published:** yes, by us. While the game is beta the files are not in the public build. The route `four-fevers.map-pictures.show` sends the sheet too, behind the check for beta access.
- **To a generator:** yes.

### How they were made

- **Generator:** OpenAI, model `gpt-image-2.6-sunburst`, quality `high`, 1536 x 1024 px, one picture per request, no picture given as input. All roles but the Quarantine Specialist were drawn twice, the second time in other clothes, and the second drawing was chosen. The others were drawn once.
- **Date:** 2027-01-01.
- **Terms:** [OpenAI's services agreement](https://openai.com/policies/services-agreement/) gives the customer the output.
- **Changed afterwards:** each colour channel was scaled so that the empty paper is (252, 252, 250). Saved as WebP quality 95 without metadata.

SHA-256:

- `cards/contingency-planner.webp`: `73398ca4a6c88b18f152d19cb020e11d2eb5affa0dca3993585c05f6409b7be7`
- `cards/dispatcher.webp`: `fd66ffa210cfc39f0755b737930b609c93d106fd5bb6e990b4e6bcdb3ce30127`
- `cards/medic.webp`: `84d8a28d2ef351c880b7e9539e09b0e8fb9cfc705d915cb086c8d56de5d97e04`
- `cards/operations-expert.webp`: `2377ddb611f1ca4c89683b795f8930308e647d138fbd6a08deedd30cb4c9ae71`
- `cards/quarantine-specialist.webp`: `210e5bec1e187941fb8d23303d84241db3995c99a0b27e425dbfd4a3a03cb0d3`
- `cards/researcher.webp`: `0c1504347751578ef75b562576b323612190b2dd0dd8f941d4cd981a6cd13250`
- `cards/scientist.webp`: `2a4f5b61fe78ccc5f0b11795350daed8d0f84a9fe3b4e7c34d8a1d6045b3feef`
- `cards/airlift.webp`: `85fc74608b40891f3423d130a5bfbe20dd472cfaccf4b14bbbdb9cbe878fc3a2`
- `cards/forecast.webp`: `fed621e6c4f37d22db3ce8d5d0ffe5df23778d37f6cd0788a69ac1958b8e49c9`
- `cards/government-grant.webp`: `516ce6080fbc127d0ef90dda3f11872465b0feed6384bef589493ec91606bd5b`
- `cards/one-quiet-night.webp`: `a873d576f18714636e32bf130a3546dafcf3ebd9a162aa4191a6b8ab98757360`
- `cards/resilient-population.webp`: `2701fe74240fb8ee327c3bb62815439ba2f010cea5c372f25a89976cac622049`

Prompt for `cards/contingency-planner.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One person only, head and shoulders with the hands near the chest, whole head uncut with a clear band of empty paper above it, in the middle of the picture, head and shoulders filling most of its height, calm and friendly face, looking slightly to the side. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a planner in his sixties with a short grey beard, round glasses and a burgundy waistcoat over a rolled-up pale grey shirt, holding a thick folder with blank coloured tabs against his chest. An invented person who resembles nobody real. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/dispatcher.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One person only, head and shoulders with the hands near the chest, whole head uncut with a clear band of empty paper above it, in the middle of the picture, head and shoulders filling most of its height, calm and friendly face, looking slightly to the side. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a dispatcher, a woman in her thirties with dark brown skin and short curly hair, wearing a headset with a small microphone and a forest green knitted jumper, one hand on the headset. An invented person who resembles nobody real. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/medic.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One person only, head and shoulders with the hands near the chest, whole head uncut with a clear band of empty paper above it, in the middle of the picture, head and shoulders filling most of its height, calm and friendly face, looking slightly to the side. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a field medic, a woman in her forties with a tied-back red-blonde ponytail, a plain turquoise jacket without any marking, a stethoscope round her neck and a rolled white bandage in her hands. An invented person who resembles nobody real. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/operations-expert.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One person only, head and shoulders with the hands near the chest, whole head uncut with a clear band of empty paper above it, in the middle of the picture, head and shoulders filling most of its height, calm and friendly face, looking slightly to the side. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a building expert, a broad man in his forties with light brown skin and a moustache, a plain white safety helmet and a brick-red work jacket, holding a rolled blank drawing under one arm. An invented person who resembles nobody real. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/quarantine-specialist.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One person only, head and shoulders with the hands near the chest, whole head uncut with a clear band of empty paper above it, in the middle of the picture, head and shoulders filling most of its height, calm and friendly face, looking slightly to the side. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a quarantine specialist, a young East Asian man in a deep blue protective suit with the hood folded down and a clear face shield pushed up on his forehead, one gloved hand raised with an open palm. An invented person who resembles nobody real. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/researcher.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One person only, head and shoulders with the hands near the chest, whole head uncut with a clear band of empty paper above it, in the middle of the picture, head and shoulders filling most of its height, calm and friendly face, looking slightly to the side. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a researcher, an elderly South Asian woman with silver hair in a bun, a mustard yellow cardigan and reading glasses on a cord, holding an open old book with blank pages. An invented person who resembles nobody real. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/scientist.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One person only, head and shoulders with the hands near the chest, whole head uncut with a clear band of empty paper above it, in the middle of the picture, head and shoulders filling most of its height, calm and friendly face, looking slightly to the side. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a laboratory scientist, a woman in her twenties with a dark blunt fringe and freckles, a pale violet laboratory coat over a dark grey jumper and clear goggles, holding up a round glass flask of glowing amber liquid. An invented person who resembles nobody real. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/airlift.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One simple scene only, whole and uncut, wide and low in the middle of the picture, filling about two thirds of its width, with large clear shapes that can be read when the picture is very small. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a sturdy invented transport helicopter without any marking, painted warm orange and cream, flying over a low line of hills and carrying one wooden crate under it on a long rope. No people. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/forecast.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One simple scene only, whole and uncut, wide and low in the middle of the picture, filling about two thirds of its width, with large clear shapes that can be read when the picture is very small. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a brass telescope on a wooden tripod on a small hill at dusk, pointed at a bank of large storm clouds that rolls in, with a few stars above. No people. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/government-grant.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One simple scene only, whole and uncut, wide and low in the middle of the picture, filling about two thirds of its width, with large clear shapes that can be read when the picture is very small. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a small new research station, a white wooden house with a light blue roof and one lit window, half surrounded by scaffolding, with a crane that lowers the last roof beam. No people. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/one-quiet-night.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One simple scene only, whole and uncut, wide and low in the middle of the picture, filling about two thirds of its width, with large clear shapes that can be read when the picture is very small. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a small sleeping town of old houses by still water under a large pale moon, all windows dark but one, soft deep blue night, mirrored in the water. No people. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

Prompt for `cards/resilient-population.webp`:

> Illustration for a printed board game card, landscape format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One simple scene only, whole and uncut, wide and low in the middle of the picture, filling about two thirds of its width, with large clear shapes that can be read when the picture is very small. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light comes from the top left, warm highlights, shadows with colour in them, never pure black. Subject: a small group of five invented townspeople of different ages standing close together shoulder to shoulder on a square, seen from the front, in bright coats and scarves, one of them with a child on the shoulders. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, signs with writing, border, frame or signature anywhere.

### How the sheet is made

Four cells across and three down, each 480 x 320 px, in the order of `CELLS` in `resources/js/games/four-fevers/components/card-picture.tsx`. Each quality is the highest whose file is within the limit. From the root of the repository, with `magick`, `avifenc` and `cwebp` installed:

```bash
sheet="$(mktemp -d)/cards.png"
(cd resources/art/four-fevers/cards && magick montage \
    contingency-planner.webp dispatcher.webp medic.webp operations-expert.webp \
    quarantine-specialist.webp researcher.webp scientist.webp airlift.webp \
    forecast.webp government-grant.webp one-quiet-night.webp resilient-population.webp \
    -alpha off -filter Lanczos -resize '480x320!' -tile 4x3 -geometry +0+0 -depth 8 -strip "$sheet")
avifenc -q 73 -s 4 -d 10 -y 444 --cicp 1/13/6 --ignore-exif --ignore-xmp --ignore-profile "$sheet" resources/games/four-fevers/cards.avif
cwebp -quiet -q 88 -m 6 -sharp_yuv -metadata none "$sheet" -o resources/games/four-fevers/cards.webp
```

Another version of an encoder can give other bytes. `page.json` has a short hash of each file, so regenerate that too, as for the map.

| File         | Size       | Quality | Bytes   | Limit   |
| ------------ | ---------- | ------- | ------- | ------- |
| `cards.avif` | 1920 x 960 | 73      | 294,191 | 300,000 |
| `cards.webp` | 1920 x 960 | 88      | 364,572 | 375,000 |

## The front picture

`front.py` makes the still of the open box for the front page: wide, 2560 x 1440, and tall, 1080 x 1920. The page reads eight files of it in `resources/games/four-fevers/`. The lid in the scene is plain card until its drawing, a square `lid.webp`, lies beside the script. In the wide picture the box and every piece lie between 52 and 90% of the width, because the page puts text on the left and crops both sides in a narrow window.

| Input                                                                                      | Where it comes from                                                                                                | Licence                   |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| The board: `map-large.webp`, `map.json`, and the shapes of the fevers in `fever.tsx`       | Our own, see above. The script draws the routes and the cities over the map, without names                         | Ours, all rights reserved |
| The fevers, the pawns, the station, the plane and the boat                                 | Our own models in `objects_models.py`                                                                              | Ours, all rights reserved |
| The box, the lid and the two decks                                                         | Our own, made in the script                                                                                        | Ours, all rights reserved |
| The wood: `wood_table_worn_*_8k.jpg` in `resources/art/landing/work/`, which is not in git | Wood Table Worn, Poly Haven. `resources/art/landing/SOURCES.md` has the address, and `scene.py` checks the SHA-256 | CC0                       |

- **May be published:** yes, by us, when the game is released.
- **To a generator:** no, there is no need. None made the scene. The drawing on the lid comes from one, see below.

Run `npm run build` first, because `map.py` reads the font of the page. Then, from the root of the repository:

```bash
python3 -I resources/art/four-fevers/front.py try <folder for the pictures>
```

`check` only looks at the places, in about 10 seconds, and `final` makes the full size. The script stops when the box or a piece is not in its room in the picture, when something lies where the text goes, or when text would have less than 4.5:1 there.

The full size took 14 minutes for both. Then, with `magick`, `avifenc` and `cwebp` installed and `folder` set to the same folder:

```bash
front() { # shape, width, height, AVIF quality, WebP quality
    local png target
    png="$(mktemp -d)/front.png"
    target="resources/games/four-fevers/front-$1-$2"
    magick "$folder/$1.png" -alpha off -strip -filter Lanczos -resize "$2x$3!" -depth 8 "$png"
    avifenc -q "$4" -s 4 -d 10 -y 444 --cicp 1/13/6 --ignore-exif --ignore-xmp --ignore-profile "$png" "$target.avif"
    cwebp -quiet -q "$5" -m 6 -sharp_yuv -metadata none "$png" -o "$target.webp"
}
front wide 1280 720 83 92
front wide 2560 1440 79 89
front tall 720 1280 85 92
front tall 1080 1920 86 92
```

Each quality is the highest whose file is within the limit, and at most 92. Another version of an encoder can give other bytes.

| File                   | Size        | Quality | Bytes   | Limit   |
| ---------------------- | ----------- | ------- | ------- | ------- |
| `front-wide-1280.avif` | 1280 x 720  | 83      | 123,081 | 130,000 |
| `front-wide-1280.webp` | 1280 x 720  | 92      | 137,610 | 162,500 |
| `front-wide-2560.avif` | 2560 x 1440 | 79      | 259,319 | 260,000 |
| `front-wide-2560.webp` | 2560 x 1440 | 89      | 296,228 | 325,000 |
| `front-tall-720.avif`  | 720 x 1280  | 85      | 89,821  | 90,000  |
| `front-tall-720.webp`  | 720 x 1280  | 92      | 102,130 | 112,500 |
| `front-tall-1080.avif` | 1080 x 1920 | 86      | 158,210 | 160,000 |
| `front-tall-1080.webp` | 1080 x 1920 | 92      | 177,036 | 200,000 |

## The lid picture

The drawing on the lid of the box. The source is `lid.webp` here, 1440 x 1440 px, which `front.py` puts on the box of the front picture. The game's box in the lobby takes `lid-448` and `lid-896`, each as `.avif` and `.webp`, which wait in `resources/games/four-fevers/release/` until the game is released. It is our own drawing. **All rights reserved.**

- **May be published:** yes, by us, when the game is released.
- **To a generator:** yes.

### How it was made

- **Generator:** OpenAI, model `gpt-image-2.6-sunburst`, quality `high`, 1440 x 1440 px, one picture, no picture given as input. It was used, and no second one was drawn.
- **Date:** 2027-01-01.
- **Terms:** [OpenAI's services agreement](https://openai.com/policies/services-agreement/) gives the customer the output.
- **Changed afterwards:** each colour channel was scaled so that the empty paper is (252, 252, 250). The drawing was scaled to 95% with paper round it. Saved as WebP quality 95 without metadata.

SHA-256:

- `lid.webp`: `6c73190e58478a27084c37b07a00e2f829975af9d1abb5927de76aea714ddfbf`

Prompt:

> Illustration for the lid of a printed board game box, square format. Precise thin ink drawing with delicate cross-hatching and layered watercolour glazes, like an engraved vintage print coloured by hand. One subject only, whole and uncut, filling most of the picture, with large clear shapes that can be read when it is small: an old globe in deep blue on a low brass stand, and a small cream propeller plane flying round it. Four strange invented growths sit on the globe, far apart: a spiky ember-orange ball, a cluster of pale blue crystals, a mound of bright green moss and a broken violet ring. Behind it only a loose pale watercolour wash that fades completely to warm off-white paper (#fbf9f4) well before all four edges. Light from the top left, warm highlights, shadows with colour in them, never pure black. No people. Absolutely no text, letters, numbers, logos, emblems, flags, crosses, border, frame or signature anywhere.

### How the files are made

The encoder options are those of the lid picture of Destination Göteborg in `resources/art/landing/SOURCES.md`. Each quality is the highest whose file is within the limit.

| File           | Quality | Bytes   | Limit   |
| -------------- | ------- | ------- | ------- |
| `lid-448.avif` | 65      | 29,676  | 30,000  |
| `lid-896.avif` | 61      | 97,322  | 100,000 |
| `lid-448.webp` | 82      | 36,184  | 37,500  |
| `lid-896.webp` | 79      | 122,388 | 125,000 |

From the root of the repository, with `magick`, `avifenc` and `cwebp` installed. The first step needs the generator's original, which is not in git:

```bash
original=<the generator's PNG>
work="$(mktemp -d)"

# lid.webp: the corner of the original gives the colour of its paper.
read -r r g b <<<"$(for c in r g b; do magick "$original" -crop 40x40+1390+10 +repage -resize '1x1!' -format "%[fx:mean.$c]\n" info:; done |
    awk '{ printf "%.17g ", (NR < 3 ? 252 : 250) / 255 / $1 }')"
magick "$original" -channel R -evaluate multiply "$r" -channel G -evaluate multiply "$g" -channel B -evaluate multiply "$b" +channel \
    -gravity center -background '#fcfcfa' -resize 1368x1368 -extent 1440x1440 -strip -depth 8 "$work/lid.png"
cwebp -quiet -q 95 -metadata none "$work/lid.png" -o resources/art/four-fevers/lid.webp

lid() { # width, AVIF quality, WebP quality
    local png="$work/lid-$1.png" target="resources/games/four-fevers/release/lid-$1"
    magick resources/art/four-fevers/lid.webp -alpha off -strip -filter Lanczos -resize "$1x$1!" "$png"
    avifenc -q "$2" -s 4 -d 10 -y 444 --cicp 1/13/6 --ignore-exif --ignore-xmp --ignore-profile "$png" "$target.avif"
    cwebp -quiet -q "$3" -m 6 -sharp_yuv -metadata none "$png" -o "$target.webp"
}
lid 448 65 82
lid 896 61 79
```

Another version of an encoder can give other bytes.

## The avatars

`vial.svg` and `helicopter.svg` in `resources/games/four-fevers/release/avatars/` are our own drawings, made by hand in the manner of the 12 general ones. **All rights reserved.** They wait there until the game is released, because built files are public.
