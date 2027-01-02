[Go back](../../README.md)

# Destination Göteborg

Destination Göteborg is a board game for one to five people, played in the browser. You claim the tram and ferry lines of Göteborg, Sweden, to connect the places on your secret trips. The most points win. On your own you meet one to four bots, and with friends bots can take the seats that are left empty.

**The game is in closed beta** while its screen is redesigned: only admins see and play it.

<img src="../images/match.webp" alt="A match on a wooden table, by day. On the left lies a bright printed map of Göteborg with sand-coloured land, a pale blue sea and coloured routes on dark beds. Round it runs a frame of tram rail with the numbers 0 to 99, and in its lower right corner lie two thick decks, blue for cards and brown for trips, and five open cards. To the right are a status paper, four player plates and a button for the routes. Below lie three trip tickets and the player's fan of cards." width="100%">

_Your turn. The white pieces are yours. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)._

## How to play

The quickest way to learn is the guide in the game: a short match against two bots, where you choose trips, draw cards and claim routes.

### Before the first turn

Everyone gets 45 cars to lay on the board, four cards and three trips. A trip names two stations and a number of points, such as Köpstadsö to Sahlgrenska for 16. Keep at least two of your three. Nobody else sees which ones until the match is over.

The game draws lots for the order of play. Then everyone chooses trips at the same time.

### Your turn

Do one of these:

- **Draw cards.** Take two, from the five open cards or unseen from the deck.
- **Claim a route** with cards from your hand.
- **Draw trips.** You get three new ones and keep at least one. The others go to the bottom of the pile.

If you can do none of them, you pass.

### The cards

There are 110 cards: 12 of each kind and 14 taxis. The kinds are the six tram lines 1, 2, 3, 4, 5 and 8, the ferry and the bike. A taxi stands in for whatever you are missing.

- An open taxi costs your whole turn. It must be your first card, and you get no second one. A taxi that you draw unseen counts as any other card.
- An open card is replaced as soon as somebody takes it. If three or more of the five are taxis, all five are replaced, once. The new row stays, whatever it holds.
- When the deck is empty, the used cards are shuffled into a new one.

### Claiming a route

A route is the line between two neighbouring stations. Pay one card for each car it is long, all of the kind that the route shows. A grey route takes any one kind. Taxis can replace some of the cards, or all of them.

The route is yours for the rest of the match, and the others have to find another way. You score for it at once:

| Cars   | 1   | 2   | 3   | 4   | 5   | 6   |
| ------ | --- | --- | --- | --- | --- | --- |
| Points | 1   | 2   | 4   | 7   | 10  | 15  |

Some neighbours have two routes side by side. Nobody may own both. With two or three players, bots included, the second one closes as soon as somebody claims the first. With four or five it stays open to the others.

### How the match ends

When somebody ends a turn with fewer than three cars left, everyone gets one last turn, that player too. The match also ends if everyone passes in a row.

Then the trips are counted:

- A trip is finished when your own routes connect its two stations, whichever way they go. You score its points.
- A trip you missed costs you just as many.
- The longest unbroken line earns ten extra points. It may pass a station twice, but each route counts once. Players who share the longest line get ten points each.

If two players have the same points, the one with more finished trips wins. If that is equal too, the longer line decides. After that they share the place.

## The bots

You can play against one to four bots on your own, and the host of a room can give free seats to them. You choose a level for each. Every bot follows the same rules as you and sees only what a person in its seat would see: never your cards, your trips or the next card in the deck. Bots also step in when a person is away, always on the normal level.

| Level  | What it does                                                                                                                                                                                                                                                                   | What it does not do                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Easy   | Looks up the shortest way for each trip, and picks at random among the moves that help. If none does, it picks any move that is allowed. It also picks at random which trips to keep.                                                                                          | Save cards for a longer route, hurry to a route that others are near, or prepare for the end.       |
| Normal | Plans all its trips together, so that they share routes. Claims a route that finishes a trip first, then one that somebody else is close to, and saves cards for the long ones. With its trips done it draws new ones while everyone has at least 15 cars, or goes for points. | Guess your trips, block you on purpose, remember which cards you took, or aim for the longest line. |

### When time runs out or somebody leaves

On your own against bots, there is no clock. In a room you have 90 seconds for each turn, and everyone has 90 seconds together to choose the first trips.

- If you have not chosen your first trips in time, you keep the first two.
- If your turn runs out, a normal bot finishes it. If you had drawn trips, you keep the one you can finish with the fewest cars.
- After two missed turns in a row a normal bot plays for you until you take your seat back. You can do that at any time and play from your next turn.
- If you leave the match, a normal bot has your seat for the rest of it.

## The city is the board

The board has 34 stations, 86 routes and 38 trips. The stations are real places, from Angered in the north-east to the islands Asperö and Köpstadsö in the sea. Between them run six tram lines, ferries and bike routes. The trips are worth from 4 to 22 points.

It is a bright printed map, with the harbour, the islands and the suspension bridge Älvsborgsbron. Your cards are a fan of ink and watercolour drawings: six trams, a ferry, a bike and a taxi. Your trips are tickets, each with a small map.

The game has a front page of its own, over Göteborg in 3D, which you open from the lobby. From there you start a match against bots, open a room for your friends, or go straight to a friend's room with its code.

## Then you fly over it

When the match ends, the camera takes off and follows your longest line over Göteborg at dusk. The hills, the water and the buildings come from open data, and so do the tracks that the trams follow.

<img src="../images/flight.webp" alt="Göteborg in 3D at dusk, seen from the air. A glowing turquoise line passes under the suspension bridge Älvsborgsbron and on towards a harbour district with lit windows." width="100%">

_The flight, following a claimed line under Älvsborgsbron. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)._

With an account you can share your flight as a link. For now, only admins can open it.

## More

- [Changelog](../../app/Games/DestinationGoteborg/CHANGELOG.md): what is new in each version.
- [Table design](../../app/Games/DestinationGoteborg/docs/table-design.md): where everything on the table lies, and why.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database Licence. Map tiles made with [Protomaps](https://protomaps.com). Terrain from Höjdmodell 2022 © Göteborgs Stad (CC0) and the Copernicus DEM. The [full credits](../../resources/markdown/credits.en.md) name every source.
