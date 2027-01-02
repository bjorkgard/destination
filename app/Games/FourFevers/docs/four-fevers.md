[Go back](../../../../README.md)

# Four Fevers

Four fevers are spreading over the world, and you are the team that has to stop them. Two to four players work together, and any of them can be a bot. You all win, or you all lose.

**The game is in beta.** Only people who have been given beta access can see it and play it.

<img src="images/match.webp" alt="A match by day. On the left lies a dark blue world map with cities in four colours, joined by lines. Fever pieces stand in some of them: orange spikes, blue crystals, a green lump and purple rings. Along the edges are the tracks for outbreaks and infection rate, the decks and the pieces left. To the right are four players with their roles and a list of actions. Below lie the player's role card and five city cards." width="100%">

_Your turn, as the Medic. A white ring marks a city next to yours, and a dashed one a city you can fly to._

## How to play

The quickest way to learn is in the game: "How to play" on its front page has the short rules and a guided match with two bots.

### The goal

Find a cure for each of the four fevers: Ember, Glass, Moss and Static. The match is won the moment you have the fourth, even if the map is still full of sick cities.

There are three ways to lose:

- **Too many outbreaks.** The eighth one ends the match.
- **A fever gets out of hand.** Each has 24 pieces. If one more is needed and none is left, it is over.
- **Time runs out.** Somebody has to draw two cards, and the deck has fewer than two.

### Before the first turn

The map has 48 cities in four regions, and chance decides which fever starts in which region. Nine cities are sick from the start: three with three pieces, three with two and three with one.

Everyone begins in Göteborg, which has the first research station. You each get a role and a few cards: four each if you are two, three each if you are three, and two each if you are four. Whoever holds the card of the city with the most people goes first.

There are no secrets in the team. Everyone sees everyone's cards, so talk about them.

### Your turn

1. **Act.** You have four actions. Mix them as you like, or stop early.
2. **Draw.** You get two new cards. You can keep seven, and must discard or play events if you have more.
3. **The fevers spread.** Two to four infection cards are turned over, and each puts a piece in its city.

Changed your mind? You can take back your actions, one at a time, until you draw. Once an event card has been played, what came before it stays.

### What you can do with an action

- **Move** to a city next to yours, by land or sea. Flying is faster, but often costs a card:
    - Pay a city card to fly to that city.
    - Pay the card of the city you are in to fly anywhere.
    - Fly between two research stations for free.
- **Treat** the city you are in. One piece goes away, or all pieces of that fever if it is cured.
- **Share** a card with somebody in the same city. It has to be the card of that city, and the other player has to say yes.
- **Build** a research station where you are, for the card of that city. There are six. When all are out, you move one.
- **Cure** a fever at any research station, for five city cards of its colour.

Five cards of one colour are hard to collect alone. Meeting to share a card is often what decides a match.

A cured fever still spreads, but is much easier to clear away. When its last piece is gone it is eradicated, and never comes back.

### Outbreaks

A city has room for three pieces of each fever. When it should get a fourth, it breaks out instead, and every city next to it gets a piece of that fever. If one of those is already full, it breaks out too. That is how one card can set off a chain, and each city in the chain counts towards the eight. The same card never makes a city break out twice.

<img src="images/outbreak.webp" alt="The board in another match, with more pieces. Luanda and Accra each have three purple rings, and there is one each in Cape Town and Nairobi. The outbreak track stands at 1." width="100%">

_After the first outbreak. Luanda was full and was hit again, so Accra, Cape Town and Nairobi got a piece each._

### Epidemics

Epidemic cards hide among the cards you draw, spread out through the deck. When one turns up, three things happen:

1. The spread may speed up. You start at two infection cards a turn. From the third epidemic it is three, and from the fifth it is four.
2. A new city is filled with three pieces. If its fever was there already, the city breaks out.
3. The infection cards already used are shuffled and put back on top, so the cities that were just hit are soon hit again.

You choose how many Epidemic cards there are when you choose the difficulty:

| Difficulty   | Epidemic cards |
| ------------ | -------------- |
| Introductory | 4              |
| Standard     | 5              |
| Heroic       | 6              |

### The roles

There are seven, dealt by chance, and no two players get the same one.

- **Contingency Planner:** picks up an event card that has been used, so that it can be played once more.
- **Dispatcher:** moves the other players' pawns too, if they agree, and can send a pawn straight to another one.
- **Medic:** treats all pieces of a fever with one action. Once it is cured, they vanish just because the Medic is there.
- **Operations Expert:** builds stations without paying a card. Once a turn, can also fly from a station to anywhere for any city card.
- **Quarantine Specialist:** keeps new pieces and outbreaks away from the city they are in and every city next to it.
- **Researcher:** can give away any city card when sharing, not only that of the city.
- **Scientist:** needs four cards for a cure, not five.

### Event cards

Five of the cards are events. You can play yours on anyone's turn, and it takes no action.

- **Airlift:** move any pawn to any city. If it is not yours, its owner has to agree.
- **Forecast:** look at the next six infection cards and choose their order.
- **Government Grant:** put a research station in any city, without paying a card.
- **One Quiet Night:** the fevers skip their next spread.
- **Resilient Population:** remove a used infection card, and that city's card never comes back.

## The bots

Play with one to three bots on your own, or let the host of a room add them to empty seats. They come in three levels. None of them can see cards that are hidden from you, and they always say yes when you ask to share a card or move their pawn.

- **Easy** takes care of what is close. It treats sick cities, shares a card when it happens to be in the right place and finds a cure when it has the cards. It has no plan for the team. It never pays a city card to fly, and never moves anyone else's pawn.
- **Normal** tries every action it has and picks the one that helps the whole team most. It flies, goes to meet others for a card and uses its role. It only looks one action ahead.
- **Hard** plans the rest of its turn before it moves. It also works out which cities are likely to be hit soon, and cares more about those. It does not plan your turn, or its own next one.

Normal and hard bots also tell you why they did something, such as "To help Havana." or "To cure Moss."

The game is hard to win, for bots too. This is how often teams of only bots won, out of 1,000 matches for each number:

| Bots   | Introductory | Standard | Heroic |
| ------ | ------------ | -------- | ------ |
| Easy   | 5.3%         | 2.4%     | 0.7%   |
| Normal | 28.3%        | 16.1%    | 8.5%   |
| Hard   | 34.4%        | 22.3%    | 12.4%  |

Small teams did better than large ones. The [simulated matches](simulation.md) have all the numbers. They say nothing about a team with you in it.

### When somebody is away

In a room, a turn has three minutes, and you have one minute to answer a question from a teammate. No answer counts as no. If your time runs out, a normal bot finishes the turn for you. After two missed turns in a row it keeps your seat, and if you leave the match it takes over at once.

You can take your seat back at any time before the match ends. If it is your turn just then, the bot finishes it first. If a bot still has your seat at the end, the match does not count as a win for you.

On your own with bots there is no clock. The match waits for you.

## More

- [Changelog](../CHANGELOG.md): what is new in each version.
- [The rules in full](rules.md): every rule with its number, also for the rare cases, and all the cities and links.
- [Table design](table-design.md): how the table is laid out, and why.
- [Simulated matches](simulation.md): how the bots did, by difficulty, team size and role.
