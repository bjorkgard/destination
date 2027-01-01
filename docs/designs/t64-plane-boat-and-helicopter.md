# Plane, boat and helicopter: show how a pawn travels

Task T64 in `TODOS.md`, issue [#125](https://github.com/bjorkgard/destination/issues/125). Branch `feat/travel-vehicles`.

## ELI5

Today a pawn in Four Fevers vanishes from one city and stands in another at once. You have to read the log to know how it got there.
After this, a flight shows a small plane, a trip by sea shows a boat, and a pawn that someone else lifts shows a helicopter. A trip over land is a plain step.
Each vehicle wears the colour and shape of the player that it carries.
It takes less than a second. Any press, or the next move, ends it at once, and you never have to wait for it.
The server already says how every pawn moved, so the page never guesses.
Everyone in the match sees the same trip. After a lost connection you see only where everyone stands now, and the next trip shows as usual.
A player who has asked for less motion sees the pawn at its goal at once.
No rule changes, and matches that are being played go on.

## Before → after

|                                                                     | Before                      | After                                                                           |
| ------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------- |
| Direct, charter and shuttle flight, and the Operations Expert's own | The pawn is just there      | A plane in an arc, with its shadow on the map                                   |
| A sea link                                                          | The pawn is just there      | A boat along the dashed line, also round the curve and over the edge of the map |
| Airlift, and the Dispatcher's move to another pawn                  | The pawn is just there      | A helicopter in a straight line                                                 |
| A land link                                                         | The pawn is just there      | The pawn steps along the line                                                   |
| The Medic arrives and clears a city                                 | The pieces dissolve at once | The Medic arrives, then they dissolve                                           |
| Less motion, a hidden tab, after a lost connection                  | The pawn is just there      | The same                                                                        |

## Why it matters

Four people plan together, and three of them watch. A trip that shows makes another player's turn easy to follow. T65 (outbreaks) and T67 (the sounds of the game) can hang on the same moment.

## What caused this work

T63, which blocked it, was merged on 2027-01-01. T64 is the next open task of the beautiful table in `TODOS.md`. The table design (section 10) decided the vehicles and their paths, but laid nothing out.

## Big decisions

1. **The vehicles are pictures rendered from 3D models, in eight directions.** Pick: yes. It is how T62 made the pieces, so light and style match, and it costs a phone almost nothing. Live 3D would be a second way to draw on the same map.
2. **The limits of the picture sheet are raised.** Pick: yes, by what the vehicles need and at most 35 kB for AVIF and 60 kB for WebP. The sheet is full today: the AVIF has 251 bytes left. A second sheet would need its own address, its own loading and its own fallback.
3. **Many moves in one answer: pawns travel at the same time, and each shows its last two trips at most.** Pick: yes. In the solo matches in the local database one answer held up to 8 moves, and up to 3 for one pawn, because bots play on until you can act. The design language allows 1200 ms for everything together, and then a jump to the end. The price: in such an answer the first trips of a bot show only in the log. The other choice is to show every trip, for up to 2.8 seconds, and to make an exception from that rule.
4. **How long.** Pick: a vehicle takes 700 ms and a step 320 ms. Two trips of one pawn share the 700 ms. Landing and pieces come after, and all of it ends within 1200 ms.
5. **Pieces wait for the trip.** Pick: yes. The map keeps the old pieces until the last trip has ended, at most 700 ms. Otherwise the Medic clears a city before arriving. A press ends the wait.
6. **You see the plan's pictures before the page is built on them.** Pick: yes. I show you the three vehicles in all directions on the map, and go on after your yes, as in T63.
7. **The log and the screen reader also say how.** Pick: yes: "Anna moved to Athens by boat", "by plane" or "by helicopter". A step over land says nothing more. Otherwise players with less motion, or who do not see the map, never learn it.
8. **Bigger outcome (recommended off): "Show what happened" replays all trips, cards and outbreaks since your last turn.** It would matter most to someone who comes back to a room after some minutes. It takes a player for the stored events, pictures of each position on the way and controls to pause. The log with the same facts exists. It fits better after T65, when outbreaks can play too.

## Implementation plan

The page already gets everything it needs, but draws only where pawns stand. The one idea: turn each move event into a path, and let one thing travel it, a vehicle or the pawn itself, in a layer over the cities while the real pawn is hidden at its goal. Added are 24 pictures in the sheet that exists, one small file that works out paths, and one layer on the map. The movement goes into the hook that already moves the pieces, since that hook knows when a position is new, what ends it and how to start again after a zoom. Nothing on the server changes, and nothing can be deleted. One hook of the platform learns to tell a short break in the connection from live news.

### What exists, checked in the code

- `Movement::move()` is the only place where a pawn changes city. It sends `pawn_moved` or `pawn_moved_by_other` with `seat`, `from`, `to`, `kind` and `link`. `types.ts` has them all.
- `useMatch` gives `news` only for an answer to a move or an update from others. It is null when the page opens, when a move could not be confirmed, and after a lost connection. But `useUpdates` calls a connection lost only when a request has failed. After a short break, where the socket is back within five seconds, what was missed comes as live news. Step 7 mends that.
- `usePieceMoves` turns news into movement once, ends it for a new position or a zoom, and plays it again after a zoom that came by itself. It skips an action that was taken back, a hidden tab and less motion.
- `linkPaths()` draws the curve and the links over the edge. `settle()` lands a thing. `Pawn` is the flat badge of a seat. `useSheetPicture` falls back to flat drawings.
- Blender 5.2.3 is installed. `numpy` and `Pillow` are only in the Python of miniconda, `/opt/miniconda3/bin/python3.13`.

### Which vehicle

| `kind` in the event                                                   | `link` | What travels | Path                                                                                                                                                                                                       |
| --------------------------------------------------------------------- | ------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drive-or-ferry`                                                      | `land` | The pawn     | Along the link                                                                                                                                                                                             |
| `drive-or-ferry`                                                      | `sea`  | Boat         | Along the link. Over the edge: out on one side and in on the other                                                                                                                                         |
| `direct-flight`, `charter-flight`, `shuttle-flight`, `station-flight` | none   | Plane        | Straight over the picture, raised in an arc by 22% of the distance, and less near the top of the map: for 9 of the 1128 pairs of cities the full arc would leave it. The shadow stays on the straight line |
| `airlift`, `to-pawn`                                                  | none   | Helicopter   | Straight, a little over its shadow                                                                                                                                                                         |

The table is a `Record` over every `MoveWay`, so a new kind does not compile without its vehicle. When the Dispatcher moves a pawn as if it were the own one (R11.4) the kind is the way chosen, so this is right without a special case.

### Steps

1. **Art.** `resources/art/four-fevers/objects_models.py`: `plane`, `boat` and `helicopter`, in the wood, enamel and metal of the pawns and the station, neutral in colour. `objects.py`: eight directions each (`plane-0` to `plane-7`, and so on), 24 new objects with shadows, 40 units wide, and the new limits. Run it with the Python above. `SOURCES.md` gets the numbers. All objects are rendered again, so compare the old ones with today's sheet. **Stop: the owner looks at a picture of all directions on the map at 28 and 40 px.**
2. **Paths.** New `resources/js/games/four-fevers/lib/trips.ts`, without React: `tripsOf(news, map)` gives the trips of each seat in order, and for each what travels, its points in board units, its direction and how high it is. A curve is sampled from the same numbers as `linkPaths()`, so export what both need from `map-view.ts`. One of eight pictures is chosen by the direction, and the rest, at most 22.5 degrees, is a turn of the picture. An action that was taken back is removed with the same rule as `TakenActions.php`, so that a move, its undo and a new flight in one answer show the new flight only. Two vehicles with the same two cities travel beside each other, so that both badges show.
3. **The layer.** `world-map.tsx`: a layer `travellers` over `CityLayers` and under the names, with the shadow, then the object with its dark edge, then the seat's flat shape on it. The object is 40 px wide, and 28 px where the map has numbers (below scale 0.5). It is `aria-hidden` and takes no press. Three flat drawings stand in when the picture is missing or the player asks for more contrast. The shadow of a pawn gets its seat as a mark, since today only its kind is marked.
4. **The movement.** Extend `use-piece-moves.ts` and rename it `use-map-moves.ts`, since it then moves more than pieces. A trip is an animation of `translate` with sampled points, and `opacity` hides the jump over the edge. The pawn and its shadow at the goal stay unseen until the last trip of that seat has ended, then land with `settle`. After a step over land the pawn is just there. While a trip lasts, the map draws the pieces of the position before. Then it changes to the new ones, and the movement of the pieces starts as it does today. So a city that goes over between numbers and single pieces waits too. The trips get at most 700 ms, and less when the pieces that follow need more than 500 ms.
5. **Only the goal shows.** In the close map the trip starts at the last place where it comes into the picture, so that all of its time is seen. When neither end nor the way shows, nothing travels, and the map does not move.
6. **Skip.** While something travels or waits, a `pointerdown` or `keydown` anywhere on the page ends all of it. The press itself goes on to what was pressed. The listeners are gone when the movement is.
7. **A short break.** `resources/js/hooks/use-updates.ts`: when the page has been on the channel and falls off it, the next answer is marked as one that catches up. `use-match.ts` then shows the position without news, as after a lost connection, but says nothing more than today. Later answers are live again, also while the page only asks every five seconds. The chat and the lobby do not read the mark.
8. **Words.** `lib/events.ts`: both messages about a moved pawn say the vehicle, from the same table as the map. Three new texts in `lang/sv.json`.
9. **Documents.** `table-design.md` sections 10, 12 and the texts in 14: laid out, with the times, the several trips, the waiting pieces and the words. `app/Games/FourFevers/CHANGELOG.md` and the manifest go to 1.19.0, `CHANGELOG.md` and `VERSION` to 0.7.20.0. Tick T64 in `TODOS.md`. The README names no game in beta, so it does not change.

### What can go wrong

| What                                                                                  | What happens                                                                                                        |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| The next position comes in the middle of a trip                                       | All of it ends, the pawn stands at its goal, and the new trip starts from there                                     |
| The map zooms by itself when the slip closes after an own move                        | The trip starts again at the new scale, as the pieces do today                                                      |
| A pawn moves and is moved back in one answer                                          | Both trips show in order, and it lands where the position says                                                      |
| An action is taken back                                                               | Its trip does not show, and nothing travels back                                                                    |
| The connection breaks for some seconds                                                | The position that catches up just shows. The next move travels                                                      |
| Two pawns go the same way at once                                                     | The vehicles go beside each other                                                                                   |
| The sheet has not loaded                                                              | The flat stand-in travels                                                                                           |
| The movement never ends, as in a tab that is hidden halfway                           | The pawn is hidden only by the animation itself, never by a class or state, so ending or dropping it shows the pawn |
| An event of a kind the page does not know, when the server is newer than an open page | That pawn is just there                                                                                             |

### Tests

- `lib/trips.test.ts`: every kind gives its vehicle. The boat follows the curve, and all three links over the edge, both ways. The plane rises by 22%, and from Anchorage to Helsinki less, so that plane and badge stay on the map in both sizes. Of three trips of one seat the last two show, in order, and those of two seats start together. Two seats from Göteborg to Helsinki go beside each other. A move, its undo and a new flight give the new flight alone. An unknown kind gives none. The trip starts where it comes into the picture.
- `use-map-moves.test.ts`, which is the file of the hook with its tests kept: the pawn is unseen until the trip ends and then lands. 700 and 320 ms, and a long answer from a solo match ends within 1200 ms with the final pieces. The old pieces show until the trip ends, also in a city with three cured pieces and one other that goes over to single pieces. They do not wait when nobody travels. A press and a key end it, and so do a new position and a zoom. Nothing moves with less motion, in a hidden tab, when the page opens and without news.
- `world-map.test.ts`: the layer, its badge, its two sizes and the flat stand-in.
- `use-updates.test.ts`: off the channel and back within five seconds, with a move missed: that answer catches up, and the next is live. `use-match.test.ts`: an answer that catches up gives no news.
- `events.test.ts`: a ferry and a shuttle flight between the same two stations read differently.
- `ObjectPictureTest.php`: the 24 new names, the new limits, and that each vehicle differs from the others in grey.
- In the browser: each kind of move in a solo match and in a room with two windows, light and dark, 390 px and 1440 px wide, with less motion, and a full board with the processor slowed four times.
- Then `npm run test`, `npm run types:check`, `npm run check`, the Four Fevers tests in Pest, Pint and `graphify update .`.

### How it is built

Bucket `t64-vehicles`. One developer makes the art (step 1), then after the owner's yes another makes steps 2 to 9. A reviewer and a refuter read and rerun it. No commit until the owner asks.

### Prior art & build-vs-reuse

- **Q1, what exists:** the render script, the sheet, the hook for movement and the path of each link, all in this game. `resources/js/lib/motion.ts` has `fly()`, which moves a copy in a straight line over the page.
- **Q2, candidates:** the script, sheet, hook and `settle()`: reuse. `fly()`: skip, since it lies over the whole page, cannot follow a curve and is not cut off by the map's window. Live 3D in the browser: skip, see Alternatives. CSS `offset-path`: skip, since sampled points do the same with what the map already animates.
- **Q3, strongest evidence against:** a turned picture has its light turned with it, up to 22.5 degrees. The stop after step 1 is there to see whether that shows.
- **Q4, what the research changed:**

| Decision                           | Changed (yes/no) | Origin                   | Note                                                         |
| ---------------------------------- | ---------------- | ------------------------ | ------------------------------------------------------------ |
| One sheet with higher limits       | yes              | internal peer/code audit | The sheet had 251 bytes left                                 |
| Pawns travel at the same time      | yes              | internal peer/code audit | Up to 8 moves in one answer, counted in two local matches    |
| 700 ms, and 1200 ms for everything | yes              | internal peer/code audit | Section 8 of `design-language.md`, pointed out by the reader |
| Pictures rendered from 3D          | no               | brief/baseline           | Unchanged (justified): T64 says "made as the objects of T62" |

External decision shifts: 0

- **Q5, where it stopped:** after the repository. No outside source was read, since every part has a working example in this game.

### Alternatives

- **Live 3D vehicles.** Free turning and real light, but a second drawing method over an SVG map, much more to load and a risk on phones. Not for one second of movement.
- **One picture from above, turned to any direction.** Three pictures instead of 24. But the board is seen from the side, and the light would turn with the vehicle by up to 180 degrees.
- **A second sheet for the vehicles.** The board would load no later than today. It needs a new address, a new type and a second fallback, to save about 35 kB once.
- **Flat symbols only.** Fastest, but T64 asks for 3D objects.
- **All trips, each in full.** Shows every vehicle of a bot, but takes up to 2.8 seconds with pawns at the same time, and up to 8 one after another. It breaks the limit of 1200 ms.

### Trade-offs

- The sheet grows by up to 35 kB for everyone who opens a match, also those with less motion.
- In a long answer with bots the order between players does not show, and neither do a pawn's trips before its last two. The log has both.
- Pieces come up to 700 ms later when someone travels, unless the player presses.
- A match that goes on by itself after 1000 ms can cut off the last bounce of a landing.
- The hook for the pieces gets more to do.

### What can't be undone

Nothing: no stored data, rule, address or message changes. A revert gives back today's page, and the old sheet is in git.

### What's still uncertain

- Whether a boat or plane of 28 px can be read on a phone. The stop after step 1 answers it on a computer, not on a real phone.
- How many bytes 24 pictures take. 35 kB is an estimate from today's 164 kB for 47 objects, most of them larger. If it is more, I come back to you.
- Whether two trips in 700 ms can be followed. I try it in the browser, and say so if they cannot.
- Whether the seat's shape covers too much of a vehicle of 28 px.
- Safari and a real phone are not tested here. The owner does that before the release, as for T62 and T63.

## Review record

Read once by gpt-6.3-astra on 2027-01-01. Each point was checked against the code.

- F1: fixed: everything in one answer now ends within 1200 ms. A pawn shows its last two trips, a vehicle takes 700 ms, and a long answer has its own test. Showing every trip is the other choice in decision 3.
- F2: fixed: step 7 marks the first answer after a short break, and it shows without movement. Two tests.
- F3: fixed: the arc is lower near the top of the map. I counted 9 of 1128 pairs that left it.
- F4: fixed: vehicles between the same two cities go beside each other. Tested with Göteborg and Helsinki.
- F5: fixed: only the undone action is removed, with the rule of `TakenActions.php`.
- F6: fixed: the map keeps the old pieces until the trip has ended, in place of a delay on each piece.
- F7: fixed: the log and the spoken text say by boat, plane or helicopter (decision 7).
