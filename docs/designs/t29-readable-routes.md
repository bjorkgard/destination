# Readable routes on the board

Task T29, issue [#30](https://github.com/bjorkgard/destination/issues/30). Branch `feat/readable-routes`.

## ELI5

A route on the board is a row of thin coloured blocks. On the new drawn map they get a bit lost, and where routes meet at a station they run into each other.

Each route becomes a clear chain of steps on a dark bed, like the printed slots on a real board. You can count the steps, and the colour stands out from the houses and trees under it.

When you pick a route you can claim, the rest of the board goes darker and your route stays bright. A small card says what it costs, what it gives and, new, if there is a parallel route that closes.

With a mouse you can also rest on a route to read what it is.

The number or vehicle sign stays on every free route, so nobody has to tell colours apart. No rules change, and only people with beta access see it.

## Before → after

|                      | Before                                                         | After                                                                     |
| -------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Free route           | Coloured blocks straight on the map                            | Coloured steps on a dark bed, 2 px wider on each side                     |
| Parallel routes      | 14 units apart in the detail view, 20 in the overview          | 20 apart in both                                                          |
| Where routes meet    | Order of the data file, so a long route can hide a short one   | Shorter routes on top. Every step is still seen in the detail view        |
| Picked route         | A light blue bar behind it                                     | A dark and white edge. If you can claim it, the rest of the board darkens |
| Details              | Type, cars and points in the panel. Nothing about the parallel | One card with name, type, cars, points, the parallel rule, payment        |
| Mouse over a route   | Nothing                                                        | A small text with the same facts                                          |
| Tap on the empty map | Nothing                                                        | Lets go of the picked route                                               |
| Game version         | 1.8.0                                                          | 1.9.0                                                                     |

## Why it matters

The routes are what players read every turn. T30 (pieces) puts one piece on each step, and T33 (game screen) and T34 (effects) wait for both.

## What caused this work

T29 is next in `TODOS.md`. Its blockers, T27 (the table design) and T28 (the drawn map), are merged.

## Big decisions

1. **Put the details card where the route details are today, not over the board.** Pick: yes. The table design places the card in the column beside the board on wide screens and at the bottom on phones, and that is where the panel already is. T33 then moves one finished part. The other way is to build the new layout now, which is T33's work.
2. **For the mouse, use the browser's own small text.** Pick: yes. It is one line, works in every browser and holds nothing that is not also on the card. It comes after a short wait and has the look of the system. The other way is a designed hover card: prettier, but more code to place at every zoom, and phones never see it.
3. **Darken the board now, and leave the lamp's light for T33.** Pick: yes. The design language gives T29 the order of drawing. The light needs the wooden table around the board, and that comes in T33. Until then the hand and the panel do not darken.
4. **Move three more lines a few units.** Pick: yes. With the sizes in the table design, the last step of Korsvägen – Mölndal `a` is 92% hidden under Sankt Sigfrids plan – Mölndal. Moving the two Korsvägen lines 4 units west and the other 4 units east leaves at least 60% of every step there. Stations do not move.
5. **Leave the lasting trip letters (A, B) to T32.** Pick: yes. The letter must stand on the ticket and on the map at once, and the tickets are T32. The table design lists the letters in a section that both tasks read, so this plan writes down who does it.
6. **Bigger outcome (recommended off): show the way.** Pick a trip and the board lights up the cheapest chain of free routes that completes it, with cars and cards needed. It would help new players more than any drawing. The bots already work out such paths on the server (`Bots/CheapestTrip.php`), but it needs a new answer from the server and a decision about how much help is fair.

## Implementation plan

The problem: steps drown in the drawn map and hide each other at stations. The one idea: draw each route as one dark bed with its steps on top, in an order that keeps every step countable. Added: a few lines in the existing drawing parts, a small table of moved lines, one card in place of today's route details, three new texts. Deleted: the light blue bar, the two different distances between parallel routes, the old "Claim for N points" text. No new packages, no server code, no change in the map data.

### Owner's words

- Nathanael, 2026-12-25: "Create a branch for issue #30 and start a review" → does it

### Day one

The first build is this branch, run locally. After the merge and a deploy it is on the site, for people with beta access.

| Action                                | Frequency            | Source        | Feature                                      | Route                                                   | First build | Check                                                                              |
| ------------------------------------- | -------------------- | ------------- | -------------------------------------------- | ------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------- |
| Find a free route and count its steps | Every turn           | owner words 1 | Steps on a dark bed                          | `/games/destination-goteborg`, then a game against bots | This branch | Every step can be counted at normal zoom, also at Mölndal and Järntorget           |
| Pick a route and read what it costs   | Every turn           | owner words 1 | The card and the shade                       | The same match                                          | This branch | The card has name, type, cars, points and the parallel rule, and the board darkens |
| Claim the route                       | Most turns           | owner words 1 | The card's button                            | The same match                                          | This branch | The chosen cards are paid and the shade lifts                                      |
| Rest the mouse on a route             | Often, on a computer | owner words 1 | Hover text                                   | The same match                                          | This branch | The text names the route under the pointer, also over its sign                     |
| Play on a phone                       | Often                | owner words 1 | Chain in the overview, the card in the panel | The same match at 360 x 640                             | This branch | Steps do not merge, and the button is reached without searching                    |

### What was measured

Calculated on 2026-12-25 from `resources/maps/goteborg.json` and the two WebP files of the board. Nothing was looked at in a browser yet.

| Question                                                                    | Result                                                                                            |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Weakest route colour on the casing `#0d1a33`                                | 5.24 (line 5). The limit is 3                                                                     |
| Least visible step in the detail view as the game is today                  | 35% (Korsvägen – Mölndal `a`, step 6). Thinner steps, no casing                                   |
| Least visible step in the detail view, data file order, sizes in the design | 8% (Korsvägen – Mölndal `a`, step 6), then 15%, 18% and 19% on three other routes                 |
| The same, longest route drawn first                                         | 8% on the same step, then 26%, 32% and 33%                                                        |
| The same, with the lines in decision 4 moved                                | 26% (Drottningtorget – Gamlestads Torg, step 1)                                                   |
| The same in the overview, at scale 0.5                                      | 10%. The number of cars is on the card                                                            |
| Moving only Sankt Sigfrids plan – Mölndal, by 8                             | Rejected: the line then runs over lit houses in the drawn map, contrast 0.76 to 1.02              |
| Contrast along the moved lines                                              | 3.89 or more for the Mölndal lines. All 86 routes were 3.24 or more with the Järntorget move only |
| Distance from Stenpiren to Järntorget – Brunnsparken `a`                    | 16.4 units today in the overview, 24.4 after the move of 8                                        |

### Files

| File                                                                       | Change                                                                                                            |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `resources/js/lib/game.ts`                                                 | `ROUTE_SHIFTS` in `routeLine`, so drawing and taps agree. `routesToDraw` gives the order. `routeFacts` moves here |
| `resources/js/components/game/board-shapes.tsx`                            | Casing, steps, marks, sign places, pin places, hover text                                                         |
| `resources/js/games/destination-goteborg/components/game/board.tsx`        | One distance of 10, order of drawing, the shade, tap on empty map                                                 |
| `resources/js/games/destination-goteborg/components/game/routes-panel.tsx` | `RouteDetail` becomes the card                                                                                    |
| `resources/js/games/destination-goteborg/pages/games/show.tsx`             | Lets go of the route on a tap on empty map                                                                        |
| `lang/sv.json`                                                             | Three new texts, one removed                                                                                      |
| `board-names.test.ts`, `game.test.ts`, `land.test.ts`, `BoardMapTest.php`  | Follow the new distances and moved lines                                                                          |
| `board-routes.test.ts`, `routes-panel.test.ts` in the module               | New                                                                                                               |
| Manifest, both changelogs, `TODOS.md`, `table-design.md`, `match.webp`     | Version 1.9.0, T29 ticked, decisions written back, a new picture of a match                                       |

### Steps

1. **Geometry.** `ROUTE_SHIFTS` holds five entries: `jarntorget-brunnsparken-a` and `-b` by 8, `korsvagen-molndal-a` and `-b` by 4, `sankt-sigfrids-plan-molndal` by -4. Positive is the same side as a `-b` line. The board passes 10 as the distance in both views. The profile's line map keeps its 7 but gets the moved lines, since it reads the same function.
2. **The chain.** One bed per route in `game-navy`, as long as the route and with a 4 px stroke that does not scale, so 2 px show outside at every zoom. Steps lie on it, 10 units wide in the detail view and 12 in the overview. The bed is one shape for the whole route: a bed for each step would cover the step before it when the board is small. A claimed route keeps today's bar on the same bed until T30. A closed route keeps its thin dashed line, without a bed.
3. **Order.** Longest first, so the shorter route lies on top, because it loses more when a step is hidden. Bed and steps of one route are drawn together.
4. **Marks.** Picked: 2 px `key` and then 2 px white round the bed, as section 4 of the design language says. Claimed since your last move: the same two colours with the white line dashed, so the two marks differ in shape.
5. **The shade.** From the bottom: routes, shade, picked route with its mark, stations, names, signs, pins. The shade covers the ground and the other routes, only when the picked route can be claimed. Signs on other routes and stations other than the two ends are shaded too. It uses `shade-down`, `SHADE_FADE` and `shadeTime`, takes no taps, and switches at once with reduced motion.
6. **Signs and pins.** The places in section 7 of the table design: four signs move, two are as today, and pins get the listed sides in the detail view. In the overview pins stay above. Signs take no pointer, so the hover text of the route under them works.
7. **Hover text.** A `<title>` in each route's group: name, type, cars, points, and who claimed it or that it is closed. The board is one image to a screen reader, so it hears nothing new, and "Routes" stays its way in.
8. **The card.** `card-stock` and `key`, in the panel. Name, facts, the parallel rule, then payment and one blue `TactileButton` "Claim the route" / "Ta sträckan". One way to pay is text, several are a select field with the first chosen. A white 44 px cross replaces "Back". A route you cannot claim says why and has no button. `data-action` stays on the button, because the guide points at it, and it follows the chosen payment.
    - 2 to 3 players: "Two parallel routes. Only one can be claimed." / "Två sträckor bredvid varandra. Bara en kan tas."
    - 4 to 5 players: "Two parallel routes. You may claim only one." / "Två sträckor bredvid varandra. Du får bara ta en."
9. **Letting go.** The cross, Escape in the panel as today, and a tap on the map with no route or station within 22 px. While a move is being sent, none of them lets go.
10. **Finish.** Version, changelogs, documents, picture, Pint, `graphify update .`, all suites.

### What can fail

| Failure                                                | What happens                                                                                                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| A tap picks another route than the one drawn           | Drawing and taps read the same `routeLine`. A test taps the middle of a moved line                                                              |
| A moved line crosses a shore or a lit house            | `land.test.ts` and `BoardMapTest.php` measure the moved lines and fail                                                                          |
| Another player claims the route while you look at it   | It is no longer claimable: the shade lifts and the card says who has it, with the texts that exist today                                        |
| The guide loses its button or its steps                | `guide.test.ts`, and the guide is played through in a browser                                                                                   |
| The white line round claimable steps closes the gaps   | At phone overview scale (0.3) a gap is 1.2 px and the lines are 1.5 px. If the steps merge, the line goes round the whole chain in the overview |
| Several ways to pay and a new position from the server | The chosen payment is kept if it is still legal, otherwise the first one is shown, as today                                                     |

### Tests

- **Geometry:** the five moved lines, both views have the same distance, and a tap on a moved line finds it.
- **Every step can be counted:** on the real map, at least 25% of every step is visible in the detail view, worked out from the drawn order. It fails with the design's sizes in the order of the data file.
- **Signs:** on the real map no sign touches a station, a station name or another sign.
- **Drawing:** a free route has one bed and as many steps as its length; a route has its sign in the detail view and none in the overview; picked and last-move marks differ in shape; the shade is there only for a claimable route, and lies under the picked route and its two stations.
- **Card:** each parallel text at 3 and 4 seats, no such text on a single route, one payment as text, several as a field, no button when the route cannot be claimed, `data-action` follows the choice.
- **Contrast, Pest:** `BoardMapTest.php` reads the moved lines from the source and measures them.
- **By eye:** 360 x 640, 768 x 1024, 1280 x 800 and 1440 x 900; overview, 0.75, 1.0 and 1.5; with 0 and 30 claimed routes; the board in grey; reduced motion; and the guide from start to end.

### What it won't do yet

- Pieces, patterns and the owner's marker sizes: T30.
- The card's other uses (draw trips, keep trips, pass): T32 and T33, with the parts they belong to.
- The lamp's light and the shade on hand and panel: T33.
- Trip letters: T32 (decision 5).

### Prior art & build-vs-reuse

- **Q1, what exists:** `RouteShape`, `RouteMarks`, `routeLine` and `routesNear` draw and find routes; `SHADE_FADE`, `shadeTime`, `FIELD` and `TactileButton` are finished table parts; the table design holds sizes, texts and places.
- **Q2, use of it:** adapt the route parts, reuse the rest. Nothing is installed.
- **Q3, strongest evidence against:** T30 and T33 change the same files soon, so some of this is touched twice. The card and the geometry are kept by both.
- **Q4, what the research changed:** the measurements added decision 4 and the drawing order (origin: internal code audit). External decision shifts: 0.
- **Q5, where it stopped:** one pass in this repository, no outside sources. Would another pass change a decision? No, because look, sizes and texts are already settled in the repository.

### Alternatives

- **Draw the routes into the map picture.** They could look printed, but claimed, closed and picked routes change during play, and the picture is soft when zoomed.
- **Curve the lines apart at the stations.** No overlaps at all, but it needs hand-made curves for 86 routes, new tap code and pieces that bend in T30.
- **Only add a casing and stop there.** The smallest change. Four routes would keep a step that is 80% to 92% hidden, so their length could not be counted.
- **Move only one Mölndal line.** Measured and rejected, see the table above.

### Trade-offs

- Shorter routes on top means that the first step of some long ones is up to 74% hidden in the detail view, and more in the overview. Today the worst step is 65% hidden, since there is no casing.
- The board darkens but the panel beside it does not, until T33.
- The hover text cannot be styled.
- A payment field hides the other ways to pay until it is opened. Today they are all listed.
- The profile's line map moves five lines by 4 to 8 units.

### What can't be undone

Nothing: no saved games, rules, map data or access change, and a revert brings back today's routes.

### What's still uncertain

- If the white line round claimable steps stays readable in a phone's overview. It is tried in a browser first, and the way out is written above.
- If the dark bed looks printed or heavy against the drawn map. The owner sees a picture before the pull request.
- If the card fits the 264 px high phone panel with a long name, the parallel text and a payment field without scrolling. The button already sticks to the bottom today.

## Review record

- The review by another model did not run: its usage limit is reached until 2026-12-28.
