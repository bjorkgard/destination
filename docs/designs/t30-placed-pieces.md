# Placed pieces on the board

Task T30, issue [#31](https://github.com/bjorkgard/destination/issues/31). Branch `feat/placed-pieces`.

## ELI5

When someone claims a route today, it turns into one flat coloured bar. It does not look like anything was put on the table.

Now each claimed route gets real-looking pieces: one painted wooden piece on every step, with a light top, a darker lower side and a small shadow.

Every player has their own colour and their own pattern: plain, stripes, dots, a band or checks. So you can tell the owners apart even if you do not see colours well.

When a route is claimed, the pieces drop onto the board one by one and settle. If your device asks for less motion, they are just there.

Each claimed route keeps one round marker with its owner's shape. When the board is zoomed far out and the markers would cover each other, they get smaller, and the most crowded ones go away until you zoom in.

No rules change, and only people with beta access see it.

## Before → after

|                          | Before                                       | After                                                                              |
| ------------------------ | -------------------------------------------- | ---------------------------------------------------------------------------------- |
| Claimed route, zoomed in | One flat bar, 16 units wide                  | One piece per step, 14 units wide, with highlight, shaded side, shadow and pattern |
| Claimed route, overview  | The same flat bar                            | One plain step per car in the owner's colour, 12 units wide                        |
| Owner without colour     | Only the marker                              | The marker and the pattern                                                         |
| Moment of the claim      | The bar appears                              | The pieces drop and settle, 60 ms apart                                            |
| Marker in the overview   | Always 32 units, so markers cover each other | 24 px, 16 px or none, depending on the room there is                               |

## Why it matters

The board is where players see who is winning which part of the city. T34 (effects) waits for the pieces.

## What caused this work

T30 is next in `TODOS.md`. Its blockers, T15 (the `Piece` primitive) and T29 (readable routes), are merged.

## Big decisions

1. **The marker shows the seat's shape, not the owner's avatar.** Pick: seat marker. `TODOS.md` says "the owner's avatar marker", but the table design (section 7) and the design language (section 4) say seat marker, and the seat's shape is the same one that stands beside the name in the player list. The game page has no avatars for seats today; the table design gives that to T33. The other way is to send avatars to the page now and draw them at 24 px with a ring in the seat's colour. That is a server change, and the avatar would not match anything else on the screen until T33. The line in `TODOS.md` is corrected to match.
2. **Pieces are 14 units wide when zoomed in, not 10.** Pick: 14. The table design says "10 wide, never under 10 px". At scale 0.75, 14 units are 10.5 px, so one number keeps that promise at every zoom. It is narrower than today's bar of 16, and two parallel claimed routes still fit side by side.
3. **Keep the patterns.** Pick: yes. The table design left it to T30 to decide if they can be told apart on small steps. They can: see "What was measured".
4. **No patterns in the overview.** Pick: plain colour, as the table design says. A step is 3.6 px high on a phone there.
5. **Bigger outcome (recommended off): play back what happened.** After a pause, a button plays every claim since your last move, one after another, with the pieces dropping. It would help most in rooms where people come and go. It takes an order of events, a button and a stop control on top of this plan. T34 is the natural place for it.

## Implementation plan

The problem: a claimed route is a flat bar that tells its owner by colour and marker only. The one idea: draw the existing `Piece` paint on every step of the route, in pixels, inside the SVG of the board. Added: a highlight and a shaded side in that paint, a shadow under each piece, one function that picks marker sizes, and one effect that drops new pieces. Deleted: the flat bar and its constant width. No new packages, no server code, no change in the map data.

### Owner's words

- Nathanael, 2026-12-25: "Create a branch for issue #31 and start a review" → does it

### Day one

The first build is this branch, run locally. After the merge and a deploy it is on the site, for people with beta access.

| Action                             | Frequency        | Source        | Feature                           | Route                                                         | First build | Check                                                            |
| ---------------------------------- | ---------------- | ------------- | --------------------------------- | ------------------------------------------------------------- | ----------- | ---------------------------------------------------------------- |
| See who has a route                | Every turn       | owner words 1 | Colour, pattern and marker        | `/games/destination-goteborg`, then a game against three bots | This branch | Every claimed route and its owner can be named from a screenshot |
| Claim a route                      | Most turns       | owner words 1 | The drop                          | The same match                                                | This branch | One piece per step lands, straight down                          |
| Watch another player claim         | Every round      | owner words 1 | The drop and the "last move" mark | The same match                                                | This branch | Pieces land, and the dashed mark stays                           |
| Look at the whole board on a phone | Often            | owner words 1 | Marker sizes                      | The same match at 360 x 640                                   | This branch | No marker covers another or a station                            |
| Play with less motion              | Always, for some | owner words 1 | No drop                           | The same match, reduced motion on                             | This branch | The pieces are there at once                                     |

### Prior art & build-vs-reuse

- **Q1, what exists:** in the code, `Piece` (T15) has all five patterns and the drop, but only the preview page uses it. `settle` in `motion.ts` has the bounce and respects reduced motion. Outside, nothing was looked for beyond browser support: the look is ours and set by the design language.
- **Q2:** reuse the paint of `Piece`, `settle`, `PlayerMarker` and `routeLine`. Build only the marker sizes and the shadow. No package is a serious candidate.
- **Q3, strongest evidence against:** T33 rebuilds the game screen soon. It moves the board but keeps these parts.
- **Q4, what the research changed:**

| Decision                                 | Changed (yes/no) | Origin                   | Note                                                       |
| ---------------------------------------- | ---------------- | ------------------------ | ---------------------------------------------------------- |
| Reuse the paint, not the whole `Piece`   | yes              | internal peer/code audit | Its CSS shadow does not work inside the SVG of the board   |
| Marker sizes depend on the room there is | yes              | engineering judgment     | Measured on the real map, see below                        |
| Animate `translate` on an SVG group      | no               | engineering judgment     | Unchanged (justified): run in Chrome and WebKit, see below |

### What was measured

On 2026-12-25, from `resources/maps/goteborg.json` and a throwaway drawing of the pieces on the real board picture, looked at in Chrome. It is a prototype, not the app.

| Question                                                                            | Result                                                                                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Can five patterns be told apart at scale 0.75, 10.5 px high?                        | Yes, in colour and in greyscale, looked at by Claude                                                                      |
| Shortest step                                                                       | 19.4 units, Saltholmen – Kungssten                                                                                        |
| Most pieces on one route, and on the whole board                                    | 6, and 278 if every one of the 86 routes were claimed                                                                     |
| Markers that touch a station or another marker if all 86 routes were claimed, 24 px | 83 at scale 0.3, 42 at 0.5, 15 at 0.74                                                                                    |
| The same with 16 px                                                                 | 53 at scale 0.3, 15 at 0.5, 4 at 0.74                                                                                     |
| Does a delayed drop work on a piece in a turned SVG group?                          | Yes in Chromium 159 and WebKit 27.2: it waits unseen, 18.00 px straight above. Firefox: not tested, it did not start here |
| The same marker question in the detail view, 24 units                               | 1: Järntorget – Brunnsparken `a`, the place it has today                                                                  |

### Files

| File                                                                | Change                                                                                      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `resources/js/components/table/piece.tsx`                           | `Painted` is exported and gets a highlight and a shaded side                                |
| `resources/js/components/game/board-shapes.tsx`                     | Pieces instead of the bar, shadows, marker size from outside, `LastMoveMark` follows widths |
| `resources/js/games/destination-goteborg/lib/board-view.ts`         | `markerSizes`: 24 px, 16 px or none for each claimed route in the overview                  |
| `resources/js/games/destination-goteborg/components/game/board.tsx` | Passes scale and marker sizes, and drops the pieces of newly claimed routes                 |
| `resources/js/lib/motion.ts`                                        | `settle` takes an optional delay, and holds the start until then                            |
| Tests beside these files                                            | See "Tests"                                                                                 |
| Manifest, both changelogs, `TODOS.md`, `table-design.md`            | Version 1.10.0, T30 ticked and its marker line corrected, the decisions above written back  |
| `docs/images/match.webp`                                            | A new picture of a match, with invented players                                             |

### Steps

1. **The paint.** `Painted` gets one vertical gradient over colour and pattern: light at the top edge, dark at the lower edge. The outline stays on top. The preview page's pieces get it too, so there is one kind of piece.
2. **On the board, detail view.** Each step is a nested `<svg>`, as wide as the step and 14 units high, with a `viewBox` in pixels (size times scale). `Painted` then keeps its outline, corner and pattern in pixels at every zoom, and needs no second version. The bed stays under it. Routes that run right to left are mirrored, so that the light side is always up on the screen.
3. **Shadow.** One plain dark rectangle under each piece, offset down and to the right on the screen, so the offset is turned back by the angle of the route. No blur: hundreds of filters would make panning slow. All shadows of a route are drawn before its pieces.
4. **On the board, overview.** The same step rectangles as a free route, in the owner's colour. No outline or pattern.
5. **Markers.** Detail view: 24 units, as today. Overview: `markerSizes` first gives every claimed route 24 px, or 16 px under scale 0.5. One that touches a station or another marker becomes 16 px. One that still touches a station is left out, and of two that still touch each other the later one in the map's order is left out. The pieces keep the colour, the hover text has the name, and the detail view always has the marker.
6. **The drop.** The board remembers which routes were claimed at its first drawing. After an update, the pieces of routes that are new fall from 18 px above (`RAISED`) with `settle`, fading in. The fall is straight down on the screen, so it is turned back by the angle of the route too. Pieces start 60 ms apart; if many routes come at once the gaps shrink so that everything has landed within 1200 ms. The shadow waits on the board. It works in both views and for your own and others' claims.
7. **Finish.** Version, changelogs, documents, picture, Pint, `graphify update .`, all suites.

### What can fail

| Failure                                                          | What happens                                                                                                                   |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The page is opened or reloaded in the middle of a game           | Nothing drops: the routes were there at the first drawing. The dashed "last move" mark shows what is new                       |
| Zooming, or picking and letting go of a claimed route            | Nothing drops again: the board remembers route IDs, not elements                                                               |
| Your own claim, where the route also leaves the "picked" layer   | The element is made anew, so the effect finds pieces by route after the drawing. A test in the browser covers it               |
| A move is made while pieces fall                                 | It is not delayed. The pieces take no taps of their own                                                                        |
| Reduced motion                                                   | `settle` does nothing, and the pieces are there at once                                                                        |
| A full board is slow to pan on a phone                           | At most 278 pieces and no filters. Measured in the browser with a full board; if it is slow, patterns are shared for each seat |
| A marker disappears when a neighbour is claimed, in the overview | Accepted. Colour and hover text remain, and the table design allows it                                                         |
| Another branch changes the board picture at the same time        | `fix/map-script-routes` is open in another session. This plan does not touch the map script or the board picture               |

### Tests

- **Pieces:** a claimed route has as many pieces as its length in the detail view, in the owner's colour, with the pattern of the seat for all five seats; in the overview it has plain steps and no pattern. A closed route is unchanged.
- **Light:** the mirrored routes are exactly those that run right to left, and a shadow and a fall point the same way on the screen for any angle.
- **Markers, on the real map:** at 0.3, 0.5 and 0.74 with all routes claimed, no shown marker touches a station or another marker. At 0.75 every claimed route has one.
- **Drop:** delays are 60 ms apart for one route, and for many routes the last piece lands within 1200 ms. Only routes that were not claimed before are dropped.
- **`settle`:** with a delay it waits at its start, and with reduced motion it does nothing.
- **Existing tests that follow:** `board-routes.test.ts` (claimed bar), `board-names.test.ts` (widths and markers), `piece.test.ts`.
- **In the browser:** a game with four players, where I name every claimed route and its owner from the screenshot alone at normal zoom, then check that against the list. In greyscale too. Then one own claim, one bot claim, reduced motion, 360 x 640, and panning with a full board.

### Alternatives

- **Use the whole `Piece` component on the board.** Its shadow is a CSS box shadow, which does not work on an SVG inside an SVG. Only its paint is reused.
- **Real 3D with three.js.** The package is here for the city flight, but a second 3D scene over the board costs battery and load time, and the design language says no free 3D on the table.
- **Pictures of pieces.** Five players times many lengths, and blurred when zoomed.
- **Let each piece animate when it appears.** Less code, but the pieces would also fall at every page load and after every pick.

### Trade-offs

- A dark gradient and a pattern take away some of the seat's colour. The marker has the clean colour.
- On phones zoomed out, some claimed routes in the centre show only colour, as today's design allows.
- Drawing more shapes: up to about 1,700 instead of 86 bars on a completely full board.

### What can't be undone

Nothing: it changes only how a claimed route is drawn. No data, no rules and no server code are touched, and a revert brings the bar back.

### What's still uncertain

- How panning feels on a real phone with a full board. Only a desktop browser with a phone's size can be checked here.
- Firefox: the drop is checked there before the merge.
- If the drop feels right at 60 ms. The time comes from the design language and is one number to change.

## Review record
