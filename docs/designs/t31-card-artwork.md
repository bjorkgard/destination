# New card artwork

Task T31, issue [#32](https://github.com/bjorkgard/destination/issues/32). Branch `feat/card-artwork`.

## ELI5

The game has nine kinds of cards: six trams, a ferry, a bike and a taxi. Today their pictures are simple shapes drawn by code.

They become nine real watercolour drawings with fine ink lines, in the style you chose for the front page.

Two of the nine are already made: the yellow tram and the ferry on the front page. Seven are left.

An image generator draws them, as it drew the first two. You see all nine together and approve them before they go into the game.

The pictures in your hand get taller, because a watercolour in a strip as low as today's is cut off at the roof and the wheels.

The number or symbol stays on every card. No rules change, and only people with beta access see it.

## Before → after

|                           | Before                                   | After                                                     |
| ------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| Card picture              | Flat shapes in SVG with a blur filter    | Ink and watercolour, one drawing for each of the 9 types  |
| Picture on an open card   | 44 px high, only the front of a tram     | 44 px high, the vehicle nearly whole                      |
| Picture in the hand       | 24 px high                               | 44 px high                                                |
| Front page and game       | Two different yellow trams and ferries   | The same tram and the same ferry                          |
| Code                      | 11 files, 482 lines, 9 filters on a page | One small component and 36 picture files                  |
| Loaded for the 9 pictures | Nothing extra                            | About 100 KB on a normal screen, 350 KB on a sharp screen |

## Why it matters

Cards are what a player looks at most after the board. T32 (the fanned hand, the piles) cannot start without this art.

## What caused this work

T31 is next in `TODOS.md`. Its blocker, T14, is done. T17 made the first two drawings and left the other seven to this task.

## Big decisions

1. **Make the drawings with OpenAI's generator, for at most 5 US dollars.** Pick: yes. It is the same model and the same prompt text as the two finished cards, so the nine belong together. One finished-size picture cost 0.06 dollars in T17. Seven cards with four tries each is about 1.70 dollars. The 25 dollars you approved for T17 were for that task, so this needs a new yes. The other way is to hire an illustrator: safer originality, but weeks and far more money, and the two finished cards would have to be redrawn.
2. **You approve the nine drawings before they go into the game.** Pick: yes. You get one sheet with all nine, large and at the real sizes. Taste is yours, and a new try costs cents at that point.
3. **The hand's pictures become 44 px high instead of 24.** Pick: 44. Tried with four drawings: at 24 px roof and wheels are cut off, at 44 px each vehicle can be recognised. The hand gets 20 px higher in each row, so the board gets 20 px less on a computer. T32 replaces this hand anyway. The other way is a separate simplified drawing for 24 px: seven to nine more pictures for a layout that is about to go.
4. **The blue tram on line 3 is blue all over, with a dark roof and no white or cream band.** Pick: yes. Real trams in Göteborg are blue and white, and the task says no livery may be copied. The line's colour is blue, so the colour itself has to stay.
5. **Bigger outcome (recommended off): cards that live.** Each drawing in layers, so that wheels roll, the ferry rocks and the lamp of the taxi lights up when you draw the card. It would make a draw feel like an event. It takes layered art for nine cards and an animation for each. T34 (effects) is the place for it.

## Implementation plan

The problem: the card pictures are flat code drawings that do not match the painted board or the front page. The one idea: nine drawings made from one prompt, shown by one small component. Added: seven source drawings, 36 encoded files, a test for them and one for the component. Deleted: the nine SVG drawings, their shared parts and the page's watercolour filters. No new packages, no server code, no change in rules or map data.

### Owner's words

- Nathanael, 2026-12-25: "Create a branch for issue #32 and start a review" → does it

### Day one

The first build is this branch, run locally. After the merge and a deploy it is on the site, for people with beta access.

| Action                        | Frequency    | Source        | Feature                                   | Route                                                         | First build | Check                                                            |
| ----------------------------- | ------------ | ------------- | ----------------------------------------- | ------------------------------------------------------------- | ----------- | ---------------------------------------------------------------- |
| See which cards you hold      | Every turn   | owner words 1 | Drawings in the hand                      | `/games/destination-goteborg`, then a game against three bots | This branch | Each of the nine types can be named from its tile                |
| Choose an open card           | Most turns   | owner words 1 | Drawings on the open cards                | The same match                                                | This branch | The vehicle is nearly whole, and the badge is clear              |
| See which cards you lack      | Often        | owner words 1 | Empty types at half strength              | The same match                                                | This branch | An empty type is told apart from one you hold                    |
| Look at your cards on a phone | Often        | owner words 1 | The same drawings, sharp                  | The same match at 375 x 812                                   | This branch | No picture is blurred or wider than its tile                     |
| Play on a slow connection     | Now and then | owner words 1 | Badge, count and name without the picture | The same match, pictures blocked                              | This branch | The game can be played, and nothing moves when a picture arrives |

### Prior art & build-vs-reuse

- **What exists:** `resources/art/landing/cards/tram.webp` and `ferry.webp` (1440 x 2016 px, approved style C), their full prompts in `resources/art/landing/SOURCES.md`, and trial drawings of the orange tram and the taxi at two thirds of that size. The lid pictures and the board map show how files are encoded, credited, imported and tested.
- **Reuse:** the two drawings, the prompt, the encoder options, the `<picture>` pattern of `board-ground.tsx`, the `import.meta.glob` pattern of `lid-files.ts`. The two trials are drawn again at full size.
- **Strongest evidence against:** T32 rebuilds the hand and the open cards soon. The drawings and `CardArt` stay; only the two places that use them change.
- Nothing was searched for outside the repository: the style and the tool were decided in T17.

### What was measured

On 2026-12-25, from the drawings of T17 on this Mac.

| Question                                                      | Result                                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Do four drawings read at 62 x 44 px, whole width?             | Yes, looked at by Claude: colour, shape and front are clear                |
| The same in 100 x 24 px                                       | No: only a band of the body is left                                        |
| Can a 48 px strip of a 120 px card be told apart?             | Yes for these four, by colour and shape. T32 puts the number in the corner |
| Size of 240 x 336 px, AVIF quality 70 / WebP 82               | 11 to 12 KB / 12 KB                                                        |
| Size of 480 x 672 px, AVIF quality 70 / WebP 82               | 38 to 41 KB / 41 to 42 KB                                                  |
| Size of one 1440 x 2016 px source, lossless / WebP quality 95 | 3.4 MB / 0.9 to 1.0 MB                                                     |
| Not tried                                                     | The bike, the lines 3, 4, 5 and 8, and anything in a real browser or phone |

### The nine subjects

The prompt text of T17 stays word for word. Only the sentences after "Subject:" change. The colours are the types' colours in `resources/css/app.css`. Every vehicle is invented, has no brand, sign or writing, and points to the right like the two finished ones.

| Type  | Colour    | Subject                                                                                                                                          |
| ----- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | `#e6bf26` | Done: early 1900s car with open platforms                                                                                                        |
| 2     | `#f28026` | Boxy 1960s single car, raked flat front, diamond pantograph, cream upper half (the trial's prompt)                                               |
| 3     | `#408cff` | 1930s streamlined single car, rounded front with one large headlamp. Clear blue all over, dark graphite roof, brass details, no white, no stripe |
| 4     | `#33b359` | 1980s two-section car with a bellows, upright front with two square lamps. Green, with a dark window band                                        |
| 5     | `#f25959` | Modern low-floor tram, three sections, round nose and large windscreen. Coral red, with dark glass                                               |
| 8     | `#b380ff` | The newest: long, low, smooth, a tall curved windscreen and a slim line of light. Violet, with dark glass                                        |
| Ferry | `#26bfd9` | Done: small double-ended harbour ferry                                                                                                           |
| Bike  | `#ff80bf` | Sturdy city bike with step-through frame, basket and mudguards, on its stand. Pink, the wash behind it pale grey-green. No rider                 |
| Taxi  | `#ffffff` | Boxy white estate car with a blank roof light, grey-blue wash (the trial's prompt)                                                               |

### Files

| File                                                                         | Change                                                                                                          |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `resources/art/destination-goteborg/cards/*.webp`                            | New: seven source drawings, 1440 x 2016 px, WebP quality 95                                                     |
| `resources/art/destination-goteborg/SOURCES.md`                              | Prompts, model, date, terms, colour change, SHA-256, the encode command, a table of the files                   |
| `resources/js/games/destination-goteborg/cards/<type>-{240,480}.{avif,webp}` | New: 36 files                                                                                                   |
| `components/game/card-art.tsx` in the module                                 | New: `CardArt`, a `<picture>` that fills the box it gets                                                        |
| `components/game/card-art/` in the module                                    | Deleted, all 11 files, with `WashFilters`                                                                       |
| `hand.tsx`, `draw-panel.tsx`, `pages/games/show.tsx` in the module           | New sizes, no `isFront`, no `WashFilters`                                                                       |
| `card-art.test.ts` beside it, `CardArtTest.php` beside `BoardMapTest.php`    | New, see "Tests"                                                                                                |
| `resources/markdown/credits.en.md` and `credits.sv.md`                       | The nine drawings in the game, their generator and terms                                                        |
| `README.md`, `docs/images/match.webp`                                        | "What is coming" loses the line, "What you can do today" gets one, new picture of a match with invented players |
| `TODOS.md`, `table-design.md`                                                | T31 ticked with what was done and left out, row for `card-art/*` corrected                                      |
| Manifest and both changelogs, `VERSION`                                      | Destination Göteborg 1.11.0, Game Room 0.5.22.0                                                                 |

### Steps

1. **Draw.** Reuse the small script of T17, with its own cost log and a hard stop at 5 dollars, counting an unknown answer as 0.40. Two tries for each of the seven, then more only for those that fail the check in step 2. If the trams drift apart in style, give the generator our own yellow tram as a reference; `SOURCES.md` allows that.
2. **Check each drawing.** Whole vehicle, points right, light from the top left, no writing or emblem, wash gone before the edges, colour near the type's colour, not like a real tram of Göteborg or a brand. The line 3 tram is compared with photos of the city's trams.
3. **Even out.** Scale the three colour channels so that the empty paper at the top is `card-stock` (`#fcfcfa`), as was done for the first two. Save as WebP quality 95.
4. **Stop: you look.** One sheet with all nine at 480 px, at 120 px, as 62 x 44 px crops, as 48 px strips, and in greyscale. Nothing goes on before your yes.
5. **Encode.** One loop in `SOURCES.md`, as for the lid pictures: Lanczos, AVIF 4:4:4 and WebP. The highest quality at which every file is within 13 KB (240 AVIF), 45 KB (480 AVIF), and a quarter more for WebP. The yellow tram and the ferry are encoded from the front page's files, which stay where they are.
6. **`CardArt`.** `import.meta.glob` for the files, a `<source>` for AVIF, `<img>` with WebP, `sizes="160px"`, `alt=""`, not draggable, `aria-hidden`, on `card-stock`. The picture covers its box, with one shared vertical position so that a low box shows the vehicle and not the empty paper. A 5:7 box shows all of it, which is what T32 needs as the `face` of `PlayingCard`.
7. **Use it.** Open cards: 44 px high, full width. Hand: 44 px high, at most 64 px wide, centred. Badge, count and names stay as they are. Empty types stay at half strength.
8. **Finish.** Versions, changelogs, documents, picture, Pint, `graphify update .`, all suites.

### What can fail

| Failure                                    | What happens                                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| A picture is slow or does not load         | The box keeps its size and shows bare card stock. Badge, count and name are text or SVG and are there       |
| A file is missing                          | The component test fails, before a merge                                                                    |
| The generator paints letters or a badge    | The drawing is rejected in step 2                                                                           |
| The generator is down or the model is gone | Stop and tell you. No switch to another model without a yes, since the style could change                   |
| The spending limit is reached              | The script stops. You decide                                                                                |
| Two trams look alike in small size         | The number badge tells them apart, as today. The greyscale row on the sheet shows it before the approval    |
| The higher hand makes the board too low    | Measured at 1280 x 720 and 1024 x 768. If the board no longer fits, the hand goes to 36 px and you are told |

### Tests

- **`card-art.test.ts`:** each of the nine types in `VEHICLE_TYPES` gives both formats in both sizes, and no two types share a file. The picture is hidden from screen readers and has an empty `alt`.
- **`CardArtTest.php`:** all 36 files have the right width and height, are within their bytes and hold no EXIF or XMP, like the test of the board map. The seven sources match the SHA-256 in `SOURCES.md`.
- **Existing suites:** game page, module boundary, version guard, documents.
- **By eye, in a browser:** a match at 375, 768, 1024, 1280 and 1440 px: hand, open cards, a taxi that cannot be taken, an empty type, a card being sent, larger text, forced colours. In Chrome and one WebKit browser.
- **Done when:** in a screenshot at 375 px, each of the nine types can be named from its tile, and `rg "WashFilters|isFront"` finds nothing in `resources/js`.

### What it won't do yet

- The card's 6% border. The design language lists it under T31, but it belongs to a whole card, and the hand and the open cards show only a low picture until T32.
- The fan, the piles and the draw animation: T32 and T34.
- A card back: T32. Nothing in the game shows one today.

### Alternatives

- **Better SVG drawings by hand.** Small files, sharp at every size. Not chosen: the task asks for watercolour, and the front page already shows the painted tram and ferry.
- **A pre-cut second crop for small sizes.** Sharper framing for each vehicle, but 36 more files. The shared position worked for the four drawings tried. If the bike needs its own, it gets one number in the component.
- **Wait and do it with T32.** One change of the hand instead of two. Not chosen: art and layout are easier to judge apart, and T32 depends on this.

### Trade-offs

- The game loads 100 to 350 KB more the first time. The files are cached after that.
- Generated art cannot be made again exactly. That is why the sources are kept, at about 7 MB in a repository of 18 MB.
- The board is 20 px lower on a computer until T32.
- Nine generated drawings will differ slightly in detail, more than nine from one illustrator's hand.

### What can't be undone

- The money for the pictures, at most 5 US dollars.
- About 7 MB of source drawings stay in the git history after a revert.
- The prompts are sent to OpenAI. They hold descriptions of vehicles, no player data and no map data.

### What's still uncertain

- Whether the seven new drawings match the first two. Two trials did, at a smaller size. Step 4 settles it.
- Whether the bike reads at 44 px, since it is mostly thin lines. If not, it gets a thicker frame in the prompt.
- Whether the picture model still gives the same style as on 2026-12-22.
- The price per picture comes from T17's log, which counts tokens at 30 dollars per million. The invoice was not checked.

## Review record

- No other model read this plan. The reader (`gpt-6.3-astra` through Codex) had reached its usage limit on 2026-12-25, and it opens again on 2026-12-28.
- Changed after the first gate, by the writer: the day-one table, and why the 6% border waits.
