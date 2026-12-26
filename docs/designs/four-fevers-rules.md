# Four Fevers: the rules

Task T44. Approved by the owner 2026-12-26, together with the name, real cities, seven roles and win rates. Not yet played on paper.

Numbers marked with \* are starting values. The simulator (T52) tunes them until the win rates below are met.

## The goal

Four fevers spread over the world. You are one team. Find a cure for all four and everyone wins. You do not have to clear the board.

Everyone loses at once when:

1. the panic track reaches its last step, 7\*;
2. a fever piece must be placed and none of that fever is left (22\* of each);
3. a player must draw a card and the supply deck is empty.

If the fourth cure is found, the match is won at that moment, before anything else happens.

## The world

40 cities in four regions of ten. Two cities are neighbours when a land or sea link joins them.

- **Land** links are the plain way to travel.
- **Sea** links join two ports.
- **Air** has no links. You fly from any airfield to an airfield in the region of a card you discard.

At setup each region is given one of the four fevers at random. That fever is the region's home fever for the match. So no real place always has the same disease, and matches differ. A fever can still spread into any region.

The fevers are invented: **Ember**, **Glass**, **Moss** and **Static**. Each has its own colour, shape and symbol.

## Setup

1. Give each region its home fever at random.
2. Each player gets a different role. Players choose, or let chance decide.
3. All pawns and the first lab stand in one city drawn at random among the airfields. That city's region has its lab.
4. Shuffle the 40 infection cards, one for each city. Turn over ten: the first two cities get 3 pieces of their home fever, the next three get 2, and the last five get 1\*.
5. Shuffle the 40 city cards and the 5 event cards into the supply deck. Deal 4 cards each to two players, or 3 each to three or four\*.
6. Split the rest into as many equal piles as there are surges, shuffle one surge into each, and stack the piles. If they cannot be equal, the larger ones are on top.
7. The alert level is 1 and panic is 0. A player drawn at random starts.

| Difficulty | Surges\* | Target: wins by four normal bots |
| ---------- | -------- | -------------------------------- |
| Easy       | 3        | 60%                              |
| Normal     | 4        | 40%                              |
| Hard       | 5        | 20%                              |

## A turn

1. **Act.** Up to 4 actions\*. The same action may be taken more than once, and you may stop early.
2. **Supply.** Draw 2 cards, one at a time. A surge is carried out at once and then leaves the match.
3. **Spread.** Turn over infection cards, as many as the alert level says.

Then the next player has a turn. All hands are open.

### Actions

| Action         | What it does                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Travel by land | Move to a neighbour by a land link                                                                                                             |
| Sail           | From a port, follow one or two sea links                                                                                                       |
| Fly            | From an airfield, discard a city card and land at any airfield in that card's region                                                           |
| Treat          | Remove one piece from your city and put one sample of that fever in the team's store. If the fever is cured, remove all its pieces in the city |
| Build a lab    | Discard a card of the region you are in. The region gets its lab in your city. If it already has one, the lab moves here                       |
| Hand over      | Give a card to, or take one from, a player in your city. The card must belong to the region you are both in, or be an event                    |
| Find a cure    | In a city with a lab, discard 3 cards\* of the region where the fever is at home and spend 3 samples\* of the fever                            |

The store holds at most 6 samples\* of each fever. Treating a full or cured fever gives no sample.

### Hand limit

You may hold 8 cards\*. When you have more, you at once discard or play events until you have 8, also in the middle of someone else's turn.

### Spread and outbreaks

| Alert level\*          | 1   | 2   | 3   | 4   | 5   | 6   |
| ---------------------- | --- | --- | --- | --- | --- | --- |
| Infection cards turned | 2   | 2   | 3   | 3   | 4   | 4   |

Each card puts one piece of the region's home fever in its city, and goes to the infection discard pile.

A city holds at most 3 pieces of each fever. If it would get a fourth, there is an **outbreak** instead:

1. Panic rises by 1.
2. Each neighbour, by land and by sea, gets one piece of that fever.
3. A neighbour that would get its fourth piece has an outbreak too. A city has at most one outbreak in each chain, and takes no more pieces of that fever until the chain is over.

A chain is carried out city by city, in the order the outbreaks began. The neighbours of a city are taken in alphabetical order by their English name.

### Surges

1. The alert level rises by 1.
2. Draw the bottom infection card. Its city is filled up to 3 pieces of the home fever, or up to 2 if that fever is cured. If the city already had 3 and the fever is not cured, there is an outbreak.
3. Shuffle the infection discard pile, with this card, and put it on top of the infection deck. The same cities are soon hit again.

### Cured and eradicated

A cured fever still spreads, but one Treat clears a city of it. A cured fever with no piece on the board is **eradicated**: it is never placed again for the rest of the match, and its cards do nothing.

## Event cards

The holder may play an event at any time, also in another player's turn, and it takes no action. It cannot be played while a card, a surge or an outbreak is being carried out. It is then out of the match.

| Event          | Effect                                                                        |
| -------------- | ----------------------------------------------------------------------------- |
| Clear Skies    | Move any one pawn to any airfield                                             |
| Field Hospital | Remove up to 2 pieces from one city. They give no samples                     |
| Closed Gates   | Choose a city. No piece can be placed there until your next turn begins       |
| Shared Notes   | Put 2 samples of one fever in the store                                       |
| Early Word     | Turn the next 3 infection cards face up. They stay on the deck in their order |

