<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
    <img src="docs/images/logo-light.svg" alt="Game Room" width="320">
  </picture>
</p>

Destination Göteborg is a board game for one to five people, played in the browser: claim the tram and ferry lines of Göteborg, Sweden, connect your secret trips, and let bots take the seats your friends leave empty.

**Not open to the public yet.** Destination Göteborg is in closed beta while its screen is redesigned: only signed-in players with beta access see and play it. [Run it locally](#run-it-yourself) and you can give yourself access.

<img src="docs/images/table.webp" alt="A dark wooden table under warm light. Two illustrated cards, a yellow tram and a turquoise ferry, lie on a board map with a harbour, a suspension bridge and coloured routes. Four small green wooden trams stand in front." width="100%">

_Artwork of the look being built. The game as it plays today is in the next picture. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)._

## The game

You are dealt three trips, such as Köpstadsö to Sahlgrenska for 16 points. Keep at least two. Nobody else sees them until the match is over.

Then you take turns. On yours, you do one thing: draw cards, claim a route with the cards you hold, or draw more trips. A route you claim is yours for the rest of the match, and the others have to find another way.

Finish a trip and you score its points. Miss it and you lose just as many. Everyone starts with 45 cars to lay on the board. When somebody has fewer than three left, each player gets one last turn. The longest unbroken line earns ten extra points.

<img src="docs/images/match.webp" alt="A match in progress. An illustrated night map of Göteborg, with lit houses, boats, a compass rose and a suspension bridge, is crossed by coloured routes with tram numbers. Claimed routes carry painted wooden pieces: plain white, striped, dotted or with a dark band, one pattern for each player. Four players and their points are listed on the right, above the two decks and the open cards on blue-green felt. Along the bottom lie three trip tickets, marked with the same letters as their stations on the map, and the player's fan of cards." width="100%">

_Your turn. The plain white pieces are yours. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)._

### The city is the board

The board has 34 stations, 86 routes and 38 trips. The stations are real places, from Angered in the north-east to the islands Asperö and Köpstadsö in the sea. Between them run six tram lines, ferries and bike routes. A grey route takes any one kind of card, and a taxi card stands in for whatever you are missing.

### Then you fly over it

When the match ends, the camera takes off and follows your longest line over Göteborg at dusk. The hills, the water and the buildings come from open data, and so do the tracks that the trams follow.

<img src="docs/images/flight.webp" alt="Göteborg in 3D at dusk, seen from the air. A glowing turquoise line passes under the suspension bridge Älvsborgsbron and on towards a harbour district with lit windows." width="100%">

_The flight, following a claimed line under Älvsborgsbron. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)._

## A room for more games

Game Room is the place around the game: accounts, player profiles, seats and the shared look of a lamp-lit table. Destination Göteborg is the first game in it, and so far the only one. Each game is a module of its own with its own rules, art and version number. A new one can be tried by a few chosen players before everyone sees it.

### What you can do today

- Touch the table on the first page: the small trams roll when you press them, and on a computer the cards lift under the pointer.
- With beta access, open the game's own front page from the lobby, over Göteborg in 3D. There you can also go straight to a friend's room with its code.
- Learn by playing: a short guided match against two bots.
- Play one to four bots, easy or normal.
- Play on an illustrated night map of Göteborg, with the harbour, the islands and Älvsborgsbron.
- Open a room, share the link, and play with up to five in all. The host can give free seats to bots, and a bot plays your turn if your time runs out.
- See your games and your statistics in the lobby, and go back to a match you have not finished.
- Hold a fan of cards with ink and watercolour drawings, six trams, a ferry, a bike and a taxi, and keep your trips as tickets with a small map.
- Watch the flight after a match, and share it as a link. For now, only people with beta access can open the link.
- Create an account to keep your results. Your profile stays private until you choose to show it. You can log in with a passkey and turn on two-factor authentication.
- Pick one of 12 avatars for your account, such as a pawn, a crown or a knight, and change it in the settings. Beta access adds two from Destination Göteborg, one of them a herring gull.
- Play in English or Swedish, on a computer or a phone.

### What is coming

