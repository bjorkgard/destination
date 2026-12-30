# Four Fevers: the rules

Task T44. Approved by the owner 2026-12-27, plan in [`t44-four-fevers-rules.md`](../../../../docs/designs/t44-four-fevers-rules.md). It replaces the draft of 2026-12-26.

The game works as in the printed rulebook that the owner supplied. The page after each heading is the page there. The wording, the map and the art are our own.

Every rule has a number. From T48 on, each number is named by at least one test. A number is never used again for another rule.

Words: a **fever** is one of the four diseases. A **piece** shows that a fever is in a city. The **region's fever** is the fever that started there, and a city card or infection card has the colour of its region's fever.

## 1. The goal (pages 1 and 7)

- **R1.1** Four fevers spread over the world. The players are one team, and all win or lose together.
- **R1.2** The team wins at the moment the fourth cure is found, before anything else happens. No fever has to be eradicated.
- **R1.3** The team loses when the 8th outbreak happens.
- **R1.4** The team loses when a piece must be placed and none of that fever is left. The last piece may be placed. Only pieces that are truly needed on the board count.
- **R1.5** The team loses when a player is about to draw player cards and fewer than 2 are left.

## 2. What is in the game (page 1)

- **R2.1** 48 cities in four regions of twelve. The links are in section 14.
- **R2.2** 59 player cards: one for each city, 5 events and 6 Epidemic cards.
- **R2.3** 48 infection cards, one for each city.
- **R2.4** 24 pieces of each fever and 6 research stations.
- **R2.5** Seven roles, each with a pawn. Two to four players, and any of them may be a bot.

The fevers are invented: **Ember**, **Glass**, **Moss** and **Static**. Each has its own colour, shape and symbol.

## 3. Setup (pages 2 and 3)

- **R3.1** Chance gives each region one of the four fevers for the whole match. A fever can still spread into other regions.
- **R3.2** Göteborg gets a research station, and all pawns start there.
- **R3.3** The outbreak track starts at 0, and the infection rate on the first step of its track.
- **R3.4** All 48 infection cards are shuffled, and nine are turned over from the top. The first three cities get 3 pieces of their region's fever, the next three get 2 and the last three get 1. The nine cards form the infection discard pile.
- **R3.5** Each player gets a different role by chance. The other roles are left out.
- **R3.6** The city and event cards are shuffled together and dealt: 4 each to two players, 3 each to three, 2 each to four.
- **R3.7** The match has 4, 5 or 6 Epidemic cards, as the table below says. The rest of the player cards are split into as many piles, as equal as they can be. One Epidemic card is shuffled into each pile, and the piles are stacked with the smaller ones at the bottom.
- **R3.8** The player who holds the city card with the largest population starts. Turns then go around the table.

| Difficulty   | Epidemic cards |
| ------------ | -------------- |
| Introductory | 4              |
| Standard     | 5              |
| Heroic       | 6              |

## 4. A turn (pages 3 and 7)

- **R4.1** A turn has three parts: up to 4 actions, then draw 2 player cards, then infect cities.
- **R4.2** The same action may be taken more than once, and a player may stop before all 4 are used.
- **R4.3** All hands and both discard piles are open to everyone in the match.

## 5. Actions (page 4)

A city card that is used goes to the player discard pile. Each of these takes one action.

### Moving

- **R5.1 Drive or ferry.** Move to a city linked to yours.
- **R5.2 Direct flight.** Discard a city card and move to that city.
- **R5.3 Charter flight.** Discard the card of the city you are in and move to any city.
- **R5.4 Shuttle flight.** Move from a city with a research station to any other city that has one.

### Other actions

- **R5.5 Build a research station.** Discard the card of the city you are in and place a station there. A city has one at most. If all 6 are on the board, take one from any other city.
- **R5.6 Treat.** Take away 1 piece of one fever from your city. If that fever is cured, take away all its pieces there. Each fever in the city needs a Treat of its own.
- **R5.7 Share knowledge.** Give the card of the city you are in to another player there, or take it from them. The other player must agree.
- **R5.8 Find a cure.** In any city with a research station, discard 5 city cards of one colour. That fever is now cured. The colour does not have to be that of the city.

