# Untangle the lines on the board

Task T43, issue [#101](https://github.com/bjorkgard/destination/issues/101). Branch `feat/untangled-board`. Approved by the owner 2026-12-26: both steps, no extras.

## ELI5

The lines in the middle of our board look like one big knot. In the other game they are easy to follow.

There are two reasons. Ten of our 34 stations stand in a tiny part of the board, although there is empty space around them. And when a player takes a route, it gets wider and gets a loud pattern, so taken routes shout louder than the free ones you are looking for.

We fix both. Routes taken by others become thin and quiet, and yours stay bright. Free routes keep their strong colours. Every line stops a little before the station, so you see where it ends. Then we move the stations apart, into the empty space.

The dark map, the drawings, the colours and the rules stay as they are.

## Before → after

|                                                     | Today                                                | After                                                |
| --------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| Routes taken by others                              | Widest on the board (14), striped, dotted or checked | Thin (9), plain, 60% strength, with the owner's sign |
| Your routes                                         | Same loudness as everyone's                          | Bright and solid (12), so you see your own network   |
| Free routes                                         | 10 wide, compete with the patterns                   | 11 wide, the strongest colours on the board          |
| Where lines meet a station                          | They run in under its ring                           | A clear gap round the ring                           |
| Drawing behind the lines                            | Full strength                                        | The same drawing, 30% darker                         |
| Closest stations                                    | 63 units apart                                       | About 88                                             |
| Pairs of stations closer than 100                   | 21                                                   | About 11                                             |
| Angles under 30 degrees between lines               | 13                                                   | About 2                                              |
| Lines closer than 40 to a station they do not serve | 4                                                    | 0                                                    |

The "after" numbers for stations come from a computed draft layout, not the final one.

## Why it matters

Finding a free route is what a player does every turn. It gets harder as the match goes on, because each taken route adds more pattern.

## What caused this work

The owner compared our board with another game on 2026-12-26: "it is just a big knot in the middle. I like our background and design but we need to make it easier to see the lines."

What the other board does that ours does not: it stretches the centre instead of following the real distances, it has flat plain colours without patterns, it leaves a gap at each station, it bends lines apart, and it has no sign on each route.

## Big decisions

1. **Do both steps, lines first and then stations.** Pick: both. The calmer lines give much of the effect for little work. Only moving the stations opens the centre. They can be two pull requests, so step 1 is playable first.
2. **Take the patterns off placed pieces on the board.** Pick: yes. The owner's sign (disc, triangle, square, diamond, cross) still tells players apart without colour. The design language calls the pattern a rule that only the owner changes, so this needs your yes. The other way keeps a faint pattern, and more of the noise.
3. **Your own routes stay bright and the others' are dimmed.** Pick: yes. You need your own network every turn. The cost: another player's network is a little harder to follow.
4. **Leave the start page pictures as they are.** Pick: yes. They show a small photographed board with the old station places. Drawing them again means a new 3D render, for a difference few will notice.
5. **Keep the lines straight.** Pick: yes. The other game bends its lines, but once the stations are spread, straight ones are far enough apart. Bent lines need new drawing, tapping and piece code for 86 routes.
6. **A "free routes only" button (optional, recommended off).** It would hide all taken routes while you look. Try the calmer board first.
7. **Bigger outcome (recommended off): show the way for a trip.** Press a ticket and the board lights up the cheapest free path. It would help more than any drawing, but it needs a new server answer and a decision on how much help is fair.

## Implementation plan

The problem: the centre is too tight, and taken routes are drawn as the most important thing. The one idea: loudness follows usefulness, so free routes first, yours second, others' last, and the empty parts of the board give room to the centre. Nothing is added to the server or the rules. The stations get new places in the map file, and the ground is drawn again by the script that made it. The pattern drawing on board pieces and most of `ROUTE_SHIFTS` can be deleted.

### Owner's words

- Nathanael, 2026-12-26: "it is just a big knot in the middle. I like our background and design but we need to make it easier to see the lines." → does it

### Day one

The first build is the branch, run locally. After the merge and a deploy it is on the site, for people with beta access.

| Action                          | Frequency  | Source        | Feature                            | Route                                                    | First build                     | Check                                                                                                |
| ------------------------------- | ---------- | ------------- | ---------------------------------- | -------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Find a free route in the centre | Every turn | owner words 1 | Calmer lines, then spread stations | `/games/destination-goteborg`, then a match against bots | Step 1 branch, better in step 2 | With 45 routes taken, each free route at Järntorget and Brunnsparken can be followed from end to end |
| See your own network            | Every turn | owner words 1 | Your routes bright                 | The same match                                           | Step 1 branch                   | Your routes stand out from those of four others                                                      |
| See who took a route            | Often      | owner words 1 | The owner's sign                   | The same match                                           | Step 1 branch                   | The owner is known in greyscale in the detail view                                                   |
| Play on a phone                 | Often      | owner words 1 | One bar for a taken route          | The same match at 375 wide                               | Step 1 branch                   | A taken route is not mistaken for a free grey one                                                    |

### Prior art & build-vs-reuse

- **What exists:** T29 made the dark beds, the drawing order and `ROUTE_SHIFTS`; T30 made the pieces; `board.py` draws the ground from the map data; the tests already guard compass order, crossings, shores and contrast.
- **Use of it:** all of it is kept and adjusted. Nothing is installed.
- **Strongest evidence against:** T29 and T30 both improved the lines and the knot is still there. Both left the stations where they were, which is why step 2 is in this plan.
- **Outside sources:** the owner's screenshot of the other game. Its idea is used, never its art.

### Step 1: calmer lines (module 1.14.0)

| File                                                                       | Change                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `resources/js/components/game/board-shapes.tsx`                            | `STATION_GAP` 12 to 19. Free step 11. `RouteShape` gets `isOwn`: own pieces 12 wide and full strength, others 9 wide and 60%. In the overview a route somebody has taken is one unbroken bar, others' 8 wide and yours 12, so it never looks like a free grey route, which has steps |
| `resources/js/components/table/piece.tsx`                                  | `Painted` can be drawn without its pattern. Pieces elsewhere keep it                                                                                                                                                                                                                 |
| `resources/js/games/destination-goteborg/components/game/board.tsx`        | Passes `isOwn` from the viewer's seat                                                                                                                                                                                                                                                |
| `resources/js/games/destination-goteborg/components/game/board-ground.tsx` | One navy layer at 30% over the drawing                                                                                                                                                                                                                                               |
| `resources/js/games/destination-goteborg/lib/board-view.ts`                | Owner's marker 24 to 20 in the detail view                                                                                                                                                                                                                                           |
| `board-shapes.tsx`, `placedPins`                                           | A trip pin that would cover an owner's sign takes another of the places it can already choose from, since the sign is now the only thing besides colour that names the owner                                                                                                         |
| `resources/art/destination-goteborg/board.py`, `land.test.ts`              | They hold their own copy of the station gap: follow it                                                                                                                                                                                                                               |
| `docs/design/design-language.md`, `table-design.md`                        | Decisions 2 and 3, new sizes                                                                                                                                                                                                                                                         |

### Step 2: spread the stations (module 1.15.0)

1. Move `x` and `y` in `resources/maps/goteborg.json`. Start from the draft layout and adjust by hand. Real coordinates, route lengths, trips and the map version do not change, so the rules and matches being played are not touched.
2. Move the shores and the park in `resources/js/lib/land.ts` to follow. Landings stand on the shore by name, the corners between them are moved by hand.
3. Remove the entries in `ROUTE_SHIFTS`, `BADGE_PLACES` and `PIN_PLACES` that are no longer needed. Keep all 34 entries in `NAME_PLACES` and change their values: the drawing script and `BoardMapTest.php` need every one. Place the names again. In the draft, the names Vasaplatsen, Korsvägen, Brunnsparken, Stenpiren and Drottningtorget collide with lines.
4. In `board.py`, update its own list of pin places, and keep the harbour corner of the shore at (470, 386) or change the script's lookup of it. Then run it to draw the ground again, and write the new hashes in `SOURCES.md`. Say in the start page's `SOURCES.md` that its pictures show the older layout.
5. Take a new `docs/images/match.webp`.

Each step: `CHANGELOG.md`, manifest version, `TODOS.md`, Pint, `graphify update .`.

### What can fail

| Failure                                                    | What happens                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Two owners look alike when dimmed                          | Each keeps its sign. The dimmed colours have a contrast of 5.0 to 6.9 on the dark bed (calculated; the limit is 3) |
| The marker has no room in a phone overview                 | As today: only the colour shows there, and the detail view has the sign                                            |
| The gap makes a short step too short                       | Saltholmen – Kungssten is the tightest. The draft layout gives it more length                                      |
| Moved stations break the compass order or make lines cross | `GoteborgMapTest.php` fails                                                                                        |
| A ferry crosses land, or a route a park                    | `land.test.ts` fails                                                                                               |
| The ground was not drawn again                             | `BoardMapTest.php` compares the hashes and fails                                                                   |
| A name covers a line, or a sign touches something          | `board-names.test.ts` fails, after it is widened: today it checks lines against area names only, not station names |
| A trip pin hides who owns a route                          | The new pin test fails                                                                                             |

### Tests

- **New:** another player's pieces have no pattern and are dimmed; yours are not dimmed; every claimed route still has its owner's sign in the detail view, and no trip pin covers it, tried with trips t09, t14 and t18 and Stenpiren – Järntorget taken.
- **New:** in the overview a taken route without a sign is one bar and a free one has steps, for every seat beside a grey route.
- **New, limits so the knot cannot return:** no two stations closer than 85 units (28 today). Measured on the lines as they are drawn, with the space between parallel ones and the gap at stations: no two cross, and none comes within 40 units of a station it does not serve. Today's test only joins the middles of stations.
- **New:** no station name covers a line it does not belong to, and a sign leaves both ends of the step under it visible.
- **Changed:** `board-routes.test.ts` (patterns, sizes; in step 2 at least 60% of every step visible instead of 25%, at scale 1 and 0.75; step 1 keeps 25%), `BoardMapTest.php`, `land.test.ts`, `board-view.test.ts`, `use-piece-drop.test.ts` for the new sizes and places.
- **By eye:** 375, 768 and 1440 wide, with 0, 20 and 45 claimed routes, five players, in grey, and with the lamp down on a picked route.

### Alternatives

- **Only step 1.** Quick, but the ten central stations stay as tight as today.
- **Only spread the stations.** The patterns still shout late in a match.
- **Bend the lines, as the other game does.** Rejected in T29 as well: hand-made curves for 86 routes, new tap code and bending pieces.
- **Remove some stations or routes.** Gives the most room, but changes the rules, the trips and the balance.
- **Zoom in on the centre by itself.** Hides the rest of the board, and the knot is still there.

### Trade-offs

- The map is less true to real distances. The compass order is kept: what is north of something stays north of it.
- The placed pieces look less like painted wood than T30 made them.
- The start page shows the older layout.
- Players in beta must learn where the stations are again.

### What can't be undone

Nothing: only drawing and station places change. No saved match, rule or access is touched, and a revert brings back today's board.

### What's still uncertain

- The final station places. The draft passes the compass and crossing rules except one pair that is 2 units off (Mölndal and Asperö), and its shores were bent by a computer, not drawn.
- If 60% is the right strength for others' routes. It is tuned in the browser.
- If a sign can leave its step countable on the shortest steps. Östra Sjukhuset – Komettorget has steps of about 22 units and a sign of 22. If the final layout does not fix it, the sign stands over the space between two steps, or gets smaller.
- If "at least 60% of every step visible" holds for the final layout. The limit is set from what is measured then, and never under today's 25%.
- Nothing of this has been tried in the real game yet, only in sketches made from its map data.

## Review record

One read by GPT-6.3 Astra on 2026-12-26. Six points, all accepted.

- F1: fixed: a trip pin moves aside for an owner's sign, with a test of the hand it named.
- F2: fixed: in the overview a taken route is one unbroken bar, a free one has steps, with a test.
- F3: fixed: crossings and the 40 unit limit are measured on the drawn lines.
- F4: fixed: the name test is widened to station names against lines, with the real marker size.
- F5: fixed: the 60% limit comes in step 2 and is measured at 0.75 too, and signs must leave steps countable.
- F6: fixed: all 34 name places stay, and the script's harbour corner and pin list are followed.

## What became different

Written when the work was done, 2026-12-26. Where this section and the plan above differ, this section holds.

- **Free routes have no number and no icon on the board.** The owner asked for it after seeing the result: players read the number as how many cards the route costs. The owner's sign on taken routes stays, and the checks on signs in the plan apply to it.
- **At least 45% of every step shows** at 0.75 in the worst mix of owners, not 60%. With every route free it is 49%. Only four steps are under 60% then.
- **The tightest angle** between two lines is 14.4 degrees, from 19.3 before. A wider one hid more of the steps.
- **The centre is less open than the draft in the table above.** The closest stations are 85 units apart, not about 88; 13 pairs are closer than 100, not about 11; and 11 pairs of lines meet at under 30 degrees, not about 2.
