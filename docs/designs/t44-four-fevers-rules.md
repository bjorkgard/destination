# Four Fevers: rules that follow the rulebook

Task T44, issue [#105](https://github.com/bjorkgard/destination/issues/105). Branch `docs/four-fevers-rules`. Approved by the owner 2026-12-27 with every pick below, and the optional extras left out.

"The rulebook" below is the printed rulebook the owner supplied on 2026-12-27, with photos of the five event cards and the Epidemic card. The files stay on the owner's computer and are never added to this public repository.

## ELI5

Four Fevers has a rules document that was written to be a different game from the one you know. You played it on paper, and it did not feel right: the roles are wrong, the events are wrong and the Epidemic cards are missing.

We rewrite the rules so they work exactly as in the rulebook. The four ways to move, the cures, the seven roles, the five events and the Epidemic with its three steps all come back. The extra ideas, such as samples, airfields and guards, go away.

We write every text ourselves and draw our own map and pictures. Only the way the game works is the same.

Every rule gets a number. Later, when the game is built, each number must have a test. That is how we know that the game follows the rules.

This step changes documents only. No game code exists yet, so nothing has to be rebuilt.

## Before → after

| Rule                 | Draft of 2026-12-26                                        | After, as in the rulebook                                                                      | Page |
| -------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---- |
| Cities               | 40, ten in each region                                     | 48, twelve in each region                                                                      | 1    |
| Links                | Land and sea links with different rules, and airfields     | One kind of link. Land or sea is only how it looks                                             | 4    |
| Movement             | Land, sail one or two links, fly to a region               | Drive or ferry, direct flight, charter flight, shuttle flight                                  | 4    |
| Cure                 | 3 cards of the region and 3 samples, in a city with a lab  | 5 city cards of one colour, at any research station                                            | 4    |
| Samples              | A store for the team                                       | Gone                                                                                           |      |
| Research stations    | One in each region                                         | 6 in all, in any city. When all are built, one is moved                                        | 4    |
| Share knowledge      | Any card of the region, or an event                        | Only the card of the city you are both in, given or taken                                      | 4    |
| Disease cubes        | 22 of each                                                 | 24 of each                                                                                     | 1    |
| Lost by outbreaks    | At the 7th                                                 | At the 8th                                                                                     | 1    |
| Lost by cards        | When one card cannot be drawn                              | When fewer than 2 cards are left as you are about to draw                                      | 6    |
| Setup                | 10 cities infected with 3, 3, 2, 2, 2, 1, 1, 1, 1, 1       | 9 cities infected with 3, 3, 3, 2, 2, 2, 1, 1, 1                                               | 3    |
| Starting hands       | 4 cards for two players, 3 for three or four               | 4, 3 and 2 cards for two, three and four players                                               | 2    |
| Starting city        | A random airfield                                          | One fixed city with a research station                                                         | 2    |
| First player         | Random                                                     | The one who holds the city card with the largest population                                    | 3    |
| Epidemics            | "Surges", 3, 4 or 5. A cured disease was filled to 2 only  | Epidemic cards, 4, 5 or 6: Increase, Infect, Intensify. A cured disease counts as any other    | 3, 6 |
| Piles with epidemics | Larger piles on top                                        | The same                                                                                       | 3    |
| Infection rate       | 2, 2, 3, 3, 4, 4                                           | 2, 2, 2, 3, 3, 4, 4                                                                            | 6    |
| Hand limit           | 8                                                          | 7                                                                                              | 6    |
| Used events          | Out of the match                                           | In the player discard pile, where the Contingency Planner can fetch them                       | 7    |
| Moving someone else  | No consent needed                                          | The owner of the pawn must agree                                                               | 8    |

### The seven roles

All seven in the draft are replaced. In our words:

| Role                  | What it can do                                                                                                                                                                                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contingency Planner   | Action: pick an event out of the player discard pile and keep it on the role card, one at a time. It is outside the hand limit. When played from there it leaves the match                                                                                                         |
| Dispatcher            | Action: move any pawn to a city where another pawn stands. Or move another player's pawn as if it were their own, and pay for flights from their own hand. The pawn's owner must agree. Other actions than moves are not possible, and neither is the Operations Expert's own flight |
| Medic                 | Treating takes away every cube of one colour. Cubes of a cured disease vanish without an action where the Medic is or arrives, on anyone's turn. No cube of a cured disease can be placed where the Medic stands                                                                     |
| Operations Expert     | Action: build a research station where they stand without a card. Once a turn, as an action: from a research station to any city for any one city card                                                                                                                             |
| Quarantine Specialist | No cube is placed and no outbreak happens in their city or in a city linked to it. Does not count during setup                                                                                                                                                                     |
| Researcher            | When knowledge is shared, any city card may go from the Researcher's hand to a player in the same city. It works on either player's turn, and only in that direction                                                                                                               |
| Scientist             | Needs 4 cards of one colour for a cure, not 5                                                                                                                                                                                                                                       |

### The five events

All five in the draft are replaced. None of them takes an action, and any player who holds one can play it on anyone's turn.

| Event                | What it does                                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Airlift              | One pawn goes to any city. Another player's pawn needs that player's yes                                                                           |
| Forecast             | Look at the 6 top infection cards, choose their order and put them back on top                                                                     |
| Government Grant     | A research station in any city, without a card                                                                                                     |
| One Quiet Night      | The next infection step is skipped                                                                                                                 |
| Resilient Population | Take one card out of the infection discard pile for the rest of the match. May be played between Infect and Intensify in an epidemic               |

### The Epidemic card

1. **Increase.** The infection rate moves one step.
2. **Infect.** The bottom infection card is drawn, and its city gets 3 cubes. If it had some of that colour, it is filled to 3 and then has an outbreak. An eradicated disease places nothing.
3. **Intensify.** The infection discard pile is shuffled and put on top of the infection deck.

The card then leaves the match, and no card is drawn in its place. Two in one draw are carried out one after the other, and events may be played between them.

## Why it matters

Every later task builds on this document: the network, the engine, the roles, the bots and the guide. A wrong rule costs an hour to fix today and weeks after T51. The rulebook's numbers have also been played for years, while ours were guesses that a simulator would have to repair.

## What caused this work

The owner played the draft on paper. On 2026-12-27 they decided that the game keeps the name Four Fevers, and that its roles, events and Epidemic cards, and its rules as a whole, follow the rulebook.

This replaces three decisions from 2026-12-26: "everything is original" now covers wording, map and art but not the way the game works, the seven roles of our own are dropped, and so are the win rates of 60%, 40% and 20%.

## Big decisions

1. **How close the names are.** Pick: use the rulebook's names for the roles and events, as asked. They are short, mostly plain job titles, and the Swedish version has Swedish names anyway. The other way is names of our own with exactly the same abilities, which puts more distance between a public site and a commercial game. The rules work the same with either.
2. **The map stays our own.** Pick: 48 real cities of our choice with our own links, built to be as dense as the rulebook's board: about 90 links in all, 2 to 6 for almost every city, and no part that a single link can cut off. The other way is to copy the printed board's cities and links. The concrete harm is that the board is the part of the game that is most clearly somebody's artwork, and the repository and the site are public, so a claim could take the game down.
3. **Win rates.** With the numbers fixed by the rulebook, there is nothing to tune towards 60%, 40% and 20%. Pick: drop the targets. The simulator (T52) measures and reports the win rate on our map for 4, 5 and 6 Epidemic cards. It cannot say if our map is harder than the printed one. Bots are compared as whole teams, one team of each level, on the same shuffles, roles and difficulty, since everyone in a match shares the result.
4. **Asking for consent.** The rulebook wants a yes before a pawn that is not yours is moved, or a card changes hands. Pick: the game sends a question to that player, who says yes or no. No answer before the time runs out is a no, and nothing is spent. Bots always say yes. It costs waiting, but it is the rule. The other way is to let it happen without asking and trust the talk around the table.
5. **When events can be played.** The rulebook allows them at any time except between drawing a card and carrying it out. Pick: the player whose turn it is moves the game on step by step, and in each pause anyone who holds an event can press "Wait" and play it. The pauses are at the start of a turn, after each action, when the draw has been carried out, between two epidemics in one draw, and before each infection card. The two player cards are drawn together, as the rulebook says, so there is no pause between them. An event that was just drawn can be played from the next pause. Between Infect and Intensify there is a pause for Resilient Population only. A bot's turn stops at the same pauses when a person holds an event that fits.
6. **Open hands in every match.** Kept from before. The rulebook has open hands in the easiest game, and lets a group choose them in the others.
7. **Which disease starts where.** Kept from before: chance gives each region one of the four fevers. This only swaps the colours, so every rule works the same, and no real place always has the same disease. The other way is fixed colours, as on the printed board.
8. **The starting city is Göteborg.** The rulebook has a fixed city with a research station. Göteborg gets three links, as many as the printed board's starting city has.
9. **No second round on paper (optional, recommended off).** The new rules have been played by many people already. A new paper kit would test only our map, and the simulator does that better.
10. **Bigger outcome (recommended off): a table where friends can choose other maps.** The rules do not care which cities are on the board, so a Nordic map or a map of Göteborg could follow. It takes one more data file for each map, a choice in the room and its own artwork. Worth more once the first map is played.

11. **What is left of T44.** Pick: your round on paper counts as the paper test, and T44 is done when this is merged. The name is decided. The search of the trademark registers, which was to be done before the address `four-fevers` becomes permanent, moves to T46 as its first step. If you have already searched EUIPO, PRV and USPTO, say so and it is ticked off.

## Implementation plan

The draft describes another game than the one the owner wants. The one idea: write the rules again as a numbered list that follows the rulebook page by page, so that each number can be checked in the document now and by a test later. The rules document is rewritten in place, and the tasks that quote the old rules are corrected in the same pull request. Samples, airfields, ports as a rule, guards, sealed cities, cards left in cities, cards set aside and the table of starting values are deleted. No code is changed, since none exists.

### Files

| File                                 | Change                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/designs/four-fevers-rules.md`  | Rewritten: numbered rules, setup, turn, actions, epidemics, infections, outbreaks, events, roles, the end, "When rules meet" and the network                                                                   |
| `docs/designs/four-fevers.md`        | "What it is" and "What makes it its own game" say what is ours: name, map, wording, art and the digital table. The part about win rates under "Success" goes                                                  |
| `TODOS.md`                           | T44 with the new decisions, and the tasks below                                                                                                                                                              |
| `docs/designs/t44-four-fevers-rules.md` | This plan                                                                                                                                                                                                  |

### Tasks that change in `TODOS.md`

- **T47:** 48 cities, one kind of link with a look (land or sea), a population for each city with its source, no ports or airfields. Tests: every city can be reached, links go both ways, twelve cities in each region, the density in decision 2.
- **T48:** the four kinds of movement, the fixed start, starting hands, and the first player by population.
- **T49:** the Epidemic card and its three steps, the pauses for events, loss at 8 outbreaks, at a missing cube and with fewer than 2 cards to draw.
- **T50:** cures with 5 cards, six research stations, sharing knowledge. No samples.
- **T51:** the seven roles and five events above, and consent as a question that waits for an answer.
- **T52, T58 and T60:** measure and compare, without the target band. T52 no longer changes any numbers.
- **T46:** starts with the search of the trademark registers (decision 11).
- **T54:** the server saves the match and hands it back at each pause where a person can play an event, also in a bot's turn. Today's runner for solo matches plays all bot moves in one go, so that pattern cannot be copied as it is. Test: a person removes the card that was just discarded before the bot goes on and shuffles.
- **T55:** plain buttons to play an event, to go on, to discard down to 7 and to answer a question, since a whole solo match must be playable there.
- **T56:** the role cards, and the finished look of those choices.
- **T57:** who the match waits for, and what happens when that player is gone, as described under "When the match waits for someone".
- **T61 and T63:** no airfields, and research stations instead of labs.
- **T64:** a plane for the three flights and the Operations Expert's flight, a boat on a sea link, a helicopter for Airlift and when the Dispatcher moves a pawn to another pawn.

### Steps

1. Write the rules, each with a number such as `R4.3`. The order follows the rulebook, so that the owner can hold the two side by side.
2. Choose 8 more cities, two for each region, draw up the links and look up all 48 populations in one source.
3. Check the network with a throwaway script: 48 cities, 12 in each region, every link both ways, all in one piece, no single link that cuts off a part, and the number of links for each city.
4. Go through the rulebook page by page and mark every rule as covered by a number. Anything not covered is listed in the pull request.
5. Update `four-fevers.md` and `TODOS.md`, and write new short texts for the public issues that are no longer true (105, 107, 108, 109, 111 and 113).
6. Commit. When the owner asks for it, push, open the pull request and change those issues at the same time. Nothing public changes before that.

### How the game is kept to the rules

T48 to T51 each get this line under "Done when": every rule number that belongs to the task is named by at least one test. One small test in T51 reads the numbers from the rules document and fails if one has no test. It is a few lines, and replaces checking by hand.

### Rules that need an answer in a digital game

The rulebook leaves these to the people at the table. The document answers each of them:

- **The order of outbreaks in a chain:** in the order they began, and the neighbours alphabetically. A city has one outbreak at most for each infection card, also when it is hit from two sides.
- **A hand over the limit:** after the epidemics in the draw are carried out, or at once when a card was given by another player. The match waits for that player to discard or play an event.
- **Government Grant with all six stations built:** one is moved, as with the Build action. The rulebook says it for Build only, so this is our reading.
- **The Medic and a new cure:** cubes of that colour where the Medic stands vanish at once, which can eradicate the disease.
- **An epidemic in a protected city:** no cubes and no outbreak. The card is discarded and the deck intensified as usual.
- **The last cube** may be placed. The match is lost when the next one is needed.
- **Forecast:** everyone sees the six cards, since all hands are open. The one who played it chooses the order.
- **The fourth cure** wins at once, before anything else happens.

### When the match waits for someone

A card that is given away, a question for consent or an event can make the match wait for another player than the one whose turn it is.

- The clock of the turn stops, and the player who must answer gets a clock of their own.
- No answer to a question for consent is a no. No answer to "Wait" means the match goes on.
- Too many cards and no answer: the game discards for that player, with the same choice a bot would make.
- The turn then goes on where it stopped, once. An answer that comes late is refused.
- Tests in T57: the receiver of an eighth card loses the connection, a late answer, and a turn that goes on exactly once.

### What can fail

- **A rule is misread.** Step 4 checks the document against the pages, and the owner checks the tables above. A mistake found later is changed in one numbered place with one test.
- **The new map plays harder or easier than the printed one.** T52 shows how often teams win on it, but not how the printed map would have done. If the result feels wrong when people play, the links are changed, never the rules.
- **Waiting for a yes or for "Wait" makes a match slow.** T57 tries it with people. The time limit can be made shorter without touching the rules.

### Tests

This pull request has documents only, so it has no tests of its own. The network check in step 3 is run and its numbers are given in the pull request. T47 turns it into real tests.

### Alternatives

- **Mend the draft, and change only the roles, events and epidemics.** Less work, but the roles depend on the rest: the Scientist needs cures by cards, the Operations Expert needs stations in any city, and the Quarantine Specialist needs one kind of link. It would be neither game.
- **Keep the draft as a second way to play.** Two sets of rules, bots and guides for a game that nobody has asked for. The old text stays in the git history.
- **Copy the rulebook's texts and board.** Quickest and closest, but the wording, pictures and board belong to someone else, and this repository is public.

### Trade-offs

- The game is no longer original in how it plays. It stands on its map, look, bots and online table.
- The number of players who already know the rules goes up, and so does the likeness to a game that is sold. Our own texts, map and art lower that risk. They do not remove it, and this is not legal advice.
- Boats and planes no longer play differently. They are only seen.
- Consent and pauses for events add waiting to online matches.

### What can't be undone

Nothing is lost for good: documents only, and the old rules stay in the git history. But the repository is public, so what is pushed can be copied by others even if it is removed later. Changes to public issues also send notices that cannot be called back. That is why nothing is pushed or changed there before the owner asks for it, and why the rulebook, the card photos and texts from them are never committed.

### What's still uncertain

- **Rights.** The US Copyright Office says that a game's idea, name and way of playing are not protected, but its text and pictures can be ([its page on games](https://www.copyright.gov/register/tx-games.html)). No source for Swedish or EU law on board game rules was found, and no case of a similar fan-made game being taken down or left alone. Someone who knows the law should look at it before the release (T77).
- **The name.** The owner found no other game called Four Fevers and has decided on it. The trademark registers have not been searched as far as this plan knows (decision 11).
- **How hard our map is.** Not known until the simulator runs in T52.
- **How long people wait for consent and events.** Not known until T57.

## Review record

- F1: fixed: a bot's turn stops at the pauses (decision 5), T54 saves and hands back the match there with a test, and T55 has the plain buttons
- F2: fixed: new part "When the match waits for someone" with clocks, a discard by the game and tests in T57
- F3: fixed: decision 5 now starts with the start of a turn, draws both cards together as page 6 says, says when a new event can be played, and allows only Resilient Population inside an epidemic
- F4: fixed: T52 measures our map only, and bot levels are compared as whole teams on the same shuffles
- F5: fixed: decision 11 says what the paper round counts for and moves the register search to the start of T46
- F6: fixed: the issue texts are only prepared, and changed when the owner asks for the pull request
