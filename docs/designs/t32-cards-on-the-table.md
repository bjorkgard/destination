# Cards on the table

Task T32, issue [#33](https://github.com/bjorkgard/destination/issues/33). Branch `feat/cards-on-the-table`.

## ELI5

Today your cards are small boxes in a row, and the cards you can take are buttons in a side panel.

After this they are cards. Your hand is a fan of large cards with the watercolour drawings. The two decks and the five open cards lie on felt.

Your trips become tickets with a small map that shows where they start and end.

When you draw a card, it flies from where it lay to your hand.

Each trip gets a letter, such as A. The same letter stands on its ticket and at both its stations on the board, for as long as you hold the trip.

No rules change. The panel with tabs stays until the next task, T33, which turns the whole page into one table. Only people with beta access see it.

## Before → after

|                      | Before                                                          | After                                                                                           |
| -------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Hand on a computer   | Nine boxes, pictures 44 px high, also for types you do not have | A fan of cards 120 x 168 px, of which 132 px show. Only the types you hold, each with its count |
| Hand on a phone      | Behind the tab "Cards"                                          | Also under the piles in the tab "Draw", 64 px wide cards                                        |
| Open cards and decks | Buttons with a picture strip, and two text buttons              | Seven cards on felt, the decks with a card back                                                 |
| A drawn card         | Is suddenly there, with "+1"                                    | Flies from its place to the hand and is marked                                                  |
| Trips                | Rows of text                                                    | Tickets with letter, stations, points and a mini map                                            |
| Letters              | Only while you choose trips                                     | As long as you hold the trip, on the ticket and the board                                       |

## Why it matters

Cards are what a player handles every turn. The drawings from T31 are hardly seen at 44 px. T33 needs these parts before it can put the whole game on one table.

## What caused this work

T32 is next in `TODOS.md`. Its blockers, T27 (the layout) and T31 (the drawings), are done.

## Big decisions

1. **Keep today's page with its panel and tabs, and change only the objects in it.** Pick: yes. T33 rebuilds the page. Doing both at once would be one very large change that is hard to judge.
2. **Open cards and decks are 72 px wide on a computer until T33, not 96.** Pick: 72, in two rows of four. The panel has 310 px inside. Three rows of 96 px cards need about 444 px of height, and at 1280 x 720 there are 410, or about 306 with five players. Then you would scroll to draw a card. T33 frees the space and uses 96.
3. **The hand takes about 50 px more height on a computer, so the board gets that much less.** Pick: yes. It is the size decided in T27, and the task asks for art large enough to see. At 1280 x 800 the whole map then no longer fits without scrolling, as T27 already says.
4. **The card backs are drawn in code, one for cards and one for trips.** Pick: yes. A calm pattern of rails in the game's navy costs nothing and is sharp at every size. The other way is two generated watercolours, for about a dollar.
5. **Types you do not hold are no longer shown.** Pick: yes, as T27 decided. You see what you have, not what you lack. The order is always the same.
6. **Pins for all unfinished trips are always on the board.** Pick: yes, as T27 decided. The letters are of little use without them. On a phone the overview gets fuller; T33 looks at pins that lie close together.
7. **Bigger outcome (recommended off): a hand that plans with you.** Point at a ticket, and the fan and the board show which cards you still lack for the shortest way there. That would help new players more than any drawing. It takes a route finder in the browser and a decision on how much help is fair, so it is a task of its own.

## Implementation plan

The problem: the cards look like form controls, and what you draw appears from nowhere. The one idea: use the table's own `PlayingCard` for every card and one new `Ticket` for every trip, inside today's page. Added: a ticket, a card back, a small fan calculation and one flight helper. Deleted: the tile hand, `FaceUpCard`, `DeckButton`, `TRIP_LETTERS` and the flag on the trip pins. No new packages, no server logic, no change to stored data.

### Owner's words

- Nathanael, 2026-12-25: "Create a branch for issue #33 and start a review" → does it

### Day one

The first build is this branch, run locally. After a merge and a deploy it is on the site, for people with beta access.

| Action                   | Frequency               | Source        | Feature               | Route                       | First build | Check                                           |
| ------------------------ | ----------------------- | ------------- | --------------------- | --------------------------- | ----------- | ----------------------------------------------- |
| See which cards you hold | Every turn              | owner words 1 | The fan               | A match against three bots  | This branch | Every type and count is named from a screenshot |
| Draw a card              | Most turns              | owner words 1 | Piles and flight      | The same match              | This branch | One tap, and the card lands in the hand         |
| Choose trips             | Start, and now and then | owner words 1 | Offered tickets       | The same match              | This branch | Ticket and pins have the same letter            |
| Check your trips         | Often                   | owner words 1 | Tickets, letters      | The same match              | This branch | The letter is the same after ten turns          |
| Play on a phone          | Often                   | owner words 1 | Compact piles and fan | The same match at 375 x 812 | This branch | Piles and hand show without scrolling           |

### Prior art & build-vs-reuse

- **Reuse:** `PlayingCard`, `CardPlace`, `TableSurface` and `MARK` (`components/table/`), `CardArt`, `groupHand`, `TripPins`, `lib/motion.ts`, the toast that the app already mounts. The preview at `/dev/table` has a fan and a deck to follow.
- **Pattern:** `use-piece-drop.ts` shows how a move by the player starts an animation after the new position is drawn.
- **Strongest evidence against:** T33 moves all of this. The parts stay; only where they lie changes. Decision 2 is the one size that T33 changes.
- Nothing was searched for outside the repository: layout, sizes and look were decided in T14 and T27.

### What was measured

On 2026-12-25 in Chromium, on today's guide page with three seats.

| Question                                       | Result                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| Side panel on a computer                       | 343 px wide, 310 inside. 442 px high at 1280 x 720, 622 at 1440 x 900 |
| Hand strip today                               | 100 px high, 680 px wide at 1024, 936 at 1280, 1096 at 1440           |
| Panel on a phone at 375 x 812                  | 264 px high, 232 inside. In the guide at 360 x 640: 221 px            |
| Calculated: nine cards beside the ticket stack | 67 px of each show at 1280, and 50 px at 1024 with the small stack    |
| Calculated: a phone's piles and hand           | 22 + 12 + 62 + 12 + 100 = 208 of 232 px                               |
| Not measured                                   | The new layout, five seats, larger text, a real phone                 |

### Files

In `resources/js/games/destination-goteborg/` unless it says otherwise.

| File                                                                 | Change                                                                                                           |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `components/game/hand.tsx`                                           | The fan. A list of shown cards with counts, `MARK` on those drawn since the last move, a dashed place when empty |
| `components/game/draw-panel.tsx`                                     | Piles from `PlayingCard`. Keeps the question before drawing trips, and "Pass"                                    |
| `components/game/card-back.tsx`                                      | New: the two backs, with the number of cards left                                                                |
| `components/game/ticket.tsx`                                         | New: `Ticket` with `MiniMap`, and `TicketStack`                                                                  |
| `components/game/trip-chooser.tsx`, `trips-panel.tsx`                | Show `Ticket`; the checkbox, the button and their names stay                                                     |
| `components/game/use-card-flight.ts`                                 | New: where a draw started, and the flight after it                                                               |
| `lib/fan.ts`                                                         | New: step, turn and drop of each card from the number of cards and the width                                     |
| `pages/games/show.tsx`                                               | Felt under hand and piles, letters and pins, the source of a draw, the stack beside the hand                     |
| `resources/js/lib/motion.ts`                                         | `fly`: moves a copy of a card between two places and takes it away                                               |
| `resources/js/lib/game.ts`                                           | `tripLetter(place)`, and the unfinished trips with their letters                                                 |
| `resources/js/components/game/board-shapes.tsx`                      | A pin always has a letter; the flag goes                                                                         |
| `lang/sv.json`                                                       | New strings, such as "No cards" / "Inga kort"                                                                    |
| `table-design.md`, `TODOS.md`, `README.md`, `docs/images/match.webp` | What was done and measured, new picture of a match with invented players                                         |
| Manifest and both changelogs, `VERSION`, `package.json`              | Destination Göteborg 1.12.0, Game Room 0.5.23.0                                                                  |

### Steps

1. **Letters.** `tripLetter` gives A to Z and then A1, B1 and so on, as there are 38 trips. Held trips use their place in `view.trips`, offered ones the places after. Sorting in the list does not change the letter. Pins stand for every unfinished trip until the game is over; a finished trip has them only while you show it.
2. **Ticket.** Card stock with a notch at each short side: letter, station names that wrap, points, and a map of 34 dots with the two stations and a line. The map is hidden from screen readers. A finished trip has brass and the word "Completed" and moves last.
3. **Fan.** From 1024 px: cards of 120 px, at most 110 from one to the next, turned at most 9 degrees. Below: 64 px, 48 apart, at most 4 degrees, scrolls sideways. A 6% border round the drawing. At least the number or symbol and the count of every card show. The number is printed in dark on card stock beside a dot in the line's colour, as `PlayingCard` does.
4. **Ticket stack** left of the hand on a computer: up to three edges with letters and a count for more. It opens the tab "Trips". 228 px wide, and 112 px under 1280.
5. **Piles.** From 1024 px four columns of 72 px: cards, trips and two open cards, then three open cards. Below, seven of 44 px in one row. A tap draws at once, as today. A taxi says "Whole turn" or "1st card only" on the card. A card you cannot take stays readable, says why in its name, and a press shows the reason as a toast. The card being sent stays raised; nothing else can be pressed. `data-action` stays on each control, since the guide points at it.
6. **Phone.** The hand lies under the piles in the tab "Draw", so the flight has somewhere to land. The tab "Cards" stays until T33, because you need it while you choose trips.
7. **Flight.** `send` remembers which place the draw came from, measured before the new position. After it is drawn, a copy of the card moves from there to its card in the hand with `move`, over everything, and is then taken away. The real card is there from the start, so nothing waits. Only your own presses fly. A new flight ends the old one.
8. **Finish.** Look at it, measure, documents, picture, versions, Pint, `graphify update .`, all suites.

### What can fail

| Failure                                          | What happens                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------- |
| The answer to a draw is refused, late or unknown | No flight. The remembered place is dropped, so a later position cannot start it |
| Another player's move arrives in the middle      | The flight goes on or ends; the cards are already right                         |
| The hand is not on screen when the card lands    | No flight, only the mark                                                        |
| Reduced motion                                   | No flight. The card has the mark                                                |
| A picture does not load                          | The card shows bare stock with number and count                                 |
| Nine types on a narrow window                    | The fan closes up; under 48 px per card it scrolls sideways                     |
| Double tap                                       | `send` and `isStrayPress` already stop the second one                           |
| Text at 200%                                     | Piles wrap and the panel scrolls                                                |

### Tests

- **`fan.test.ts`:** one, two and nine cards stay inside the width, within the largest step and turn, and in order.
- **`game.test.ts`:** letters for held and offered trips, after more trips are added, after one is finished, and past Z.
- **`hand.test.ts`, `draw-panel.test.ts`, `ticket.test.ts`:** names, counts and marks; empty hand; every pile has the right `data-action` or a reason; taxi notes; empty deck, and a deck that can be shuffled; the same letter on ticket and pin.
- **`use-card-flight.test.ts`:** which place a draw came from, and none after a refusal or for another player's draw.
- **Existing suites:** guide, board pins, module boundary, version guard, language files.
- **By eye, in Chromium and WebKit:** 1440 x 900, 1280 x 720, 1024 x 768, 768 x 1024, 640 x 360, 375 x 812 and 360 x 640, with two and five seats and nine types. Keyboard only, larger text, reduced motion, forced colours, and the whole guide.
- **Done when:** in screenshots at 375 and 1280 px each card in the hand can be named with its count, piles need no scrolling to draw in a normal match, and each unfinished ticket has the same letter as its two pins.

### What it won't do yet

- One table for the whole page, seats, the lamp and the shade beside the board: T33.
- The hand that lights up the paying cards when you pick a route, and slips for drawing and keeping trips: T33, with the slip's place. Until then today's list of payments and the question in the panel stay.
- Cards of other players flying, a card that turns over in the air, sounds: T34.

### Alternatives

- **Do T32 and T33 together.** No sizes that change twice. Not chosen: too large to review, and nothing to see until all is done.
- **A real 96 px pile now, with a panel that scrolls.** Matches T27 at once. Not chosen: drawing a card is the most common move and must not need scrolling.
- **Move the real card instead of a copy.** Less code. Not chosen: the panel and the phone's hand scroll and would cut the card off on its way.

### Trade-offs

- The board loses about 50 px of height on a computer.
- You no longer see at a glance which types you lack.
- Piles are smaller than the design's until T33.
- On a phone the hand can be seen in two tabs until T33.

### What can't be undone

Nothing: it changes only how the page looks and moves. No stored data, no messages, no money, and a revert brings the old hand back.

### What's still uncertain

- Whether 48 to 50 px of each card is enough for "10" beside a bike or ferry sign. If not, the sign goes under the count, and it is measured in step 3.
- Whether pins for five or more trips are too much on a phone's overview.
- Whether the taxi's note fits on a 44 px card in Swedish. If not, that card gets taller, as the design allows.
- How the flight feels on a real phone. Only browsers on this Mac are tried.

## Review record

- No other model read this plan. The reader (`gpt-6.3-astra` through Codex) has reached its usage limit until 2026-12-28, 11:16.
