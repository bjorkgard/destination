# Effects that tell you what happened

Task T34, issue [#35](https://github.com/bjorkgard/destination/issues/35). Branch `feat/effects-pass`.

## ELI5

The table is finished, but much of what happens on it happens without a sound or a movement. Points change, cards move to another player and a trip is completed, and you only notice if you look at the right place.

After this, six moments can be felt. When it is your turn, a brass ring lands on your seat and your hand rises a little. When someone draws a card, the card goes to their seat. When someone claims a route, the points travel from the route to their seat.

When you complete a trip, your ticket lights up and a short text says what it is worth. When the last round begins, the lamp lights the whole table for a second. When the game ends, brass lands on the winner and the points of the trips travel into the scores. Then your flight begins, as today.

Nothing makes you wait. You can always play at once, and a new move ends the old movement.

Those who have asked their device for less motion see the same results and texts without movement. No rules change, and only people with beta access see it.

## Before → after

| Moment         | Before                                             | After                                                                                                                                         |
| -------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Your turn      | The lamp moves, the brass ring is just there       | The ring lands on your seat and your hand rises 6 px once                                                                                     |
| Another's turn | The lamp moves, the ring is just there             | The ring lands on their seat                                                                                                                  |
| You draw       | A card flies to your hand, always with its face up | From the deck it turns over on the way                                                                                                        |
| Others draw    | A number changes                                   | The card travels to their seat, face up from the row and face down from the deck                                                              |
| A route        | The pieces drop                                    | Then "+7" travels from the route to the seat                                                                                                  |
| Trip completed | The letter on the ticket turns brass               | The ticket gets lamp light, and a text says "Trip A completed. 10 points when the game ends"                                                  |
| Last round     | A line of text                                     | The lamp also takes in the whole table for 1.2 seconds. A phone on its side, which hides that line, gets a small "Last round" sign that stays |
| The result     | A list of numbers                                  | Brass on the winner, trip points and bonus travel into each score, everyone else is told their best thing                                     |
| Your flight    | Opens 1.5 seconds after the result                 | The same, and a test makes sure that the result's effects have ended by then                                                                  |

## Why it matters

"Every effect tells the player something happened" is a rule of the project, and today the most important events are the quietest. Version 2.0.0 (T35) waits for this task.

## What caused this work

T34 is next in `TODOS.md`. Its blockers T30 (the pieces) and T33 (the game screen) are done. The movements themselves were decided in T14: section 8 of `docs/design/design-language.md`, "Five beats of a game". This plan builds them and does not decide them again.

## Big decisions

1. **One big moment at a time, and the most important wins.** Pick: yes. If your claim completes a trip and also starts the last round, the lamp takes in the table and the ticket does not glow. The text about the trip shows all the same. The other way is to play them one after another, which takes up to 2.4 seconds and breaks the limit of 1.2 seconds in the design language.
2. **The result shows its final numbers from the start.** Pick: yes. Copies of the trip points travel into a score that is already right. The other way is to count up from the route points, which is more exciting but holds back the result, and the design language forbids that.
3. **Everyone who did not win is told their best thing.** Pick: yes, since the design language asks for it: most points for trips, longest route, most routes, or else their best trip, or else how many routes they have. It is one line of text for each player. "A personal record" is left out, because it needs new data from the server.
4. **"Trip completed" is a toast.** Pick: yes. It is the small text in the corner that the piles already use. It shows in games against bots and in rooms, and screen readers read it. The other way is a message on the table, which needs a press to go away and covers the piles.
5. **Sound (recommended off).** T32 and T33 passed sounds on to this task, but T34 in `TODOS.md` does not ask for them. They take recordings with licences, a mute button that is remembered, and rules for phones that are silenced. Better as a task of its own.
6. **Bigger outcome (recommended off): play back what happened.** After a pause, a button plays every move since your last one, in order: cards, routes, points. It would help most in rooms where people come and go for days. It takes the order of events, a start and stop control and a board that can show older positions. This plan makes the movements that it would need.

## Implementation plan

The page already gets every event, but no part of it turns events into movement, apart from your own card and the falling pieces. The one idea: a pure function compares the shown position with the new one and answers with a short list of effects, and one hook plays them, in one order, on the elements that are there. The movement helpers in `resources/js/lib/motion.ts` are reused, with two small additions. No change on the server, no new package and no change to rules, saved matches or routes. Nothing can be deleted except the comment that calls `glow` provisional.

### Files

| File                                                                   | Change                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resources/js/lib/motion.ts`                                           | `fly` can take a side that leaves, so that a card turns over on the way (with `turn`). New: `flyAway(thing, to, layer, delay)`, a copy that travels from a thing to a place and is taken away, and `nudge`, up 6 px and back |
| `resources/js/games/destination-goteborg/lib/table-effects.ts`         | New. `tableEffects(before, after)`: who the turn went to, cards drawn by others, claims with points, own trips completed, and the one big moment. `bestThing(results, seat, …)`                                              |
| `…/components/game/use-table-effects.ts`                               | New. Measures before the new position is drawn, plays after it, ends everything on the next call and when the page goes                                                                                                      |
| `…/components/game/use-card-flight.ts`                                 | A card from the deck brings its back. The hook above starts and ends the flight                                                                                                                                              |
| `…/components/game/use-piece-drop.ts`, `settleInTurn` in `motion.ts`   | The drop takes its start from the common order, and can be ended                                                                                                                                                             |
| `…/components/game/status-line.tsx`                                    | The "Last round" sign on a phone on its side. Hidden from screen readers, which already get the line                                                                                                                         |
| `…/components/game/seats.tsx`                                          | The brass ring is an element of its own, so that it can land. The score gets a mark that the points can find                                                                                                                 |
| `…/components/game/piles.tsx`, `ticket.tsx`, `table-grid.tsx`          | Marks for the row's places, the deck and each ticket, and `data-lamp="board"`                                                                                                                                                |
| `…/components/game/result-sheet.tsx`                                   | Brass on every first place, the best thing, and the points that travel                                                                                                                                                       |
| `…/components/game/your-flight.tsx`                                    | `AUTO_OPEN` is exported for the test                                                                                                                                                                                         |
| `resources/js/lib/lamp.ts`, `…/lib/table-moment.ts`                    | A `moment` that lights the page. It comes after a problem, a picked route and the last ten seconds of your own time, and before all else                                                                                     |
| `…/pages/games/show.tsx`                                               | Calls the hook in `handleAccepted`, `showLatest` and `update`, and keeps the moment of the last round for `--time-moment`                                                                                                    |
| `lang/sv.json`                                                         | The new texts in Swedish                                                                                                                                                                                                     |
| `docs/design/design-language.md`, `…/docs/table-design.md`, `TODOS.md` | What was built: `glow` is no longer provisional, "Last round" in section 10, `lastEvent` in section 8, T34 ticked                                                                                                            |
| Game manifest and changelog, `VERSION`, `CHANGELOG.md`                 | 1.15.1 to 1.16.0, and 0.5.27.0 to 0.5.28.0                                                                                                                                                                                   |

`…` is `resources/js/games/destination-goteborg`, and for `table-design.md` it is `app/Games/DestinationGoteborg`.

### How the effects are found

- New events are those with a higher `sequence` than the last one shown, as `gameNews` does it.
- **Your turn** cannot be read from `activeSeat` alone. Against bots, your move and all their moves come in one answer, and then it is your turn both before and after. So it is a new turn when you can choose an action now, and either could not before, or another seat has acted since. After your first of two cards it is not a new turn.
- **Cards of others:** the events are walked in order with the row that you saw. Your own draw empties the place you took, each draw of others empties one, and `row_replaced` empties all. A card flies only from a place that still holds a card you saw. If a new card of the same type has come into the row, it is not known which was taken, and nothing flies. A card from the deck flies with its back up, also when it is the type that the server hides.
- **Trips:** only trips that you hold and that are new in `completedTripIds`. After the end that list holds everyone's trips, so then your own seat's result is read. If your last claim both completes a trip and ends the game, the result has the movement, and the text says "Trip A completed. 10 points".
- **The ticket:** completed trips lie last in the stack, which shows three, or one on a phone on its side. If the ticket is not in sight, the whole stack glows.
- **The big moment:** the result, else the last round, else a completed trip.

### Order in time

1. Cards, pieces and points share one order, that of the events, your own move first. They start 60 ms apart, or closer when there are many, and the points of a route leave after its pieces.
2. The ring lands on the seat that is to act, and your hand rises, at the same time as the first of them, since you can play at once.
3. Everything has ended after 1200 ms. The hook holds every movement, also the falling pieces and your own card, and ends them all when a new position comes or you send a move.
4. The result: brass on the winner, then trip points and bonus into the scores, all seats within 1200 ms. The hook starts it when the game ends, not the sheet when it is drawn, so closing and opening the result does not play it again. The flight opens at least 1500 ms after the sheet has come.

### Steps, one commit each

1. `tableEffects` and `bestThing` with tests, written test first.
2. The helpers in `motion.ts` with tests.
3. The hook, the turn, the cards and the points.
4. The completed trip and the last round.
5. The result.
6. Texts, documents and versions.

### What people see when it is not the normal case

| Case                                                                     | What happens                                                                                                       |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| The page opens or is loaded again                                        | Nothing moves. There is no earlier position to compare with                                                        |
| The browser tab is hidden                                                | No copies are made. The position is right when you come back                                                       |
| A new position while something moves                                     | The old movement ends at once                                                                                      |
| You press something while something moves                                | It works at once. Copies take no presses, and are hidden from screen readers and the keyboard                      |
| Ten seconds or less left of your own time                                | The lamp stays on the time. The last round is told in text                                                         |
| You pick a route during the last round's light                           | The lamp comes down on the route                                                                                   |
| A route is claimed outside the part you see                              | No points travel. "Show move" is there as today                                                                    |
| An element is not on the page, such as the piles while trips are offered | That effect is left out, and the others play                                                                       |
| A move is refused or gets no answer                                      | No effect. The message says why, as today                                                                          |
| Reduced motion                                                           | No copies, no ring that lands, no nudge, no light for the last round. The texts, the brass and the marks are there |
| The guide                                                                | The same effects, but no toast in step 7, where the guide's own text says it                                       |
| A shared first place                                                     | Brass on everyone who shares it                                                                                    |
| No completed trips and no routes                                         | No points travel, and no line about a best thing                                                                   |

### Tests

- **`table-effects.test.ts`**: each kind of event; your new turn when bots answer in the same position; no new turn after the first card; the same type twice in the row; three taxis replaced and then a draw of a type that was thrown away; your own card not taken twice; a card that was never seen in the row; a hidden type; a last claim that completes your trip and also reveals the trips of others; several trips at once; a draw followed by a claim, in that order; which moment wins; nothing for the same or an older version.
- **`bestThing`**: each kind, a tie, a winner, a player with routes but no trips who leads nothing, and a player with nothing.
- **`motion.test.ts`**: a copy is hidden from screen readers and is taken away at the end and when it is ended early; the card shows its face when it lands; nothing with reduced motion.
- **`use-table-effects.test.ts`**: a missing element, a hidden tab, a route outside the picture, a trip whose ticket is not in sight, and a new position during playback, which leaves no copy and no movement behind. With five seats and the longest result, the last movement ends and all copies are gone before `AUTO_OPEN`. Closing and opening the result plays nothing.
- **`lamp.test.ts`, `table-moment.test.ts`**: the moment gives way to a problem, to a picked route and to the last ten seconds.
- **`status-line.test.ts`**: the "Last round" sign is there while another player acts.
- **`result-sheet.test.ts`**: the final score is in the first HTML; brass on a shared first place.
- **In the browser**: a whole game against bots and a room with two players, at 360 x 640, 768 x 1024, 640 x 360 and 1440 x 900, in day and evening, with and without reduced motion. The start of the last round on a phone on its side while another player acts. The frame rate while four bots move, with the processor slowed down four times.
- `composer ci:check` and `php artisan games:check-versions`.

### Prior art & build-vs-reuse

- **Q1, what exists:** `motion.ts` has `fly`, `settle`, `settleInTurn`, `turn` and `glow`. `gameNews` finds new events, `use-piece-drop` drops the pieces, `use-card-flight` flies your card, and `sonner` shows toasts.
- **Q2:** all of these: reuse. An animation library: skip, since the browser's own `element.animate()` already does what is needed here and the project asks before adding a package. No outside candidate was looked up.
- **Q3, the strongest argument against:** copies of elements that are placed by measuring can end up in the wrong place when the page scrolls during a flight. `fly` has the same limit today, for 320 ms.
- **Q4:** nothing changed. External decision shifts: 0.
- **Q5:** one pass through the project's own code and documents, no searches outside. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the movements are already decided and the helpers exist.

### Day one

All of it is on every device after the deploy of this pull request (0.5.28.0, game 1.16.0), on the match page `/games/destination-goteborg/matches/<id>`, for people with beta access.

| Action                               | Frequency             | Source                | Feature                                           | Route              | First build | Check                                            |
| ------------------------------------ | --------------------- | --------------------- | ------------------------------------------------- | ------------------ | ----------- | ------------------------------------------------ |
| Notice that it is your turn          | Every turn            | T34, "Turn change"    | The ring lands, the hand rises                    | Match page         | 0.5.28.0    | A room with two players                          |
| Draw a card and see what others draw | Most turns            | T34, "Card draw"      | Cards travel, and turn over from the deck         | Match page         | 0.5.28.0    | A game against four bots                         |
| Claim a route, or see one claimed    | Every few turns       | T34, "Route claim"    | Pieces drop, then the points travel               | Match page         | 0.5.28.0    | A game against four bots                         |
| Complete a trip                      | A few times in a game | T34, "Trip completed" | Lamp light on the ticket, and a toast             | Match page         | 0.5.28.0    | A claim that completes a trip, also in the guide |
| Learn that the last round has begun  | Once in a game        | T34, "Last round"     | The lamp takes in the table, and the sign         | Match page         | 0.5.28.0    | 640 x 360 with reduced motion                    |
| See who won, then your flight        | Once in a game        | T34, "Final scoring"  | Brass, points into the scores, best thing, flight | Match page, result | 0.5.28.0    | A finished game with five seats                  |

### What it won't do yet

- Sounds, playback, cards with moving parts and a living board (ideas from T28, T30 and T31).
- The markers on the score track slide. They stand in the right place at once, as today.
- "Anna is here", the first of the five beats. It belongs to the lobby and is not in this task.
- "A personal record" in the result.

### Alternatives

- **Each part of the table finds out by itself what changed**, as the pieces do. Then no one knows what else moves at the same time, and "one moment at a time" cannot be kept.
- **The server sends a list of effects.** It would be the same for everyone, but the events already say enough, and it would change the answer that all open pages read.
- **An animation library or the browser's view transitions.** The first is a new package. The second freezes the page while it runs, which breaks "input comes first".
- **Only glow, no travel.** Smaller, but the design language says that points travel, and light alone does not say where they went.

### Trade-offs

- One more thing to keep right: a new kind of event needs a line in `tableEffects` before it moves.
- Against bots, up to four seats can act in one answer, so up to 1.2 seconds of movement follows each of your moves. You can play during it.
- Tests can check what moves and when, but not how it feels. That takes a person who looks.

### What can't be undone

Nothing: it only changes what the browser draws. No data is stored, no message is sent and no access changes. Undoing the pull request brings back today's page, and the game is in closed beta.

### What's still uncertain

- Whether points and cards for four bots at once feel lively or messy. If messy, only the latest claim's points travel. Decided when it is seen in the browser.
- Whether the toast lies over the hand on a 360 px phone. If it does, it moves to the top on small screens.
- The frame rate on a real mid-range phone. Here it can only be tried with a slowed-down processor.

## Review record

- F1: fixed: a phone on its side gets a "Last round" sign that stays, also with reduced motion, with a test and a look at 640 x 360
- F2: fixed: at the end your own seat's result is compared, and the text about the trip still shows
- F3: fixed: the whole stack glows when the ticket is not in sight, and the text names the trip's letter
- F4: fixed: the row is followed event by event, and nothing flies from a place that is not certain
- F5: fixed: one order for cards, pieces and points, and one hook that can end them all
- F6: fixed: the test measures when the last movement ends with five seats, and the result plays only when the game ends
- F7: fixed: the last ten seconds of your own time come before the light of the last round
- F8: fixed: the last resort is the number of routes, with a test
