# How to play Four Fevers: a guided match

Task T70 in `TODOS.md`, issue [#131](https://github.com/bjorkgard/destination/issues/131). Branch `feat/four-fevers-how-to-play`.

## ELI5

Today nobody tells a new player how Four Fevers works. You land on a full board and have to guess.
After this there is a page called "How to play", with the short rules as text and a button that starts a guided match.
The guided match is the real table with the real pieces, but the cards and the two bots are decided in advance.
A paper strip at the top says what to do, one thing at a time, and a dashed line marks what to press.
You move, treat a disease, get a card from a teammate, draw, see an outbreak, watch a bot use its role, and find a cure.
If you press something else, nothing bad happens: the strip says what to do instead.
It should take three to four minutes. You can leave at any time and start again from the beginning.
No match is saved, and no account is needed once the game is released. Until then only beta testers see it, like the rest of the game.

## Before → after

|                           | Before                            | After                                                        |
| ------------------------- | --------------------------------- | ------------------------------------------------------------ |
| `/how-to-play`            | 404                               | The short rules, and "Play the guided match"                 |
| Learning by playing       | A real match, with no help        | A fixed match in 12 steps that cannot be lost                |
| Front page of Four Fevers | "Play" and "Back"                 | Also "How to play"                                           |
| The menu in a match       | This turn, leave, language, lobby | Also "How to play", with a way back to the same match        |
| A guest after the release | Nothing to read                   | Can read and play the guide without a name or a guest cookie |

## Why it matters

The plan for the game (`four-fevers.md`) has this as a measure of success: a new player who follows "How to play" finishes a first turn without help. The release checklist in `docs/adding-a-game.md` also asks for a guide, so the game cannot be released without it.

## What caused this work

T58 and T63, which blocked it, are closed. It is the first open task in Phase 12 of `TODOS.md`, and the front page (T73) needs something to link to.

## Big decisions

1. **The guided match starts a few turns into a match.** Pick: yes. In a real match the first outbreak cannot come from a city that was infected at the start until an epidemic has put its card back. Starting after one epidemic lets the outbreak come in your first turn. The strip says so in its first step. The other way is to play through an epidemic too, which is one more hard thing to learn before the first outbreak.
2. **It ends with your first cure, not with a win.** Pick: yes. A whole win needs four cures and would take far longer. The last step says what is left to do and starts a real match. The other way is to begin with three cures already found, so that yours wins. It feels better, but treating a cured disease works differently, so the guide would teach the exception first.
3. **Other moves are stopped with a hint.** Pick: yes, as in the guide of Destination Göteborg. You can still look around: zoom, open cities, cards and roles. The other way is to let people play freely and adapt the text, which cannot be fixed in advance.
4. **The rules and the match have an address each:** `/games/four-fevers/how-to-play` and `/games/four-fevers/how-to-play/match`. Pick: yes. The text then loads without the map, and the browser's back button leaves the match. The other way is one page that swaps its content.
5. **The three test players come after the merge.** Pick: yes. Only you can find three people who do not know the game. T70 stays unticked and the issue stays open until they have finished the guide without help. The other way is to hold the pull request until then.
6. **A banner "New to the game?" on the pages where a match starts (recommended off).** Destination Göteborg has one. The task asks only for the front page and the match, and T73 is about to design the way in.
7. **Bigger outcome (recommended off): help in your first real match.** The strip stays for your first real turns and explains one good move for your role, using the reasons that the normal bot already gives. That would take a whole family from zero to playing without the one who knows the rules. It needs texts for seven roles and a memory of who has seen it. A task of its own.

## Implementation plan

A new player has no help today. The one idea: **the guide is the real match page, fed from a fixed script instead of the server's answers.** The server plays the script through the real rules engine on each visit and sends all positions at once, so the page sends nothing and nothing is stored. Destination Göteborg's guide works the same way and has done so since its release. Added are one script class, one controller, a rules page, a strip with the texts, and one place in `useMatch` where a move is answered by the script. Nothing can be deleted.

### Owner's words

- Nathanael, 2027-01-01: "Create a branch for issue #131 and start a review" → does it

### Day one

The first build is this branch, run locally. After a merge and a deploy it is on the site, for people with beta access.

| Action                    | Frequency                | Source | Feature          | Route                                  | First build | Check                                      |
| ------------------------- | ------------------------ | ------ | ---------------- | -------------------------------------- | ----------- | ------------------------------------------ |
| Read the short rules      | Once, then to look up    | T70    | Rules page       | `/games/four-fevers/how-to-play`       | This branch | The feature test and a look in the browser |
| Play the guided match     | Once for each new player | T70    | Guided match     | `/games/four-fevers/how-to-play/match` | This branch | The page test plays it to its end          |
| Look up a rule in a match | Now and then             | T70    | Link in the menu | The menu of the table                  | This branch | The page test comes back to the match      |

### What exists, checked in the code

- `app/Games/DestinationGoteborg/GuidedGame.php` and `GuideController.php`: a fixed deal, scripted moves, `engine->apply()`, no database. `resources/js/lib/guide.ts` has `returnPath()`, which only accepts addresses on the same site. The CSS for `[data-guide-pointer]` is in `app.css` and belongs to no game.
- The rest of that guide (steps, pointer, card) is tied to routes and trips, so it cannot be shared as it is.
- `useMatch` in `use-match.ts` sends every move through `make()`. `show()` takes the answer and gives the news, the words for a screen reader, the focus and the movement on the map. An answer from a script can go the same way.
- `MatchResource::toArray()` builds the position from a stored `Game`, with events read from the database. The guide has neither, so the part that only needs the position must be split out.
- In a solo match all that the bots do comes in one answer. The guide does the same.
- `GameRegistry` puts the beta gate on every route of the game, so new routes get it without code.
- `useUpdates` opens no socket and asks for nothing when `channel` is missing.
- A step with only "Go on" continues by itself after one second (`pauseLength()`). In the guide it must wait, or the text is gone before it is read.

I played the script below through the real engine on 2027-01-01, with `PositionCheck` counting the cards and pieces after every move. Every move was legal and every count right. Havana broke out into Halifax, Houston and Panama City, there was one card to share and one way to cure, and Glass was cured but not eradicated, since a piece is left in Prague.

### The script

You are the Scientist, who needs four cards for a cure instead of five. Anna is the Operations Expert, Erik the Medic. All three are in Göteborg, where the only research station is. Europe has Glass. You hold Prague, Porto and Riga, and Anna holds Göteborg. Rotterdam has three pieces of Glass, Havana three of Ember. Each player has had one turn, and one of the four epidemics has come. Of the 57 player cards, 42 are in the deck, 9 in hands, 5 used, and the epidemic has left the match.

| Step | The strip says (English; Swedish is written with it)                                                                                                                                                    | What goes on                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1    | Welcome! You, Anna and Erik are a team against four diseases. You win together by finding four cures. This match has been going for a few turns. Nothing is saved.                                      | "Start"                                         |
| 2    | Each turn you have four actions. **Move:** Rotterdam has three pieces of Glass, and one more would be an outbreak. Press Rotterdam on the map, or find it under Cities, and go there.                   | Drive to Rotterdam                              |
| 3    | **Treat:** take away one piece of Glass. Now Rotterdam can take one more.                                                                                                                               | Treat Glass                                     |
| 4    | A cure takes cards of one colour and a research station. You have three cards of Glass, and Anna has a fourth. Go back to her in Göteborg.                                                              | Drive to Göteborg                               |
| 5    | **Share:** in the same city you can hand over the card of that city. Ask Anna for Göteborg.                                                                                                             | Take the card, Anna agrees                      |
| 6    | Your four actions are used. Draw two cards. Among them there can be an epidemic, which makes the diseases spread faster.                                                                                | "Draw 2 cards"                                  |
| 7    | Now the diseases spread. Each card gives its city one more piece.                                                                                                                                       | "Go on", "Turn card 1"                          |
| 8    | Tunis got one piece. Turn the next card.                                                                                                                                                                | "Turn card 2"                                   |
| 9    | **Outbreak!** Havana was full, so the disease went to every city next to it. At the eighth outbreak the team loses.                                                                                     | "Next"                                          |
| 10   | **Roles:** Erik is the Medic. He took both pieces in Rotterdam with one action, where you need two. You are the Scientist: four cards are enough for a cure.                                            | "Next"                                          |
| 11   | **Cure:** you have four cards of Glass and stand by a research station. Find the cure.                                                                                                                  | Find the cure for Glass                         |
| 12   | You found a cure! Three more and the team wins. You lose at the eighth outbreak, when a piece is needed and none of that disease is left, or when a player must draw and fewer than two cards are left. | "Start a real match", "Play again", "The rules" |

Each step that waits for a move also has a hint, such as "Go to Rotterdam this time." The bots play between 9 and 10: Anna goes to Helsinki, and Erik goes to Rotterdam and treats. Their draws and infections are harmless and fixed.

### Steps

1. **The script.** `app/Games/FourFevers/GuidedMatch.php`: `start()` gives the position, and `play()` runs the moves through the engine and throws when one is not legal. It gives an ordered list: the person's action or null for "Next", and the position after it with everything that the bots did.
2. **The position without a stored match.** `MatchResource` gets a static method with the fields that come from the position, the seats' names and the events. `toArray()` uses it too, so the guide can never lack a field that the page needs. The order and the content of what a real match sends do not change, and `MatchAccessTest` already checks the exact list.
3. **The pages.** `GuideController` with `show` (the rules) and `match`. Both are outside `IdentifyGuest`, with `throttle:public-pages`, so they set no cookie. The map and the rules in numbers move from `MatchController::show()` to one class that both controllers use. The rules page gets its numbers from `Rules`, so the text cannot disagree with the game.
4. **Moves answered by the script.** `useMatch` gets an optional script. With one, `make()` compares the pressed place with the expected one. The right one shows the next position the usual way. Any other shows the hint and sends nothing. `advance()` shows the next position for "Next". `goesOn` is null, so nothing continues by itself. The page makes a new id in the browser each time the guide is opened or started again, since `useMatch` remembers the position by id and the back button brings back an old page. A new id resets the step, the board and all that was open, together.
5. **The strip.** `components/coach.tsx`: "Step 3 of 12", the text, the hint, "Next" and "Leave guide". "Start again" is in the table's menu during the whole guide, and on the strip at the end. It lies above the table in every layout, and the table takes the height that is left through one CSS variable in place of `100dvh`. In low windows the page scrolls and the strip stays at the top. The text gets the focus at each new step, and is then read out. The movement of the outbreak is not stopped by it.
6. **The mark.** The dashed line goes on what to press next. Each kind of step has its own way, because the controls differ:
    - Anywhere: a slip or a sheet that is not on the way gets its cross marked first, since a slip hides the list of actions.
    - Move: the ring of the city on the map and the "Cities" button, then the city in that sheet, then the button on the slip. Never the row "Move" or "Actions": that row only closes what is picked. The map takes presses by where they land, so the keyboard needs "Cities".
    - Treat, share and cure: "Actions" where the list is a button, then the row, then the button on the slip. Anna has one card that can be shared, so "Ask Anna" can be pressed at once.
    - Draw: "Draw 2 cards" in the turn, which has no slip.
    - Spread: the button on the slip that comes by itself.
    - For a move only the expected city has a ring.
7. **The rules page.** `pages/how-to-play.tsx` on `CardPage`: the goal, a turn, the actions, outbreaks and epidemics, the roles in one line each (from `lib/roles.ts`), and how it ends. "Play the guided match" stands first and last. About one screen and a half on a phone.
8. **The ways in.** A link on the front page, and one in the table's menu with `from`, as in Destination Göteborg. Both pages of the guide keep `from`, and both have a way straight back. Without it, "Leave guide" goes to the rules page.
    - From a room that is being played, the link also says that it is a room, since the addresses of solo and room matches look the same. The rules page then warns at the top: "Your match goes on without you. A turn has three minutes. After two missed turns in a row a bot takes your seat, and if it still has it at the end, it counts as leaving early." "Back to the match" stands beside it.
    - T73 is being planned at the same time and rewrites the same front page. Whichever is merged last keeps this link to the rules page, and the front page test checks its address.
9. **Look at it** at 375, 768, 1024 and 1440 px, on a phone on its side, in light and dark, with less motion, with text at 200%, and by keyboard only.
10. **Documents.** `table-design.md` gets the strip and the texts. The game goes to 1.21.0 with its changelog. Not the README, which must not name a game in beta. `public/robots.txt` waits for the release.

### What can fail

| What                                              | What happens                                                                        |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| A later rule change makes a scripted move illegal | The engine throws, and the unit test fails before it can be merged                  |
| A wrong press                                     | The hint shows. Nothing is sent                                                     |
| A double press                                    | The same guard as in a match ignores the second                                     |
| The connection is lost after the page has loaded  | Nothing. All positions are there. Only a picture that has not loaded is missing     |
| The page is reloaded                              | The guide starts again from step 1                                                  |
| A player in a room reads for too long             | They were warned. A bot finishes the turn, and they can take the seat back as today |
| `from` points to another site                     | `returnPath()` refuses it, and "Leave guide" goes to the rules                      |
| A guest while the game is in beta                 | 404 for both addresses, as for the rest of the game                                 |

### Tests

- Unit, `GuidedMatchTest`: the script plays to its end, with `PositionCheck` after each move; 56 player cards, 3 of them epidemics, and 48 infection cards at the start, none twice; the outbreak is in Havana and hits three cities; exactly one card to share and one way to find the cure; Glass is cured and not eradicated.
- Feature, `GuideTest`: both pages for a tester; 404 for a guest and for a user without beta access; with `PublicFourFevers`, a guest without a cookie gets both pages, no guest cookie, and no rows for games, seats or events; each expected place points at the intended move; the seed and the decks are not sent; a position of the guide has the same fields as one of a real match. `FrontPageTest`: the front page links to the rules page.
- Page, `guide.test.ts`: **plays the guide to its end** by pressing only what is marked, which is the "done when" of the task. Once through the map and once through "Cities", with the list of actions both open and behind its button. A wrong press shows the hint and sends no request; nothing goes on by itself; starting again in the middle, and coming back with the back button, both give step 1 and the first board; leaving goes back to `from`; the warning shows only from a room.
- The existing tests of `useMatch` and the match page must pass unchanged.

### Prior art & build-vs-reuse

- **Q1, what exists:** the guide of Destination Göteborg, in this repo and in production. Outside, libraries for page tours point at elements of a page.
- **Q2:** the pattern of Destination Göteborg, `returnPath()` and the CSS of the pointer: reuse. Its steps and card: build new, since they are about routes and trips. A tour library: skip. It would be a new dependency that knows nothing about legal moves, and the project does not add dependencies without your yes.
- **Q3, the strongest evidence against:** a fixed script teaches one path, and people may press "Next" without learning. The test with three people is what shows it.
- **Q4:** nothing was changed by research outside the repo. External decision shifts: 0.
- **Q5:** stopped after one pass through this repo. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the pattern is already in production here.

### Alternatives

- **A real stored match with a fixed seed.** It reuses the whole server, but makes a row in the database for each visitor, needs a name and a cookie, and has to be cleaned up and kept out of the statistics.
- **The rules engine in the browser.** Free play without the server, but the rules would exist twice.
- **A page of pictures with text.** Much less work, but the task asks for a match, and you learn where to press only by pressing.
- **One shared guide for all games.** Two games have little in common here beyond the card. A third game can show what is worth sharing.

### Trade-offs

- `useMatch` is already long, and gets one more case. The gain is that the guide looks and moves exactly as a match does, also after later changes.
- The script is played on every visit. It is about 25 moves in memory.
- The guide teaches neither epidemics, flights, stations nor events by doing. The rules page has them.
- Less height for the board while the strip shows.

### What can't be undone

Nothing: no data is stored or changed, no table is added, and only beta testers can see it. A revert takes it all away.

### What's still uncertain

- Whether people who do not know the game finish it without help. Only the three test players can tell.
- Whether the strip leaves enough board on a phone on its side and at 200% text. Step 9 settles it. If it does not, the strip gets shorter texts there.
- The size of all positions together. My estimate is under 100 kB before compression, from 11 positions with at most 57 legal moves each. It is measured when it is built.
- The time of three to four minutes is a guess from the length of the texts.

## Review record

Read once by gpt-6.3-astra. I checked all eight points against the code, and all were right.

- F1: fixed: a move marks the city and "Cities", then the city in the sheet, never the row "Move". The page test will go both ways.
- F2: fixed: each kind of step has its own marks, with "Draw 2 cards" among them. Anna is now the Operations Expert, so there is one card to share. Played again through the engine.
- F3: fixed: a warning and "Back to the match" when you come from a room. Both pages keep the way back.
- F4: fixed: "Start again" is in the menu during the whole guide, with a new id made in the browser each time.
- F5: fixed: the last step follows R1.4 and R1.5.
- F6: fixed: 42 cards in the deck after three turns. `PositionCheck` agrees.
- F7: fixed: the tests will visit as a guest with `PublicFourFevers`. The promise is now no match saved and no guest cookie.
- F8: fixed: whichever of T70 and T73 is merged last keeps the link, and a test will check it.