### Cured and eradicated

- **R5.9** The pieces of a cured fever stay on the board, and new ones can still be placed.
- **R5.10** A cured fever with no piece on the board is eradicated, also when that is so at the moment of the cure. No piece of it is placed again in the match. Taking the last piece of a fever that is not cured changes nothing.

## 6. Drawing cards (page 6)

- **R6.1** After the actions, the player draws the top 2 player cards together. The discard pile is never shuffled into a new deck.
- **R6.2** Epidemic cards are carried out at once, before the hand limit is checked. City and event cards go to the hand.
- **R6.3** A player who holds more than 7 cards discards or plays events until 7 are left. This holds at any time, also after a card from another player. City and event cards count. The role card does not.

## 7. Epidemics (page 6)

- **R7.1 Increase.** The infection rate moves one step forward.
- **R7.2 Infect.** The bottom card of the infection deck is drawn. If its city has none of the region's fever, 3 pieces are placed there. If it has some, it is filled up to 3 and then has an outbreak. A cured fever is treated in the same way, and an eradicated one places nothing. The card goes to the infection discard pile.
- **R7.3 Intensify.** The infection discard pile is shuffled and put on top of the infection deck.
- **R7.4** The Epidemic card then leaves the match, and no card is drawn in its place.
- **R7.5** Two Epidemic cards in one draw are carried out one after the other, all three steps each.

## 8. Infecting cities (page 6)

| Step on the track      | 1   | 2   | 3   | 4   | 5   | 6   | 7   |
| ---------------------- | --- | --- | --- | --- | --- | --- | --- |
| Infection cards turned | 2   | 2   | 2   | 3   | 3   | 4   | 4   |

- **R8.1** As many infection cards as the rate says are turned over, one at a time from the top. Each is carried out before the next is turned.
- **R8.2** The city on the card gets 1 piece of its region's fever, unless that fever is eradicated. The card goes to the infection discard pile.
- **R8.3** A city never has more than 3 pieces of one fever, but may have up to 3 of each. When a fourth would be placed, there is an outbreak instead.

## 9. Outbreaks (page 7)

- **R9.1** The outbreak track moves one step. Each city linked to the one with the outbreak then gets 1 piece of that fever.
- **R9.2** A linked city that already has 3 pieces of it gets none. It has an outbreak of its own, after the current one is done.
- **R9.3** A city has one outbreak at most for each infection card, and takes no more pieces from that card once it has had one.

## 10. Events (page 7, and the cards)

- **R10.1** Any player may play an event they hold, on anyone's turn. It takes no action, and the one who plays it decides how it is used.
- **R10.2** An event cannot be played between drawing a card and carrying it out. The pauses in R13.1 are when it can.
- **R10.3** A played event goes to the player discard pile.
- **R10.4 Airlift.** Move one pawn to any city. Another player must agree before their pawn is moved.
- **R10.5 Forecast.** Look at the top 6 infection cards, put them in any order and lay them back on top.
- **R10.6 Government Grant.** Place a research station in any city, without a card.
- **R10.7 One Quiet Night.** The next time cities would be infected (section 8), that part of the turn is skipped.
- **R10.8 Resilient Population.** Take one card out of the infection discard pile. It is gone for the rest of the match. It may also be played between Infect and Intensify in an epidemic.

## 11. Roles (page 8)

### Contingency Planner

- **R11.1** Action: take an event from the player discard pile and put it on the role card. There is room for one, and it does not count towards the hand limit.
- **R11.2** When that event is played it leaves the match, instead of going to the discard pile.

### Dispatcher

- **R11.3** Action: move any pawn to a city where another pawn stands.
- **R11.4** Action: move another player's pawn as if it were your own, with R5.1 to R5.4. Cards for flights come from your own hand, and a charter flight needs the card of the city the pawn leaves.
- **R11.5** A player must agree before their pawn is moved. The Dispatcher only moves pawns and cannot take other actions with them.

### Medic

