# 3D objects on the board of Four Fevers

This plan replaces the first one for T62. That one gave thin glass badges seen from straight above, and the owner turned them down: "All objects on the board shall be 3D object that makes the board game come to life."

## ELI5

The map stays as it is, flat and seen from above. On it stand real things: thorny coal for Ember, sharp crystals for Glass, a rotting growth for Moss and a broken ring for Static. Pawns and research stations stand there too.
Everything is modelled in Blender and turned into small pictures beforehand. The page puts the right picture in the right place, with its shadow under it. Your phone never has to do any 3D work, only show pictures.
New pieces fall down onto the board, and treated pieces shrink away. A cured fever turns grey and breaks apart.
On a phone that shows the whole map, each fever in a city is one larger object with a number beside it.
The rules of the game do not change.

## Before → after

| What                     | Today on `main`                   | After                                                           |
| ------------------------ | --------------------------------- | --------------------------------------------------------------- |
| Fevers                   | Flat symbols, 12 to 15 px         | Standing objects with shadows, up to 40 px on a map 800 px wide |
| Three of a fever         | Dark symbols on a coloured square | Three objects on cracked, burnt or overgrown ground             |
| A cured fever            | Looks as before on the map        | Grey and broken, known by its shape too                         |
| Pawns and stations       | Flat shapes of 9 to 14 px         | Turned playing pieces, and a house with a lit window            |
| More than fits in a city | Everything gets smaller           | One object for each fever, with its number                      |
| Whole map on a phone     | A symbol with the number in it    | One object for each fever, with its number beside it            |
| A picked or free city    | A square line round it            | A ring on the ground round it, whole, dashed or dotted as today |
| Pressing                 | Up to 22 px from the city         | The same, and also anywhere on the objects of the city          |
| Picture missing          | -                                 | The flat symbols, in the same places                            |

## Big decisions

1. **Prepared pictures, not live 3D.** Pick: yes. The map is flat, so every city is seen from the same angle and one picture of each object fits everywhere. Live 3D would let objects turn, but costs a phone much more and makes glass and shadows look simpler.
2. **You see the pasted board before any page code.** Pick: yes. The pictures you approved are one single render, where the lamp is stronger in the middle and shadows fall over everything. Prepared pictures all have the same light. So step 1 puts the board together from the separate pictures, just as the page will, and you judge that.
3. **Pawns and stations move from T63 to T62.** Pick: yes, since you asked for all objects on the board. T63 keeps the cards, the role cards, the portraits, the mark of each role on its pawn, and the one table. Vehicles stay in T64 and are drawn in this style.
4. **Four pawns for four seats, told apart by the shape of the head:** ball, three-sided, cube and diamond, as the flat ones. Pick: yes. Two of them are new, and so is a city with three or four pawns.
5. **On the whole map on a phone the pawns stand in front of the fevers, and your own is the largest.** Pick: yes. They were hard to see in the last pictures. Step 1 shows it.
6. **Numbers are never under 12 px.** Pick: yes, the design already says so. In the last pictures they were 10 to 12 px on a phone when a city was crowded. The number may then lie over a part of its object.
7. **Pieces are shown one by one from half scale, 600 px of map width.** Pick: yes. Today it is from 828 px. A tablet then shows every piece on the whole map. Below that each fever has a number.
8. **Optional extra (recommended off): pieces that move a little while they wait,** such as crackling coal or dripping slime. It would bring more life, but up to 96 pieces lie on the map, and it needs a speed check of its own. It fits T65.

## Implementation plan

The problem: the objects must look solid at 25 to 40 px, be counted at a glance and run smoothly on a phone. The one idea: one rule says what stands where in a city, and both the pictures in Blender and the page follow it. The approved models are already made. The page's search for free places for pawns goes away, because pawns and stations get fixed places in that rule. The movement that is built is kept and adjusted. Nothing in the rules of the game, the database or the dependencies changes.

### What there is to use

- `.claude/scratch/t62-disease-pieces/look3d/`: the models (`things.py`, `ground.py`), the light and camera (`scene.py`), the rule for places (`layout.py`) and the side of each name (`names.json`). This was a local folder for drafts. Since step 2 the models are in `resources/art/four-fevers/`.
- Built on this branch and not committed: the protected address for the picture, loading it with the flat symbols as a stand-in, and the movement in `use-piece-moves.ts`. These stay. The flat pieces in `pieces.webp`, `pieces.py` and `PieceArt` are replaced.

### Steps

Each step ends with a stop, and the next one waits for the owner.

1. **The pieces apart, and the board put together from them.** No page code.
    - Render each object alone on clear ground: four fevers, living and cured, in three bodies each (24), broken ground living and cured (8), four pawns and one station. 37 objects, and a shadow for each as a picture of its own.
    - Put the approved board together from them at 800 px, at 1200 px, and on a phone, also with 40 cities full, three and four pawns in a city, and numbers of at least 12 px.
    - Count it blind again, and compare it with the approved pictures.
