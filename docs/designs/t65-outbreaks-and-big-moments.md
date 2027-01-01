# Outbreaks and other big moments: see why the board changed

Task T65 in `TODOS.md`, issue [#126](https://github.com/bjorkgard/destination/issues/126). Branch `feat/four-fevers-big-moments`.

## ELI5

When a city in Four Fevers breaks out today, all new pieces land at the same time. With a chain of three outbreaks the board is suddenly full, and you have to read the log to know why.
After this, the chain plays one city at a time. The city gets a number, one piece goes along each link to the cities next to it, and a full city that is hit gets the next number and breaks out after that.
Each outbreak takes 0.9 seconds, and the longest chain 4.5. Any press ends it at once, so you never have to wait.
The numbers stay on the map until the next move, and "Show again" plays it once more.
The other big moments get a movement too: the epidemic moves its marker and puts the used cards back on the deck, a cure turns the pieces pale from the city where it was found, and an eradicated fever gets its cross.
When the team wins, the pieces turn pale for a little over a second before the result comes. When it loses, you see the city or the deck that did it.
Players who have asked for less motion see the end, the numbers and the same texts at once.
No rule changes, and matches that are being played go on.

## Before → after

|                         | Before                                       | After                                                                                                                |
| ----------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A chain of outbreaks    | All pieces drop together, within 1.2 seconds | City by city, 0.9 seconds each, with a number on each city and a piece along each link                               |
| A full city that is hit | Nothing shows that it was hit                | The piece stops at its edge, and the city gets the next number                                                       |
| A protected city        | Nothing shows                                | The piece turns back at its edge                                                                                     |
| The outbreak track      | The marker is just there                     | It goes one step with each outbreak                                                                                  |
| An epidemic             | Three pieces drop, the marker is just there  | The marker of the rate moves, a card goes from the deck to the used pile, pieces drop, and the pile goes back on top |
| A cure                  | The pieces are pale at once                  | The vial lands full, and the pieces turn pale from that city outwards                                                |
| A fever is eradicated   | The number is a cross at once                | The cross lands                                                                                                      |
| The team wins           | The result covers the board at once          | The chain plays if there is one, the pieces turn pale for 1.2 seconds, then the result. A press brings it at once    |
| The team loses          | The lamp goes to the city or the deck        | The chain plays first, and then the lamp goes there                                                                  |
| Less motion, hidden tab | Everything is just there                     | The same, with the numbers on the cities                                                                             |

## Why it matters

Outbreaks are what the team fights. A player who does not understand why three regions filled up cannot plan against the next one. Of 634 infection cards that caused an outbreak in 150 simulated matches with normal bots, 97 (15%) became a chain of two or more and 33 (5%) one of three or more. The longest had five.

## What caused this work

T63, which blocked it, was merged on 2027-01-01, and so was T64. T65 is the last open task of the beautiful table in `TODOS.md`, and T67 (the sounds of the game) waits for it. Section 8 of `table-design.md` describes the chain but says "Not laid out".

## Big decisions

1. **A chain takes 0.9 seconds for each outbreak, at most 4.5 in all.** Pick: yes. `table-design.md` says that the whole chain ends within 1.2 seconds. Then three outbreaks get 0.4 seconds each, and the goal of the task, that someone can explain the chain after seeing it once, is unlikely to be met. It needs an exception from "1200 ms in all" in section 17 of the design language. The other choice is to keep 1.2 seconds and lean on the numbers, the text and "Show again".
2. **The number on a city is that of the outbreak track.** Pick: yes. The fourth outbreak of the match has a 4, as on the track and in "Outbreak 4 of 8 in Kraków". The design says 1, 2, 3 for each chain. But one answer can hold several chains, since a bot's whole turn comes at once in a solo match, and then there would be two cities with a 1.
3. **The match waits for the chain.** Pick: yes. Steps that come by themselves come after 1 second in a solo match, and a bot in a room acts after 1.5, which would cut the chain off. Both get the time of the chain on top. In a room your own steps only wait when you have time left for it, so a chain never costs you a turn. A person can still press at once. In a room another person's press then ends it for you too, but "Show again" has it only until that move. The log keeps it all.
4. **The result of a win waits until the board has shown it: 1.2 seconds, and longer when a chain came in the same answer.** Pick: yes. At worst, with pawns and the longest chain first, it is 6.4 seconds. The result lies over the middle of the board, so otherwise nobody sees the last cure. A press brings it at once, a screen reader is told at once, and with less motion it does not wait. It needs an exception too, since the design language says that motion never holds back a result.
5. **You see the chain in the browser before the rest is built.** Pick: yes. I prepare a match where the next card makes a chain of three, and you let someone who has not seen it try. That is the "done when" of the task, and I cannot test it myself.
6. **Cards that fly for a cure, a draw and a share, and "Your turn" and a station that land (recommended off).** They are rows in section 12 of `table-design.md`, but T65 in `TODOS.md` names only the big moments. On the board they would compete with them. If you want them, they fit a task of their own.
7. **Slow light on the sea and the routes (recommended off).** `TODOS.md` calls it optional. The design language says "Nothing moves by itself", it takes power on a phone through a whole match, and it needs a pause button and a speed check of its own.
8. **Bigger outcome (recommended off): "How we lost" plays the last turns again and points at the outbreak that decided it.** It would teach a team more than any effect, and make them want another try. It takes the stored events, a position for each of them and a way to choose the turning point. This task makes the part that plays a chain, which it would reuse.

## Implementation plan

The page gets one event for each outbreak, in order, with the cities that got a piece, those that wait and those that are protected, but draws only the end. The one idea: count the events forward from the position before, so that there is one position for each outbreak, and let the map show them one after another. Each step uses what T62 and T64 built: the pieces that drop, and the paths along the links. Added are one small file that works out the steps, a layer with numbers and travelling pieces, and a few moves of markers and cards on the board. The server changes one pause, the text about an outbreak gets one more part, and nothing can be deleted.

### What exists, checked in the code

- `Spread::breakOut()` sends one `outbreak` event for each city with `number`, `infected`, `waiting` and `protected`. Alphabetical order is already right. The 8th outbreak spreads nothing, and a match can also be lost by missing pieces in the middle of one.
- In a solo match `RunBots::handle()` plays on until a person can act, so one answer can hold a whole turn. In the local database one had 4 outbreaks, 8 moves and a cure, and another ended with 6. In the simulated matches the most in one turn was 7.
- In a room each step is its own answer. `SaveMatch` waits 1500 ms before a bot acts. On the page `STEP_PAUSE` is 1000 ms.
- `useMapMoves` shows the pieces of the position before while pawns travel, then lets `pieceMoves()` drop the new ones, and ends all of it for a new position, a zoom or a press.
- `linesOf()` in `lib/trips.ts` gives the points along a link, also over the edge of the map. It is not exported.
- `BoardPlaces` gets the final position, so its markers and numbers jump ahead of the map.
- `lampOf()` already stands on the first city of a chain, and after a loss on the city or the deck. `SpreadSlip` already tells each outbreak in words. `announce()` says everything at once.
- `tests/Fixtures/Games/FourFevers/answers/chain-of-outbreaks.json` has a chain of two with protected cities.
- `flyAway()` in `resources/js/lib/motion.ts` moves a copy between two places on the page.

### What plays, in this order

One answer can hold several things. They come in this order, and each part is left out when there is nothing for it.

1. Pawns travel, as today: at most 700 ms.
2. Pieces change up to the first outbreak, as today. A cure sweeps here, but only when the answer has no outbreak. Otherwise the pieces are pale at once, except for the cure that wins (4).
3. Each outbreak, at 900 ms. With more than five, 4500 ms shared by all.
    - 0 ms: the number lands on the city, and the marker goes one step on the track.
    - 60 ms: one piece goes along each link, 360 ms. To a full city it goes to the edge and goes clear. To a protected one it turns back at the edge.
    - 420 ms: all new pieces of this outbreak land together, 420 ms, and full cities get their number. So it ends at 840 ms.
    - In a shorter step each of these times shrinks as much. With eight outbreaks a step is 562 ms and a landing 262.
    - What happened between two chains, such as the next infection card, changes together with the start of the next one.
4. What came after the last outbreak. The cure that wins sweeps here, and then the result opens.

Without an outbreak all of it ends within 1200 ms, as today.

### Steps

1. **The steps of a chain.** New `resources/js/games/four-fevers/lib/chain.ts`, without React: `stagesOf(before, events, match)` counts `city_infected`, `fever_treated`, `medic_cleared`, `cure_found`, `rate_increased`, `infection_card_removed`, `infection_shuffled` and `outbreak` forward: the pieces, cures, both tracks, the used infection cards and how many are left in the deck. It gives a list of positions, each with the outbreak that leads to it. An outbreak that infects a city puts one piece there. When the last one does not have the same pieces, tracks and infection piles as `match`, it gives none, and the page does what it does today. So an event that it does not know can never leave a wrong board. Here are also `chainTime(events)` and `numbersOf(events)`: every number of each city that broke out. Each outbreak is known by its event and its infection card. A full city that waits only gets a number when an outbreak of it follows on the same card.
2. **The map.** `use-map-moves.ts`: after the trips it goes through the stages with one timer. The match that it gives the map is the stage that shows, with all that step 1 counts. It also tells the page whether something plays, as the one answer to that question: the lamp and the result read it, and no other timer exists. `pieceMoves()` is used between two stages in place of before and now. Everything that ends a trip today ends the chain too. `linesOf()` is exported and takes two cities, and travelling pieces are drawn in the layer `travellers` with the object of their fever. `settle()` in `resources/js/lib/motion.ts` can be told how long it takes.
3. **The numbers.** `world-map.tsx`: a layer `numbers-of-outbreaks` over the objects, a round badge of 18 px with a number of at least 12 px in the colour of the outbreak marker, and in the colour of a loss for the 8th. It stands at the upper left of the city. A city that broke out twice in one answer has both, as "1, 4", in a wider badge. It shows as long as the position does, also with less motion. It is hidden from screen readers, which have the text.
4. **The time.** `lib/moment.ts`: `pauseLength()` adds `chainTime()` of the latest answer to the pause of a step that comes by itself. On the own turn in a room it does so only when more than that time and 10 seconds are left, since a turn that runs out is counted as missed. `SaveMatch.php` adds the same to the pause of a bot in a room. Both have the numbers 900 and 4500, with a comment that names the other file.
5. **"Show again".** A button in the slips of the spread, the epidemic and the loss, and in the sheet "since your last move", when the latest answer has an outbreak. It closes the sheet and plays from the first outbreak. It changes nothing in the match, and in a solo match nothing goes on by itself meanwhile. In a room the server does not wait for it, so the next move or the end of the time ends it. It is not there with less motion. The text is in section 14 already, in both languages.
6. **The words.** `lib/events.ts`: an outbreak also says which full cities it hit, "Already full: Havana and Houston" ("Redan fulla: Havanna och Houston"), in the log, the slip and for screen readers. Otherwise nobody who only reads can know that Halifax hit both, and not Havana the other. It does not say that they break out, since the match can end first.
7. **Stop: the owner tries the chain.** A script in the bucket, which is not committed, prepares a solo match in the local database where "Turn card 1" makes a chain of three.
8. **The board.** `world-map.tsx` gives `BoardPlaces` the position of the map in place of the final one. In `board-places.tsx` the markers of both tracks go from their last place with `move`, the full vial and the cross land with `settle`, and in an epidemic a card goes from the deck to the used pile and the pile goes back on the deck when it is reshuffled, with `move`. The piles follow the position of the map, so a card that a bot turns after the reshuffle is not seen before it. When no card was reshuffled, nothing goes back. In small windows, where the places do not lie on the board, the numbers in the row just change, as today.
9. **The cure and the ends.** In `use-map-moves.ts` the old look of the pieces lies over the new one and goes clear, city by city by the distance from the city where the cure was found, all within 1200 ms. The city is where the pawn of `seat` in `cure_found` stands after the trips before it. In `match.tsx` the result of a win opens when the map has played everything, and then gets the focus if the person's own press won. After a loss the slip comes at once, but the lamp, and the map that follows it, go to the city or the deck when the chain is over. A press, less motion, a hidden tab and a page that is loaded after the end do not wait.
10. **Documents.** `table-design.md`: section 8 (laid out, the numbers, the time), 12 (what T65 has built, and which rows nobody has built) and 15. `design-language.md`: two rows in section 17. The manifest and `app/Games/FourFevers/CHANGELOG.md` go to 1.20.0, `VERSION` and `CHANGELOG.md` to 0.7.21.0. Tick T65 in `TODOS.md`. The README names no game in beta, so it does not change.

### What can go wrong

| What                                                             | What happens                                                                                       |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| The next position comes in the middle of a chain                 | The chain ends, and the new position shows with its own movement                                   |
| A press in the middle of a chain                                 | The end shows at once, with the numbers, and the press does what it does                           |
| The map zooms by itself for the slip                             | The chain starts again at the new scale, as trips do today                                         |
| An event that the page does not know, as after a deploy          | The counted pieces do not fit, and all pieces drop together, as today                              |
| An action was taken back in the same answer                      | The same: no stages                                                                                |
| The match is lost by missing pieces in the middle of an outbreak | The cities that got a piece get it, the lamp stands on the one that did not, and the slip says why |
| A city of the chain lies outside a close map, or under the slip  | The map does not move for it. The slip names it, and "Whole map" shows all of it                   |
| The connection breaks, or the page is loaded again               | Only the end shows, without numbers. The log tells the chain                                       |
| The picture of the objects is missing                            | The flat stand-ins travel                                                                          |
| The own time in a room is almost up                              | The step comes after 1 second as today, and cuts the chain off                                     |
| A bot or the clock acts during "Show again" in a room            | It ends, and the new position shows                                                                |
| The pause of the server and that of the page differ a little     | The next card cuts off the last part of a landing                                                  |

### Tests

- `lib/chain.test.ts`: the saved chain of two gives two stages, and the last has the pieces of the match. Three outbreaks in a row, with a waiting city that gets its number. Two chains in one answer with a treatment between them. The 8th outbreak, which spreads nothing. A loss by missing pieces. An unknown event and an action taken back give no stages. Anchorage with numbers 1 and 4 and Vancouver with 2 and 3, from two cards. Halifax that hits two full cities at 7, of which only Havana reaches 8. An epidemic, an outbreak, a reshuffle and one more card in one answer, with the piles at each stage, and a reshuffle of no cards. 3 outbreaks take 2700 ms, 5 take 4500 and 8 take 4500.
- `use-map-moves.test.ts`: the map shows each stage in order. A press, a key, a new position and a zoom end it. Nothing plays with less motion, in a hidden tab or without news. Trips come before the chain. A cure sweeps from its city and ends within 1200 ms, and not when there is an outbreak. With five neighbours, and with eight outbreaks, every piece has landed before the next step and nothing is left behind. The cure that wins sweeps after a chain in the same answer. An answer without an outbreak moves as before, which the tests of T62 and T64 already check.
- `events.test.ts`: the full cities that Halifax hit, in both languages.
- `world-map.test.ts`: the numbers, two on one city, the 8th in its own colour, and the numbers also without movement.
- `moment.test.ts`: the pause is longer by the chain, but not on the own turn with 12 seconds left and three outbreaks. The result waits while something plays, and after a loss the lamp does.
- `match.test.ts`: "Show again" plays and sends nothing, the result gets the focus after an own win, and a loaded page shows the result at once. A win and a loss with a chain in the same answer, played out and ended by a press. In a room "Show again" ends when a bot acts.
- `board-places.test.ts`: the markers follow the position of the map.
- `TurnTimeTest.php`: a bot in a room acts after 1500 ms, after 4200 with three outbreaks, and after 6000 with seven.
- In the browser: the prepared chain at 390, 768 and 1440 px, light and dark, with less motion, a room with two windows, and the processor slowed four times.
- Then, side by side, `npm run test`, `npm run types:check`, `npm run check` and the Four Fevers tests in Pest. Then Pint and `graphify update .`.

### How it is built

Bucket `t65-big-moments`. One developer builds steps 1 to 6, then the owner tries the chain. After the owner's yes another builds steps 8 to 10. A reviewer and a refuter read and rerun it. No commit until the owner asks.

### Prior art & build-vs-reuse

- **Q1, what exists:** the events, the dropping pieces, the paths along links, the lamp, the texts and `flyAway()`, all in this repository.
- **Q2, candidates:** `useMapMoves`, `pieceMoves()`, `linesOf()`, `settle()`, `move()` and `flyAway()`: reuse. An animation library: skip, since the page has what it needs and the project adds no packages without approval. Positions from the server for each outbreak: skip, see Alternatives.
- **Q3, strongest evidence against:** the page counts pieces by itself, which is a second copy of a rule of the engine. The check against the final position makes that safe, since a difference gives today's behaviour.
- **Q4, what the research changed:**

| Decision                                      | Changed (yes/no) | Origin                   | Note                                                                 |
| --------------------------------------------- | ---------------- | ------------------------ | -------------------------------------------------------------------- |
| 0.9 seconds for each outbreak, not 1.2 in all | yes              | engineering judgment     | The "done when" of T65 against section 8 of `table-design.md`        |
| The number of the track on the city           | yes              | internal peer/code audit | One answer can hold several chains                                   |
| The match waits for the chain                 | yes              | internal peer/code audit | Pauses of 1000 and 1500 ms would cut it off                          |
| Steps counted on the page                     | no               | brief/baseline           | Unchanged (justified): the events of T49 were made in order for this |

External decision shifts: 0

- **Q5, where it stopped:** after the repository, the local database and 150 simulated matches. No outside source was read, since every part has a working example in this game.

### Alternatives

- **The whole chain within 1.2 seconds, as the design says.** No exception and no longer pause. But three outbreaks get 0.4 seconds each, and the pieces alone take 0.42 to land.
- **The server sends a position for each outbreak.** The page would count nothing. But each answer grows, and saved events would need it too. The events already say everything.
- **Each outbreak as an answer of its own, with a press between them.** Everyone would follow. But it changes the turn and the pauses for events, and the rules let nobody act in the middle of a chain.
- **Only numbers and arrows, without movement.** Cheapest, and the same with less motion. But the order must then be read, and T65 asks for a chain that spreads step by step.

### Trade-offs

- A turn with a chain of three takes 2.7 seconds longer when it goes on by itself. In a room everyone waits for that on a bot's turn.
- Two exceptions from the design language.
- `use-map-moves.ts` is over 500 lines already and gets more to do.
- The slip and the screen reader tell the whole chain while the map is at its first city.
- The time of a chain stands in two files, one in PHP and one in TypeScript.

### What can't be undone

Nothing: no stored data, rule, address or message changes, and the game is in beta. A revert gives back today's page and pause.

### What's still uncertain

- Whether 0.9 seconds is enough to explain three outbreaks after one look. The stop in step 7 answers it, and the time is one number in each of two files.
- Whether a badge of 18 px can be read on a phone, where the whole map has about 14 px for a city, without hiding the numbers of the pieces.
- Whether seven links with travelling pieces run smoothly on a slow phone. I measure with a slowed processor, not on a real phone.
- Safari and a real phone are not tested here. The owner does that before the release, as for T62 to T64.

## Review record

Read once by gpt-6.3-astra on 2027-01-01. Each point was checked against the code.

- F1: fixed: on the own turn in a room the longer pause is only used when the time allows it, and the plan says that a bot or the clock ends "Show again". Two tests.
- F2: fixed: the map alone says whether something plays. The cure that wins sweeps after the chain, the result opens after that, and the lamp of a loss waits for the chain. Tests for both ends.
- F3: fixed: new step 6, the text of an outbreak names the full cities that it hit, without promising that they break out.
- F4: fixed: each outbreak is known by its event and its card, a waiting city gets a number only when its outbreak follows, and a city can show two numbers.
- F5: fixed: travel and landing end at 840 of 900 ms, pieces of one outbreak land together, and all times shrink together in a shorter step.
- F6: fixed: the stages also count the used infection cards and the deck, and the piles on the board follow them.
