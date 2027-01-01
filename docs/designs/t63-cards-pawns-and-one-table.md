# Four Fevers: cards, roles and one table

Built 2027-01-01. It differs from this plan: the Operations Expert's symbol is a hammer, and the symbol stands under the pawn on the buttons that choose a pawn and beside it elsewhere. The code and `table-design.md` say what was built.

Task T63, issue [#124](https://github.com/bjorkgard/destination/issues/124). Branch `feat/four-fevers-cards-and-table`.

## ELI5

The board of Four Fevers looks finished, but the cards below it are white and empty.
Each city card gets a piece of our own painted map, with its city in the middle. So the card also shows where the city is.
The five event cards and the seven roles get a drawing each, in ink and watercolour. An image generator draws those twelve, and you approve them before they go into the game.
Each role also gets a small symbol. It stands beside the role's name, and on the pawn where there is room, so you can see who is the Medic without reading.
When an epidemic comes, its slip looks like a dark card with the three steps.
The column on the right stops looking like a stack of boxes: the turn and the actions lie on one sheet of paper.
Nothing in the rules changes, and only people with beta access see it.

## Before → after

| What                                     | Today                                    | After                                                         |
| ---------------------------------------- | ---------------------------------------- | ------------------------------------------------------------- |
| City card in the hand, from 1435 px wide | Coloured band, name, empty white         | The same, and the painted map round the city                  |
| City card on the used pile               | The map in flat colours                  | The painted map                                               |
| Event card                               | Band and name. A symbol on the used pile | Its own drawing                                               |
| Epidemic card                            | A white slip with three steps            | The same slip as a dark card, with a drawn mark for each step |
| Your role card                           | The role's name                          | Portrait and symbol                                           |
| The sheet about a player                 | Words only                               | The portrait beside the words                                 |
| Pawn                                     | Colour and shape of the seat             | The same, and the symbol of the role where there is room      |
| A research station outside the map       | Only the word                            | The small house beside the word                               |
| Lists where you choose a pawn or a city  | Names only                               | The pawns and the house beside the names                      |
| Turn and actions on a wide screen        | One panel and up to six boxes            | One sheet. Only what you can press looks like a button        |
| Hand on a phone or tablet                | Band and name                            | The same: there is no room for a picture                      |

## Why it matters

After the map, the cards and the roles are what a player looks at most. T64 (vehicles), T65 (outbreaks) and three more tasks wait for this one.

## What caused this work

Issue #124 is next for Four Fevers. Its four blockers (#117, #122, #123 and #166) are closed. Two parts of the task are done already: the pawns and stations on the map (T62), and the card places and both card backs (T79).

## Big decisions

1. **City cards show our painted map, not a drawing of each city.** Pick: the map. It is our own art, it helps you find the city, and it costs nothing more to load. The other way is 48 generated city scenes: more beautiful one by one, but 48 more drawings for you to approve.
2. **Twelve drawings from OpenAI's generator, for at most 5 US dollars.** Pick: yes, with the prompt style of the cards in Destination Göteborg. My estimate is 3 dollars: twelve drawings, four tries each, at 0.06 dollars a picture. That price is from T17 and was never checked against an invoice, so I look up today's price first. The other way is portraits that I draw in code. They cost nothing, but faces made that way look stiff.
3. **You approve the twelve drawings before I build with them.** Pick: yes. You get one picture with all of them, large and in their real sizes.
4. **The turn and the actions lie on one sheet.** Pick: yes. A row you cannot use becomes grey text with its reason, without the dashed box that `table-design.md` asks for today. The places and sizes of everything stay. The other way is to keep the boxes as they are.
5. **A pawn shows its role symbol only where it can be read.** Pick: yes. The symbol shows when at least 14 px of the pawn are free for it. That is so for most single pawns on a large screen, but not when four pawns share a city, as at the start of a match, and not on a phone's whole map. There the seat's shape tells the players apart, and the seat has the role's name. The other way is larger pawns, which would cover the numbers and the neighbours.
6. **Bigger outcome (recommended off): cards that move.** A card turns over when it is drawn, and its picture comes to life for a moment. It takes drawings in layers and an animation for each kind of card. T65 is the better place for it.

## Implementation plan

The problem: the cards, roles and pawns outside the map are still the flat stand-ins from the first playable version. The one idea: reuse the painted map for the 48 cities, and put the twelve new drawings on one sheet of pictures, as the 3D objects are. Added are one picture sheet in two formats, one small component for the picture on a card, and seven symbols. No new package, no change in rules, saved matches or what the server sends about a match. The flat map that the used card draws today stays as the stand-in while the picture loads.

### Day one

The first build is this branch, run locally at 1440 px. After the merge and a deploy it is on the site, for people with beta access.

| Action                    | Frequency           | Source     | Feature                                    | Route                                             | First build | Check                                                       |
| ------------------------- | ------------------- | ---------- | ------------------------------------------ | ------------------------------------------------- | ----------- | ----------------------------------------------------------- |
| See which cities you hold | Every turn          | Issue #124 | The map on the cards in the hand           | `/games/four-fevers/play`, then a match with bots | This branch | The city can be found on the board from its card            |
| See what you can do now   | Every turn          | Issue #124 | One sheet for the turn and the actions     | The same match                                    | This branch | What can be pressed is told apart at a glance, also in grey |
| See who has which role    | Most turns          | Issue #124 | Symbols in seats and on pawns              | The same match, four players                      | This branch | Each of the seven symbols can be told apart                 |
| Read what your role does  | The first turns     | Issue #124 | Portrait on the role card and in the sheet | The same match, press the role card               | This branch | The text is as easy to read as today                        |
| Meet an epidemic          | A few times a match | Issue #124 | The dark card in the slip                  | The same match                                    | This branch | The three steps are read without help                       |
| Play on a phone           | Often               | Issue #124 | Portraits in sheets and slips              | The same match at 375 x 812                       | This branch | Nothing on the table is smaller or lower than today         |

### Checked in the code

- Used cards on the board draw the land in flat colours (`board-places.tsx:379`). Cards in the hand have no picture (`hand.tsx:168`).
- An epidemic card never reaches a hand or the used pile: the engine takes it out when it is drawn (`Engine.php:312`). The only place a player meets it is `EpidemicSlip` (`slip-pauses.tsx:209`).
- Up to four pawns share one place in a city, in two rows that overlap (`city-picture.ts:257`).
- The lists for the Dispatcher and Airlift have only names and cities (`slip-choices.tsx:479`), and the Cities sheet has plain text (`facts.ts:29`).
- The globe and the germ on the card backs exist (`board-places.tsx:314`) and differ in more than colour. They are kept, and you see them in the final approval.
- `table-design.md` section 10 says that a card has no room for a picture under 1435 px. The pictures of the board at 768 and 375 px agree.
- Pictures of a beta game are not public: `MapPictureController` sends them behind the beta check. The new sheet goes the same way.
- The design language (section 10) wants card art in ink and watercolour, and the marks of players outside the board flat. So pawns in seats, lists and sheets stay flat.

### Files

| File                                                                                                                | Change                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `resources/art/four-fevers/cards/*.webp`                                                                            | New: twelve source drawings                                                                             |
| `resources/art/four-fevers/SOURCES.md`                                                                              | Prompts, model, date, terms, SHA-256 and the encode command                                             |
| `resources/games/four-fevers/cards.avif`, `cards.webp`                                                              | New: one sheet, 4 x 3 cells of 480 x 320 px                                                             |
| `MapPictureController.php`, `routes.php`, `MatchController.php`, `types.ts`                                         | The new sheet: two names, one pattern, one address                                                      |
| `components/card-picture.tsx`                                                                                       | New: the map round a city, or a cell of the sheet                                                       |
| `components/role-symbol.tsx`                                                                                        | New: seven shapes in a box of 24, as `FeverShape`                                                       |
| `components/pawn.tsx`, `world-map.tsx`                                                                              | The symbol on the pawn. `Station` moves to a file of its own, so that the slips can use it              |
| `hand.tsx`, `board-places.tsx`, `sheets.tsx`, `seats.tsx`, `slip-choices.tsx`, `slip-pauses.tsx`, `status-line.tsx` | Use them                                                                                                |
| `actions.tsx`, `turn.tsx`, `table.tsx`                                                                              | One sheet for the turn and the actions                                                                  |
| `table-design.md`, `TODOS.md`, both changelogs, manifest, `VERSION`                                                 | Four Fevers 1.18.0, Game Room 0.7.19.0. The platform changelog does not name the game                   |
| `resources/markdown/credits.en.md`, `credits.sv.md`                                                                 | That drawings on cards come from the generator, in words that fit every game and do not reveal this one |

### Steps

1. **Symbols.** Planner: a card in a folder. Dispatcher: two crossing arrows. Medic: a plaster, not a cross, because the red cross is a protected emblem. Operations Expert: a hammer, since a crane hook looked like an undo arrow. Quarantine Specialist: a shield. Researcher: an open book. Scientist: a flask. All seven must differ in grey at 14 px.
2. **Drawings.** Seven invented people with the tool of their role, and five scenes for the events. No text, no flag, no logo, nobody real, and nothing that resembles the printed game. A script keeps a cost log. Before the first request it takes today's price for the chosen model and size. Before each request, retries too, it sets aside the highest price of one picture and stops if that does not fit within the 5 dollars. If the answer is lost, the money counts as spent.
3. **Stop: you approve** the drawings and the symbols on one picture. Nothing below uses a drawing before that.
4. **Sheet and address.** Encode, add to the controller and the route, and regenerate `page.json`.
5. **Cards.** The picture fills what the name leaves. City: the painted map, about 180 units wide, with the city's disc. Infection card: the same under its green tint, with a dark edge all round. Epidemic: `EpidemicSlip` becomes a dark card with a mark for each step, drawn in code. Its words, its buttons and the number of used cards stay as they are, and nothing is added to the used pile.
6. **Roles and pawns.** Portrait on the role card from tablet size up. When an event is stored on that card, the event takes the portrait's place. Portrait in the player's sheet and in the slip that begins a match. On the map the symbol is a light disc over the foot of the pawn, inside its present outline, so no city needs more room. `city-picture.ts` decides if it shows: 14 px of the pawn must be free of everything in front of it. In seats it stands beside the role's name from tablet size up. The lists for the Dispatcher and Airlift show the flat pawn beside each name. In the Cities sheet each row shows the pawns and the house that stand there, beside the same text as today. The house also stands in the list of stations to move.
7. **One sheet.** Turn and actions share one paper in the wide layout. Rows that can be used keep the look of a button and at least 44 px. Order, words and keyboard stay.
8. **Look and measure** at 375, 768, 1024 and 1440 px, by day and in the evening, in both languages, with 200% text, forced colours and more contrast.
9. **Stop: you approve** the whole table at 375, 768 and 1440 px, by day and in the evening. That is the task's own "done when".
10. **Finish.** New pictures in `table-design.md`, versions, documents, Pint, `graphify update .`, all suites. Tick T63, and close #124 with the pull request.

### What can fail

| Failure                                                      | What happens                                                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| The sheet or the map is slow or does not load                | The band, name and symbol are text and drawings in code. City cards show the flat map, the others plain card |
| Someone without beta access asks for the sheet               | 404, as for the map                                                                                          |
| The generator is not available, or the limit is reached      | I stop and tell you. Steps 1, 5 (cities and epidemic) and 7 do not need it                                   |
| A drawing resembles a real person, brand or the printed game | It is thrown away in step 2                                                                                  |
| Name and picture collide on a card with a long name          | The name wins, and the picture gets what is left                                                             |
| The symbol hides which player a pawn belongs to              | The head of the pawn stays clear, since the disc lies over the foot                                          |
| A disc would be hidden or too small                          | It is not shown. The test of crowded positions checks that                                                   |
| More contrast or forced colours                              | No pictures. Band, name and symbol stay                                                                      |

### Tests

- **PHP:** the sheet has the right size, is within its bytes and has no metadata. The sources match `SOURCES.md`. Guests and players without beta access get 404, and a tester gets the file. These extend the tests that the map and the objects have.
- **Epidemic:** the slip in a real single and a real double epidemic, and after a reload that does not know the city. The number of used cards is unchanged.
- **Lists:** a city with several players and a station shows each pawn and the house, and reads the same to a screen reader as today.
- **Page:** every role has its own symbol and its own cell, and every event its own cell. A city card is centred on its city. An event and a card without a picture still say their name. A stored event takes the portrait's place. A row that cannot be used keeps `aria-disabled` and its reason.
- **Positions:** four players at the start, at 1143 x 710 and 1440 x 900, the back row too, and the 24 crowded positions: a disc that shows is at least 14 px, inside its pawn and free of what lies in front of it.
- **By eye:** step 8.

### Prior art & build-vs-reuse

- **Q1, what exists:** `UsedCard` with a piece of the map, the picture sheet and its controller, `FeverShape` and `Pawn` in this game, and the prompt, the script's rules and the approval of T31 in Destination Göteborg.
- **Q2:** reuse the map, the controller and the prompt style. Adapt `UsedCard` into the shared picture. Build the seven symbols and twelve drawings. Nothing outside the repository was searched: the style and the tool were decided earlier.
- **Q3, strongest evidence against:** 48 pieces of one blue map look alike. The band, the name and the coast tell them apart, and step 9 shows if that is enough.
- **Q4, what the research changed:** the 48 city drawings became pieces of the map, and both card backs fell out of the work.
- **Q5:** one pass through this repository.

### Alternatives

- **48 generated city scenes.** See decision 1. They can be added later in the same place on the card.
- **One drawing for each of the four regions.** Cheap, but it says little, and the map says more.
- **Twelve files for each size and format instead of one sheet.** Smaller first load, but 24 or more addresses. The sheet follows what the 3D objects do.
- **New 3D pawns with a symbol in the model.** Seven roles times four seats is 28 pawns to render. A disc drawn by the page does the same.
- **Change nothing but the cards.** Smaller, but the task also asks for symbols, portraits and one table.

### Trade-offs

- The match page loads about 300 KB more the first time. This is a guess from T31's file sizes, and step 4 measures it.
- A person on a phone sees the portraits only in sheets and slips, and no card pictures in the hand.
- Generated drawings cannot be made again exactly, so the sources stay in the repository.
- The symbol on a pawn is small, 14 px and up, and is missing in a full city.

### What can't be undone

- The money for the drawings, at most 5 US dollars.
- The source drawings, a few megabytes, stay in the git history after a revert.
- The prompts are sent to OpenAI. They describe invented people and scenes, and hold no player data and not the name of the game.

### What's still uncertain

- Whether the generator answers and what it costs today. This computer has a key for it, but nothing has been sent.
- Whether the model still draws in the same style as in December 2026.
- Whether watercolour on white card looks right beside the dark blue board. Step 3 shows a drawing next to the board.
- Whether the seven symbols can be told apart at 14 px. Step 3 shows them in that size.
- No real phone is tried. The task before this one left that to you as well.

## Review record

One other model (`gpt-6.3-astra`) read the plan once, 2027-01-01. Claude checked its points against the code.

- F1: fixed: the epidemic's dark face goes to `EpidemicSlip`, since the card never reaches the used pile. Tests for one, two and a reload were added.
- F2: fixed: a pawn shows its symbol only where 14 px are free, not from a fixed scale. The start with four players is tested at two sizes.
- F3: fixed: the lists for the Dispatcher and Airlift, the Cities sheet and the list of stations are named in step 6, with a test.
- F4: fixed: the price is looked up first, each request sets money aside, and a lost answer counts as spent.