## Roles

| Role                | Ability                                                                                                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rescue Pilot        | Action: lift another player's pawn by helicopter to a city one or two links from where it stands. The other player does not have to agree, so talk first                                        |
| Harbour Captain     | Your first Sail each turn takes no action, and all your Sails may follow up to three sea links                                                                                                  |
| Quartermaster       | Action: leave a card from your hand in your city. A player there may pick it up in their own turn without an action. At most 2 cards lie out at once                                            |
| Lab Lead            | Action, in a city with a lab: set a city card aside for the fever at home in its region, at most 2 for each fever. Anyone who finds that cure may use them. They do not count towards your hand |
| Sanitation Chief    | The last city you treated in your turn is sealed: no piece can be placed there until your next turn begins                                                                                      |
| Outbreak Analyst    | At the start of your turn, name a region. In this turn's Spread, the first card of that region has no effect                                                                                    |
| Community Organiser | Action: put a guard in your city, at most one in each city and 3 in all. When a piece would be placed there, the guard is removed instead                                                       |

The helicopter shows when the Rescue Pilot uses this ability. A plane shows for Fly and Clear Skies, and a boat for Sail.

## When rules meet

- **Protection first.** A named region (Outbreak Analyst), then a closed or sealed city, then a guard. Only the first one that applies is used. A city with a guard has no outbreak from the piece that the guard stopped.
- **A surge** in a closed or sealed city places nothing. A guard stops one of its pieces, and an outbreak if there would be one.
- **The last piece** may be placed. The match is lost when the next one is needed.
- **One chain, several cities:** a city hit from two sides gets a piece from each, if it has not had its outbreak yet.
- **The last card** may be drawn. The match is lost when the next one must be drawn.
- **Two surges in one Supply** are carried out one after the other.
- **Infection deck empty:** shuffle its discard pile into a new one and go on.
- **Early Word and a surge:** the cards on top of the deck stay face up under the new ones.
- **Moving a lab** with cards set aside: they stay with the fever, not the lab.
- **A cured fever** cannot be cured again. Its cards can still be used for Fly, Build a lab and Hand over.
- **Cards in a city** left by the Quartermaster stay there if that player leaves the match.
- **Discarded** city cards never come back.
- **A bot that takes over a seat** keeps its role, hand and pawn.

## The network

P is a port and A is an airfield.

| Region               | Cities                                                                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Americas             | Vancouver (P, A), Denver (A), Houston (P, A), Halifax (P), Havana (P), Panama City (P, A), Guayaquil (P), Manaus, Salvador (P), Montevideo (P, A)     |
| Europe               | Reykjavik (P, A), Göteborg (P), Dublin (P), Rotterdam (P, A), Porto (P), Marseille (P), Prague (A), Kraków, Helsinki (P, A), Athens (P, A)            |
| Africa and the Gulf  | Casablanca (P, A), Dakar (P), Accra (P), Luanda (P), Cape Town (P, A), Nairobi (A), Dar es Salaam (P), Addis Ababa (A), Alexandria (P), Muscat (P, A) |
| Asia and the Pacific | Tashkent (A), Colombo (P), Chittagong (P), Hanoi, Singapore (P, A), Cebu (P), Busan (P), Sapporo (P, A), Perth (P), Auckland (P, A)                   |

**Land links:** Vancouver–Denver, Denver–Houston, Denver–Halifax, Houston–Panama City, Guayaquil–Manaus, Manaus–Salvador, Salvador–Montevideo, Porto–Marseille, Marseille–Rotterdam, Marseille–Prague, Rotterdam–Prague, Rotterdam–Göteborg, Prague–Kraków, Kraków–Helsinki, Kraków–Athens, Kraków–Tashkent, Casablanca–Dakar, Casablanca–Alexandria, Dakar–Accra, Luanda–Cape Town, Cape Town–Dar es Salaam, Dar es Salaam–Nairobi, Nairobi–Addis Ababa, Addis Ababa–Alexandria, Alexandria–Muscat, Tashkent–Chittagong, Tashkent–Hanoi, Chittagong–Hanoi, Hanoi–Singapore

**Sea links:** Vancouver–Sapporo, Vancouver–Panama City, Houston–Havana, Havana–Panama City, Havana–Halifax, Halifax–Reykjavik, Halifax–Dublin, Panama City–Guayaquil, Guayaquil–Auckland, Montevideo–Cape Town, Salvador–Dakar, Reykjavik–Göteborg, Dublin–Rotterdam, Dublin–Porto, Porto–Casablanca, Marseille–Alexandria, Athens–Alexandria, Accra–Salvador, Accra–Luanda, Göteborg–Helsinki, Dar es Salaam–Muscat, Muscat–Colombo, Colombo–Chittagong, Colombo–Singapore, Colombo–Perth, Singapore–Cebu, Singapore–Perth, Cebu–Busan, Busan–Sapporo, Perth–Auckland, Cebu–Auckland

Land links are simplified for play and may stand for a road, a railway or a short crossing.
