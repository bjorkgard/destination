# Four Fevers: table and board design

Task T45, issue [#106](https://github.com/bjorkgard/destination/issues/106). Branch `docs/four-fevers-table-design`. Approved by the owner 2026-12-27, without a Day-one table (A2).

## ELI5

Four Fevers has rules but no picture of what a player sees. This task is the drawing before the building.

We write one document that says where everything lies on the table: the world map, the four players and their open cards, the roles, the turn's checklist, the tracks, the decks, the chat and the sound switch. It says it for a computer, a tablet and a phone.

You get a picture of the board for each of those three widths. They show the layout with flat shapes, not finished art. The task is done when you have said yes to them.

A true world map does not work. Helsinki and Riga would lie 3 pixels apart on a phone. So we move the cities apart and draw the land around them, as we did with Göteborg.

No game code is written. The tasks that build the game take their answers from the document.

## Before → after

|                        | Before                                       | After                                                                                 |
| ---------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------- |
| The match screen       | A list of parts in `TODOS.md`                | Every part has a place and a size at 1440, 768 and 375 px, and on a phone on its side |
| The map                | 48 cities and 90 links in a table            | A place on the board for each city, checked for distance and crossing lines           |
| What is always in view | "Decide it"                                  | A list: always, in the close view, or after a press                                   |
| The four fevers        | Names only                                   | A colour, a shape, a symbol and a material each, that can be told apart in grey       |
| The two open questions | Pictures or real 3D. Day and evening, or not | Answered, see the decisions below                                                     |
| Later design tasks     | Each would decide the layout again           | A table that says which section each of T47, T55 to T57 and T61 to T69 takes          |

## Why it matters

T55 (the first playable board) and T62 (the pieces) wait for this directly, and T56, T61 and T63 to T65 after them. A layout mistake costs a changed line today and a rebuilt screen after T63.

A phone is the hard part. It must show 48 cities, four hands that everyone may see, two tracks, two decks and a checklist. Destination Göteborg has 34 stations and hidden hands.

## What caused this work

T45 is next in `TODOS.md`. Its only blocker, T44 (the rules), was finished on 2026-12-27.

## Big decisions

1. **The disease pieces are pictures made in 3D beforehand, not live 3D.** Pick: pictures, moved with CSS. There can be 96 of them on the board. Pictures work without WebGL, cost a phone little, and live 3D would need pictures as a fallback anyway. The other way, three.js, gives light that moves over the pieces. The lamp here always shines from the top left, so little is lost.
2. **Both day and evening.** Pick: both. The board is dark in both, so the mood stays, and only the table, felt and sheets around it change. Evening only would override a player who chose Light, and saves almost nothing.
3. **The map is rearranged, not true to scale.** Pick: yes. Every city keeps its rough direction from its neighbours, but is moved up to about a tenth of the board's width. The other way is a true map that must be zoomed for every move, also on a computer.
4. **Other players' hands show as four numbers, one for each fever, and events.** Pick: yes, on the seat, always in view. That answers "who is near a cure?". One press shows the names of the cards in all hands. The other way is every card name in view, up to 28 of them, which a phone has no room for.
5. **The document lies in `docs/designs/` until T46.** Pick: yes. `TODOS.md` puts it in `app/Games/FourFevers/docs/`, but that folder comes with T46. The rules did the same, and T46 moves both.
6. **The approved pictures are added to this public repository.** Pick: yes, as flat layouts without finished art. The rules and the plans of the game are public here already. Nothing is put on the website. The other way is to show them to you only, and then later tasks have the text alone.
7. **Optional extra (recommended off): one trial piece for each fever, made in Blender.** You would see the real look now. T62 makes them, and can then use the size that this task decides.
8. **Bigger outcome (recommended off): point at the board so that everyone sees it.** A player presses a city and the others see a mark there for a few seconds, with the player's colour. People who play together online lack exactly that: "treat here, I take that one". It takes a new signal in the match channel, a limit on how often, support for guests and a version for screen readers. It would be a task of its own.

## Implementation plan

The problem: the design language gives rules for every game, but nobody has placed this game's parts, and the plain world map is unusable at every size. The one idea: decide the city positions first, since everything else is what room is left, and then prove the layout with real data in a throwaway page before the numbers are written down. Added: one document, three pictures and a few lines in documents that exist. No code, no dependency and no version bump. Nothing can be deleted.

### What was measured for this plan

Made with a small script, approximate coordinates and the links in section 14 of the rules. The final positions are made in step 1.

| Question                                 | Result                                                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| True map, closest cities                 | Helsinki and Riga: 3 px on a phone (360 px wide), 10 px on a 1000 px wide board. Mercator: 6 and 18   |
| Rearranged on 1200 x 900 units           | At least 110 units between any two cities: 33 px on a phone, 79 px at 1440 x 900. Moved at most 124   |
| A city and a line that does not serve it | At least 43 units                                                                                     |
| Lines that cross                         | Three pairs, and Vancouver – Panama City is in all of them, so it is drawn as a curve along the coast |
| Links over the edge of the map           | Three: Anchorage – Sapporo, Vancouver – Auckland, Guayaquil – Auckland                                |
| Board at 360 x 640 after the other parts | 276 px high (43%, the rule is 45%). The whole map is 360 x 270 px and fits. 448 px at 375 x 812       |

### Files

| File                                       | Change                                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `docs/designs/four-fevers-table-design.md` | New. The document                                                                                     |
| `docs/designs/four-fevers-table/*.webp`    | New. The board at 1440 x 900, 768 x 1024 and 375 x 812                                                |
| `docs/design/design-language.md`           | Section 16: a row for this game's tasks. Section 17: the exceptions below                             |
| `docs/designs/four-fevers.md`              | A link to the document                                                                                |
| `TODOS.md`                                 | T45 ticked with the answers. T46 also moves this document. T47 also takes the positions of the cities |

Not in the README, since the game is in beta.

### What the document says

It points at the design language and never repeats it. If they disagree, the design language wins. Starting points, to be proved in step 2:

1. **The map.** A table with x and y for all 48 cities on 1200 x 900 units, the curved links, and where each of the three links over the edge leaves and comes back, with the name of the other city at the edge. Land and sea links differ by line, solid and dashed, not only by colour.
2. **Wide, 1440 x 900.** Seats along the top. The board in the centre, with the outbreak track and the infection rate printed on its edge. Right column: status line, both decks and both discard piles, the turn's checklist, the slip. Your hand at the bottom, with your role card at its left end. Also 1024 px wide and low windows.
3. **768 x 1024, and a phone on its side (640 x 360).** The same parts in the order of section 7 of the design language.
4. **Phone, 360 x 640 and 375 x 812.** At 360 x 640: status 44, seats 44, tracks and decks 32, board 276, tools 44, checklist 44, hand 100, seven gaps of 8. The tools are a row of their own under the board: whole map, list of cities, sound and chat. They do not fit in the status line, which needs 238 px for its text, and they may not lie on the board, where the slip covers them and where nothing can be pressed when the match is over. At every width, sound and chat lie outside the board, the slip and the result.
5. **What is seen when.**

    | Information                                     | Whole map                               | Close view | After a press          |
    | ----------------------------------------------- | --------------------------------------- | ---------- | ---------------------- |
    | Pieces in a city                                | Shape and number for each fever there   | The pieces | Named, with the number |
    | A city with 3 of one fever                      | Its own warning mark, not only a colour | The same   | Where it would spread  |
    | Pawns, research stations                        | Yes                                     | Yes        | Names                  |
    | Cities you can go to now                        | Yes                                     | Yes        | How, and what it costs |
    | City names                                      | No on a phone, yes on wide screens      | Yes        | Yes                    |
    | Outbreaks, infection rate, cards left           | Always, outside the map                 |            | What it means          |
    | Each fever: cured or not, and pieces left of 24 | Always, outside the map                 |            | What it means          |
    | Whose turn, actions left, each player's role    | Always, outside the map                 |            | The role card          |
    | Cards in each hand                              | Four numbers and events, on the seat    |            | All hands, with names  |
    | Both discard piles                              | The number                              |            | All cards              |

6. **The fevers.** Ember: a burst with uneven spikes. Glass: a long shard with six sides. Moss: a clump with three lobes. Static: a broken ring. None is a disc, triangle, square, diamond or cross, since those are the players' shapes. Four colours that are not brass, enamel or a seat's colour, each at least 3:1 against the board. A region takes the colour and symbol of its fever in each match, on its cities and cards.
7. **Material and light.** The pieces are translucent, with a cloudy core and light that gathers inside. The light never leaves the piece, because the design language forbids glow. What changes when a fever is cured and when it is eradicated.
8. **Pawns, cards, stations and vehicles.** A pawn has its seat's colour and shape, and its role's symbol. City, event, epidemic, infection and role cards: what stands in the corner that shows in a fanned hand. Plane, boat and helicopter: size, path and longest time.
9. **The turn.** The checklist, the slip, and which object the lamp shines on at each moment. How a player ends the actions early and goes on to the draw (R4.2), with words that differ from going on after a pause for an event. A choice with several ways to travel lists each one with its price on the slip.
10. **States.** Loading, more than 7 cards, an event to play and "Wait", an event on the Contingency Planner's role card (R12.7), a fever with one piece left and with none, a question to another player, an epidemic with its three steps, a chain of outbreaks, a bot's turn, connection lost, a refused move, won and lost. These follow R13.1 to R13.6.
11. **Effects.** What moves for each event, for how long, and what is shown instead with reduced motion.
12. **Keyboard and screen reader.** The order of the groups. The list of cities is an equal way to do everything that can be done on the map.
13. **Words.** New texts in English and Swedish. The longest ones are laid out.
14. **What each later task takes from here.** T47, T55 to T57 and T61 to T69.

### Exceptions to the design language

Each gets a row in section 17, and your approval of this plan is the approval of them:

- The disease pieces are rendered pictures. Section 10 says that pieces are flat shapes with one highlight.
- The board on the smallest phones, 360 x 640, gets 43% of the height and not 45%. The whole map still fits.
- The gaps are 16 px on wide screens and 8 px on phones, as on Destination Göteborg's table.
- Marks for pieces, pawns and stations on the map may be smaller than 24 px in the view of the whole map. They are never targets of their own: a press searches within 22 px and opens the close view or a short list.

### Prior art & build-vs-reuse

- **Q1, what exists:** in this repository, the design language, the table parts in `resources/js/components/table/` and Destination Göteborg's `table-design.md`, which moved its stations apart in T43. Outside, WCAG 2.2 on target size and research on schematic maps.
- **Q2, use of each:** design language and table parts: reuse. Destination Göteborg's document: adapt its order and its way of measuring. WCAG: reuse as a check. The research: adapt the idea of pushing places apart while they keep their directions. A layout library: skip, since a script of about 60 lines was enough.
- **Q3, strongest evidence against this direction:** Destination Göteborg's sizes changed when T33 and T43 built the screen, so a document made before the building will also be wrong somewhere.
- **Q4, what the research changed:**

    | Decision                              | Changed (yes/no) | Origin               | Note                                                                                                                                     |
    | ------------------------------------- | ---------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
    | Cities at least 110 units apart       | no               | engineering judgment | Unchanged (justified): 33 px is over the 24 px of WCAG 2.5.8. Its exception for true map positions may not cover a map that we rearrange |
    | The list of cities as an equal way in | no               | brief/baseline       | Unchanged (justified): section 9 of the design language already asks for it                                                              |

    External decision shifts: 0

- **Q5, where it stopped:** 1 pass, 2 searches, no page opened, so the outside facts are search summaries only. Another pass would not change a decision, because the layout rules are already decided in this repository.

### Steps

1. **Positions.** Run the script with exact coordinates from GeoNames, the source the rules use, and adjust by hand. Check: at least 110 units between cities, at least 40 between a line and a city it does not serve, no crossing lines, and that names have room.
2. **Trial page.** A throwaway page in the scratch folder with the real positions, links, colours and lamp values. It shows the hardest table: four players, one hand of 7 long names, a city with all four fevers where two of them have 3 pieces, four pawns in one city, and a picked move. Also:
    - an epidemic, a question and a hand over the limit
    - a turn that ends after two actions
    - one piece left of a fever, and none left. The 24th piece may be placed, and needing one more loses the match
    - a Contingency Planner with no event in hand and Resilient Population on the role card, between Infect and Intensify in a bot's turn
    - a picked move and a finished match, each with the chat open and closed and with an unread message
3. **Look at it** at 1440 x 900, 1024 x 768, 768 x 1024, 390 x 844, 375 x 812, 360 x 640 and 640 x 360, by day and in the evening, then blurred and in grey, and with text at 200%. A number that fails is changed.
4. **Write the document** from what held.
5. **Pictures to the owner.** Three pictures of the board, one evening example. What you want changed is changed in the page first, then in the document.
6. **Finish.** `TODOS.md`, the design language, the links, and a pull request that closes #106.

The work is tracked in the task bucket `t45-table-design`. The designer agent writes the document, a developer agent makes the trial page, and a refuter checks the document against the rules and the page.

### When something fails

- **33 px is too little for four fevers in one city on a phone.** The first try is a small square with a fixed place for each fever and its number. If it cannot be read, you see the ways out side by side and choose. Nothing is hidden without your yes, since a second fever with 3 pieces can cause an outbreak too.
- **The names collide.** First a name moves to another side of its city, then the city moves.
- **A colour fails its contrast.** The colour changes, never the limit.
- **You do not approve a picture.** Nothing is merged and the task stays open.

### How it is proven

- The script's checks in step 1, run on the positions that stand in the document. Every drawn link is compared with section 14 of the rules by its two cities and by land or sea. The two halves of a link over the edge count as one.
- Contrast is calculated for each fever and text on the board, without the lamp, in its light, in its shade, and with the lamp down.
- Each fever and number can be named from a grey picture at phone size.
- Every action in sections 4, 5, 10 and 11 of the rules and every pause in R12.7 and R13 has a place in the document. The refuter makes the list from the rules, not from the document.
- No automatic tests are added, since no behaviour changes. T47 tests the positions when they become data.
- Not proven here: speed, finished art, and real phones.

### Alternatives

- **Write the document without a trial page.** Faster, but the numbers would be guesses. The true map looked possible until it was measured.
- **A clickable draft in the app at `/dev`.** Better to try on a phone, but it is a large part of T55, built before the engine and then thrown away.
- **Let T55 decide the layout while it is built.** No document, but then the art, the effects and the chat are designed for a screen that nobody has approved.
- **A globe that turns.** Striking, but half the world is always hidden, and the design language turned down a free camera.

### Trade-offs

- The world looks a little wrong. Europe is larger and the oceans are smaller.
- A phone player sees other players' cards as numbers, and needs a press for the names.
- Rendered pieces cannot turn or catch new light.
- Flat pictures show the layout, not the mood. You approve the mood in T61 to T63.

### What can't be undone

The pictures and the document become public in the repository's history when they are pushed, and stay there if they are removed later. They contain no private data and no art. Nothing else: no code, data or website changes.

### What's still uncertain

- Whether four fevers in one city can be read in 33 px. Step 3 answers it.
- Whether every name has room on the map at 1440 px. Only the distance between cities was measured, not the names.
- Whether 32 px is enough for the tracks, decks and the four fevers on a phone. A press on them must still get 44 px, so the row may take 12 px from the board, and the whole map is then a little smaller.
- How the pieces will look for real. T62 answers it, unless you choose the optional extra.

## Review record

Read once by gpt-6.3-astra, 2026-12-27.

- F1: fixed: the whole map keeps all four fevers. The trial has two fevers with 3 pieces in one city, and if it fails the owner chooses the way out.
- F2: fixed: pieces left of each fever are always in view beside its cure, and the trial shows one left and none left.
- F3: fixed: sound and chat lie outside the board, the slip and the result at every width. On a phone they get a row of their own, which costs the board 52 px, and that is a new exception.
- F4: fixed: the turn shows how to end the actions early, and the trial has such a turn.
- F5: fixed: the event on the role card is a state of its own and is tried in a bot's turn.
- F6: fixed: links are compared by their cities and kind, not counted.