- **R11.6** Treat takes away all pieces of one fever, also when it is not cured.
- **R11.7** All pieces of a cured fever vanish from the city where the Medic is or arrives. It takes no action and happens on anyone's turn.
- **R11.8** No piece of a cured fever is placed in the Medic's city, so it has no outbreak of that fever.

### Operations Expert

- **R11.9** Action: build a research station in your city without a card.
- **R11.10** Once in your turn, as an action: move from a city with a research station to any city by discarding any city card. The Dispatcher cannot use this for the Operations Expert's pawn.

### Quarantine Specialist

- **R11.11** No piece is placed and no outbreak happens in the city where the Quarantine Specialist stands, or in any city linked to it.
- **R11.12** This does not hold during setup.

### Researcher

- **R11.13** When knowledge is shared, the Researcher may give any city card from their hand to a player in the same city. It can be done on the turn of either of the two. Cards given to the Researcher follow R5.7.

### Scientist

- **R11.14** Needs 4 cards of one colour to find a cure, instead of 5.

## 12. When rules meet

The rulebook leaves these to the players. They are our reading of it.

- **R12.1** Outbreaks in a chain are carried out in the order they were caused. The cities linked to one are taken in alphabetical order by their English name. A city that is hit again while its outbreak waits still has only one.
- **R12.2** With all 6 stations on the board, Government Grant and the Operations Expert's R11.9 move one, as in R5.5.
- **R12.3** When a cure is found and the Medic stands among pieces of that fever, they vanish at once. That can eradicate it.
- **R12.4** An epidemic in a city that is protected by R11.8 or R11.11 places nothing and causes no outbreak. The other steps are carried out as usual.
- **R12.5** The six cards of Forecast are shown to everyone, since all hands are open. The one who played it chooses their order. If fewer than 6 are left, all of them are shown.
- **R12.6** A second One Quiet Night played before the first has been used skips the time after that.
- **R12.7** The event on the Contingency Planner's role card can be played in the same pauses as one in the hand.
- **R12.8** A bot that takes over a seat keeps its role, hand, pawn and stored event.

The infection deck needs no rule for being empty. The most cards that can be turned between two epidemics is fewer than the deck holds. T52 checks this in its matches.

## 13. At a digital table

- **R13.1** The match pauses where an event can be played: at the start of a turn, after each action, when the draw has been carried out, between two epidemics in one draw, and before each infection card. The player whose turn it is moves on, and anyone who holds an event can press "Wait" first. Between Infect and Intensify there is a pause for Resilient Population only.
- **R13.2** An event that was just drawn can be played from the next pause that allows it.
- **R13.3** The match pauses in the same places during a bot's turn, when a person holds an event that fits.
- **R13.4** Where a rule says that a player must agree, that player is asked. Until there is a yes, no action and no card is spent. A bot always agrees.
- **R13.5** While the match waits for another player, the clock of the turn stands still and that player has a clock of their own. No answer to a question is a no. After "Wait", no answer means that the match goes on. A hand over the limit and no answer: the game discards what a bot would discard. A turn has 3 minutes. An answer, a hand over the limit and the order of a Forecast have 60 seconds each, and an event after "Wait" 30. Anyone who holds an event has 20 seconds to press "Wait" on a bot's turn, and if that time runs out the rest of that bot's turn does not stop for them again. These times are for rooms. A solo match has none.
- **R13.6** The turn then goes on where it stopped, once. An answer that comes too late is refused.
- **R13.7** The player whose turn it is can take back the last action, and then the one before it, back to the start of the turn. To stop early can be taken back too. All that the action led to goes back with it, such as another player's yes and a card that was discarded because of it. An event card, played by anyone, closes what came before it, but not what is done after it. Nothing can be taken back after the draw or when the match is over.

## 14. The network

The link is the same in play whether it goes over land or sea. The kind only decides how it is drawn and which vehicle is seen. Links are simplified for play, and may stand for a road, a railway or a short crossing.