2. **The art script and the file.** Move the models into `resources/art/four-fevers/`, in place of `pieces.py`. One script writes one sheet as AVIF and WebP, and `SOURCES.md` says how. Tests check that every cell has its object, that nothing is cut off, the weight, and the contrast of living and cured against each ground.
3. **The page draws them.** `lib/city-picture.ts` gets the rule for places and loses the search for free places. `world-map.tsx` draws in this order: ground, rings, shadows, objects from the back to the front, numbers, names. Names get their new places in `map.json`, checked by a script for both languages at 0.55, 0.60, 0.67, 0.75 and 1.00. The drawing of the map keeps trees and peaks away from names, so `map.py` runs again and the map pictures are made anew. The table of places in `table-design.md` section 2 follows, since `CityMapTest.php` compares the two. A press on an object means its city.
4. **Movement.** Pieces fall from above while their shadow grows, and dissolve as before. When a city goes over from single pieces to a number, or back, it changes at once.
5. **Finish.** Version 1.11.0, both changelogs (the texts written for the flat pieces are replaced), `table-design.md` sections 2, 9, 10 and 12, `TODOS.md` for T62 and T63, `graphify update .`, Pint and all test suites.

### Files

| File                                                               | Change                                                      |
| ------------------------------------------------------------------ | ----------------------------------------------------------- |
| `resources/art/four-fevers/`                                       | The models, the light and the script. `pieces.py` goes      |
| `resources/games/four-fevers/pieces.avif`, `pieces.webp`           | The sheet, WebP for browsers without AVIF                   |
| `resources/games/four-fevers/map.json`, `map-*.avif`, `map-*.webp` | New places for the names, and the drawing made again        |
| `MapPictureController.php`, `MatchController.php`                  | One more file, for testers only as before                   |
| `lib/city-picture.ts`, `lib/map-view.ts`                           | The rule for places, and the scale where numbers take over  |
| `components/piece-art.tsx`, `world-map.tsx`                        | Objects, shadows, rings, numbers and presses                |
| `components/use-piece-moves.ts`                                    | Shadows, and cities that change between pieces and a number |
| `pawn.tsx`                                                         | No change. The flat mark stays in seats, sheets and lists   |

### Failures

| What happens                                 | What the player sees                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| The picture has not come, or fails           | Flat symbols, pawns and stations in the same places. Play goes on                  |
| The player asks for more contrast            | The same flat symbols, and the picture is not loaded                               |
| Less movement is asked for                   | Everything is simply in its place                                                  |
| Two cities lie close and a tall piece covers | It cannot: the rule is checked for all pairs of near cities, whatever lies in them |

### Speed

- The picture weighs at most 150 KB as AVIF and 250 KB as WebP. A rough trial with crops of the approved close-up gave 2 to 3.6 KB for each object, without shadows.
- A full board has up to 96 pieces and 96 shadows. Step 3 measures it with the processor slowed four times, and a move must keep 95% of its frames under 33 ms. If it does not, the shadows of a city become one picture.
- A real phone is tried by the owner before the release.

### Tests

- The rule for places: every mix of fevers, pawns and stations keeps inside its room, and no two near cities touch.
- The page: the right object, body and state for each piece, numbers in place of pieces, the order of drawing, the stand-in, the rings and a press on a tall piece that is more than 22 px from its city.
- Movement: the tests that are built stay, with new ones for shadows and for a city that changes between pieces and a number.
- By eye in the browser at 375, 768 and 1440 px, in grey, and with a failed picture.

### Alternatives

- **Live 3D with `three`,** which is already installed. Best for a tilted table (look B), which was not chosen.
- **One render of every possible city.** Real shadows between the pieces, but thousands of pictures.
- **Keep the flat badges and add a shadow.** Little work, but still seen from above, which was the fault.

### Trade-offs

- The light is the same everywhere, so the board loses a little of the lamp in the middle.
- Three pieces in a city are about 30 px instead of 40, to leave room for near cities.
- With four fevers in a city on a phone, place, colour and number say more than the shape.
- The pictures must be made anew when a model changes, about ten minutes of rendering by guess.

### What can't be undone

Nothing: no data, rule or address that a player has saved changes, and only beta testers see the game.

### What's still uncertain

- How much is lost when the board is put together from pieces with the same light. Step 1 answers it.
- If the names fit at 0.55 to 0.62. They have only been checked at 0.67. If not, names wait until a larger scale.
- How a mid-range phone runs a full board.
- A board narrower than about 300 px, such as in the narrow layout with the chat open. There the marks already lie on each other today, and larger objects do not help. Close view and the list of cities stay the ways in.

## Review record

- 2026-12-29: written by Claude from the owner's choice of look A and the pictures in round 4. No other model has read it.