- [The whole match on one table, instead of panels around a map](https://github.com/bjorkgard/destination/issues/34)

## Under the hood

[![Tests](https://github.com/bjorkgard/destination/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/bjorkgard/destination/actions/workflows/tests.yml)
![PHP 8.4.1 or later](https://img.shields.io/badge/PHP-8.4.1%2B-777bb4)
![Laravel 13](https://img.shields.io/badge/Laravel-13-ff2d20)
![React 19](https://img.shields.io/badge/React-19-087ea4)

The server owns the rules. It works out every legal move, and the browser answers with one of them. The engine takes a position and a move and returns the next position, with no database in sight. Bots go through the same engine and see only what a person in their seat would see.

That makes the game easy to test at scale. This plays a thousand bot matches and prints how balanced they were:

```bash
php artisan game:simulate --games=1000 --seed=1
```

| Part         | Built with                                                |
| ------------ | --------------------------------------------------------- |
| Server       | PHP, Laravel 13, Fortify for accounts                     |
| Pages        | React 19, Inertia 3, TypeScript 5, Tailwind CSS 4         |
| Live matches | Laravel Reverb and Echo, a queue for bots and turn limits |
| City in 3D   | MapLibre GL, three.js, PMTiles                            |
| Data         | SQLite by default; the tests also run on MySQL            |
| Checks       | Pest, Larastan, Pint and Vite+, on every pull request     |

```mermaid
flowchart LR
    subgraph platform["Game Room, the platform"]
        registry["Game registry"]
        accounts["Accounts and profiles"]
        seats["Matches and seats"]
        table["Shared table design"]
    end
    subgraph game["Destination Göteborg, a module"]
        manifest["Manifest: name, version, beta"]
        rules["Match rules and engine"]
        bots["Bots"]
        pages["Pages, board and cards"]
    end
    registry -->|reads| manifest
    seats -->|calls| rules
    bots -->|play through| rules
    pages -->|may use| table
```

The platform knows a game by its manifest and its match rules, and the game brings everything else itself. A test lists the few places where the platform still names the game directly, and fails if another one appears.

## Run it yourself

You need:

- Git
- PHP 8.4.1 or later, with SQLite
- Composer 2
- Node 22.18 or later in version 22, 24.11 or later in version 24, or 26 or later

There is no database to set up. SQLite is the default, and the file is created for you.

```bash
git clone https://github.com/bjorkgard/destination.git
cd destination
composer setup
composer dev
```

Open <http://localhost:8000>. The site speaks Swedish unless your browser asks for English; the switch is at the top of the page. The game is in closed beta, so **Play as guest** leads to a lobby with no games. To get in:

1. Register an account.
2. Confirm your email address with the link that the command under [Accounts and mail](#good-to-know) prints.
3. In another terminal, in the same folder, run `php artisan users:make-admin you@example.com` with your address.
4. Open <http://localhost:8000/admin/users> and turn on beta access for your account.
5. Open <http://localhost:8000/lobby>, choose Destination Göteborg, then **Play against bots**, then **Start game**. You are in a match against two bots.

Stop everything with Ctrl+C and start again with `composer dev`. After you pull new code, run `composer setup` again. It keeps your `.env`.

### Good to know

**Accounts and mail.** No mail leaves your computer. When you register, the message goes to the newest file in `storage/logs`. This prints the link that confirms your address:

```bash
grep -oE 'http[^] )"]*/email/verify/[^] )"]*' \
  "$(ls -t storage/logs/laravel-*.log | head -1)" |
  grep -v 'amp;' | tail -1
```

To find it by hand, go to the last `text/plain` part of the file and copy the whole address after "Verify Email Address:", or "Bekräfta e-postadressen:" if the site was in Swedish. The link in the HTML part does not work when copied.

**Bots.** In a match on your own, bots answer at once. In a room they need `composer dev` running, since a queue plays their turns.

**Git hooks.** `composer setup` turns on hooks that stop commits on `main` and pushes to it. `git config --unset core.hooksPath` turns them off, and `composer hooks` turns them on again.

**The flight needs map tiles.** They are not in the repository. Without them you get your line on a flat map instead, and the game's front page, `/games/destination-goteborg`, shows a still picture of the city. The board looks the same either way. The commands `map:terrain` and `map:vector` in the [command reference](docs/adding-a-game.md#command-reference) build the tiles and tell you which tools are missing, and `php artisan storage:link` makes them public. They also need a web server that answers range requests, such as Nginx. The one in `composer dev` does not.

**Settings.** The rest are explained in [.env.example](.env.example).

### If something goes wrong

| What you see                             | What to do                                                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Composer or npm complains about versions | Compare `php -v` and `node -v` with the list above.                                                                                 |
| Port 8000 is taken                       | Set `SERVER_PORT` and the port in `APP_URL` to a free port in `.env`, start `composer dev` again and open the address in `APP_URL`. |
| Port 8080 is taken                       | Set `REVERB_PORT` in `.env` to a free port and start `composer dev` again.                                                          |
| "Vite manifest not found"                | Run `npm run build`, or keep `composer dev` running.                                                                                |
| Bots in a room stand still               | Start `composer dev`. It runs the queue that plays them.                                                                            |

## Documentation

- [Adding a game](docs/adding-a-game.md) documents the architecture: modules, matches, beta access and releases.
- [Design language](docs/design/design-language.md) describes the table, the light and the logo.
- [Platform design](docs/designs/game-room-platform.md) records why Game Room is built this way.
- [TODOS.md](TODOS.md) holds the planned work, and the [project rules](.ai/rules/index.md) hold how it is done.
- Changelogs: [Game Room](CHANGELOG.md) and [Destination Göteborg](app/Games/DestinationGoteborg/CHANGELOG.md).

## Credits and licence

The city is built on open data. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database Licence. Map tiles made with [Protomaps](https://protomaps.com). Terrain from Höjdmodell 2022 © Göteborgs Stad (CC0) and the Copernicus DEM. The [full credits](resources/markdown/credits.en.md) name every source, down to the wood of the table.

© Nathanael Björkgård. All rights reserved. The code is public to read. You may not copy, change or share it, or the artwork, without permission.