| Region               | Cities, with population                                                                                                                                                                                                                                               |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Americas             | Anchorage (289,600), Denver (729,019), Guayaquil (2,723,665), Halifax (471,559), Havana (2,163,824), Houston (2,314,157), La Paz (2,004,652), Manaus (2,219,580), Montevideo (1,270,737), Panama City (408,168), Salvador (2,711,840), Vancouver (662,248)            |
| Europe               | Athens (664,046), Bucharest (1,877,155), Dublin (1,024,027), Göteborg (608,462), Helsinki (658,864), Kraków (816,614), Marseille (877,215), Porto (252,687), Prague (1,165,581), Reykjavik (118,918), Riga (742,572), Rotterdam (868,135)                             |
| Africa and the Gulf  | Accra (1,963,264), Addis Ababa (3,860,000), Alexandria (5,263,542), Antananarivo (1,349,501), Cape Town (4,772,846), Casablanca (3,665,954), Dakar (2,646,503), Dar es Salaam (5,383,728), Luanda (2,776,168), Muscat (797,000), Nairobi (4,397,073), Tunis (693,210) |
| Asia and the Pacific | Auckland (1,547,200), Brisbane (2,780,063), Busan (3,285,147), Cebu (965,332), Chittagong (3,920,222), Colombo (648,034), Hanoi (8,053,663), Kathmandu (1,442,271), Perth (2,384,371), Sapporo (1,973,832), Singapore (5,638,700), Tashkent (1,978,028)               |

The populations decide who starts (R3.8) and are used for nothing else. They are from [GeoNames](https://www.geonames.org/) (CC BY 4.0), looked up 2026-12-27. The source goes in the credits when the game is released.

**Land links:** Anchorage–Vancouver, Vancouver–Denver, Vancouver–Halifax, Denver–Houston, Denver–Halifax, Houston–Panama City, Panama City–Manaus, Guayaquil–La Paz, Guayaquil–Manaus, Manaus–La Paz, Manaus–Salvador, La Paz–Montevideo, Salvador–Montevideo, Göteborg–Rotterdam, Rotterdam–Marseille, Rotterdam–Prague, Porto–Marseille, Marseille–Prague, Prague–Kraków, Prague–Bucharest, Kraków–Riga, Kraków–Bucharest, Kraków–Tashkent, Helsinki–Tashkent, Bucharest–Athens, Casablanca–Dakar, Casablanca–Tunis, Tunis–Alexandria, Dakar–Accra, Luanda–Cape Town, Luanda–Nairobi, Cape Town–Dar es Salaam, Dar es Salaam–Nairobi, Nairobi–Addis Ababa, Addis Ababa–Alexandria, Addis Ababa–Muscat, Alexandria–Muscat, Muscat–Tashkent, Tashkent–Kathmandu, Tashkent–Hanoi, Kathmandu–Chittagong, Kathmandu–Hanoi, Chittagong–Hanoi, Hanoi–Singapore, Hanoi–Busan, Perth–Brisbane

**Sea links:** Anchorage–Sapporo, Vancouver–Auckland, Vancouver–Panama City, Houston–Havana, Houston–Halifax, Havana–Halifax, Havana–Panama City, Halifax–Reykjavik, Halifax–Dublin, Panama City–Guayaquil, Guayaquil–Auckland, Salvador–Dakar, Salvador–Accra, Montevideo–Cape Town, Reykjavik–Dublin, Reykjavik–Göteborg, Göteborg–Helsinki, Dublin–Rotterdam, Dublin–Porto, Porto–Casablanca, Marseille–Tunis, Marseille–Athens, Riga–Helsinki, Athens–Alexandria, Athens–Tunis, Accra–Luanda, Cape Town–Antananarivo, Cape Town–Perth, Dar es Salaam–Antananarivo, Dar es Salaam–Muscat, Antananarivo–Colombo, Muscat–Colombo, Chittagong–Colombo, Chittagong–Singapore, Colombo–Singapore, Colombo–Perth, Hanoi–Cebu, Singapore–Cebu, Singapore–Perth, Cebu–Busan, Cebu–Brisbane, Cebu–Sapporo, Busan–Sapporo, Brisbane–Auckland
