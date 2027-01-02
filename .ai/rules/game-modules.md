# Game modules, versions and beta access

Globs: `app/Games/**`, `resources/js/games/**`, `resources/games/**`, `database/**`, `routes/**`

Game Room hosts many board games. Adding a game must be a self-contained, repeatable task.

## Rules

1. **One game, one module.** Platform code never imports from a game module. A game module may use platform code. All code for a game lives in its own folders, named by its slug:
    - `app/Games/<StudlyName>/` (manifest, rules engine, actions, bots, controllers, routes file)
    - `resources/js/games/<slug>/` (pages, components, art)
    - `resources/games/<slug>/` (maps, data files, and in `landing/` its table on the start page)
    - `tests/Feature/Games/<StudlyName>/` and `tests/Unit/Games/<StudlyName>/`

    Inertia page names of the form `<x>/pages/...` are reserved for games. A manifest may also declare extra versioned paths outside these folders (`versionedPaths()`), such as a data file the platform loads for the game.

2. **Every game has a manifest** that implements the platform's game-manifest contract: key, slug, name, short description (one English sentence; the Swedish one is in `lang/sv/games.php`), version, stage (`closed-beta`, `beta` or `released`), min/max players, the avatars it contributes, its extra versioned paths, its routes file and its match rules (see Match rules below). The manifest is the source of truth. The sync command creates or updates it in the `board_games` table, which adds `created_at` and `updated_at`. To add a game, follow the steps in `docs/adding-a-game.md`.
3. **Versions are SemVer `X.Y.Z`.** Any pull request that changes a game module bumps that game's manifest version and records the change in the game's `CHANGELOG.md` in its module folder:
    - `X` major: rules change, saved games or stats are no longer comparable, or a full redesign.
    - `Y` minor: new feature or visible design change that keeps the rules.
    - `Z` patch: bug fix, balance tweak, copy fix.

    Every change to a game module bumps the version, test-only changes included. A change to a path the manifest declares in `versionedPaths()` counts as a change to the module. `php artisan games:check-versions` enforces this in CI.

4. **The stage is enforced on the server.** A game in closed beta is visible and playable only to admins, with or without beta access. A beta game is visible and playable only to signed-in users with beta access, and an admin needs it too. Every route, query, broadcast channel, room join code and share link of a game that is not released checks this through the board-game policy and answers 404 to everyone else. What the rules say of a beta game's files, pictures and texts also holds for a game in closed beta. Hiding it in the UI is not enough. Each game's tests cover a guest and a signed-in user without beta access, and for a game in closed beta also a user with beta access who is no admin. A game never writes a public file before it is released. The only exceptions to the 404 are the accepted limits listed under "Beta access" in `docs/adding-a-game.md`, such as 405 for a wrong method. None gives access. A released game does not go back to beta or closed beta. The one exception to that: only the owner may take a released game back. These may then stay: the lid picture, the avatar files, the landing page and its files, flight pictures already made, and the README text and the game's document with its pictures, both with a note that says which stage the game is in.
5. **Games are stored by key.** A played match (`games` table) stores the `board_game_key` it belongs to. Stats are computed per game key. A game key never changes once synced. A rename needs its own migration of matches, stats and avatar references. A game slug never changes once synced.
6. Follow rules 9 to 11 in `design-quality.md` for the board, and `docs/adding-a-game.md` when adding or changing a game. Update that guide when the process changes.
7. **Every new game brings its own landing page.** The start page `/` has one version for each published game, and a visit shows one of them at random.
    - It has the same feel as the first one, Destination Göteborg's: a photoreal table in the evening under one lamp, with the game's own objects on it, never a general deck of cards. Some of them answer the visitor by touch or pointer, and the light leans. `docs/design/design-language.md` (sections 2 to 11 and 14) and T18 in `TODOS.md` hold the look, the movements and the limits.
    - Only the scene differs. The heading, the ways in, the list of games, the accessibility and the speed limits are the same in every version, and each one is whole as a still picture.
    - It is made before the game is released and goes public in the pull request that releases it. A beta game's version is never shown and none of its files are public, since they would announce the game. The exception is a released game that the owner has taken back to beta or closed beta (rule 4).
    - The server chooses on every page load, because the first screen is in the HTML, and only among games that every visitor may see. `app/Http/LandingScenes.php` finds them by their files.
    - A link preview of `/` always has the table of the first published game.
    - While no game is published, `/` shows the one scene whose `stills.json` says `"isFallback": true`. Exactly one says so.
    - No file of the start page names a game. A new game adds its files, listed under "Landing page" in `docs/adding-a-game.md`, and changes no page.

## Match rules

The manifest's `rules()` returns the game's `App\Games\Contracts\MatchRules`. The platform never reads or writes a match's `state`; it calls these methods, and a method with nothing to do for a game may do nothing:

- `recordResults(Game $game)`: `game:clean` calls it for every finished match, each in its own transaction, to store the result of every seat that has none yet.
- `playOverdue(Game $game)`: `game:play-overdue` calls it every minute for a room whose turn is overdue (a lost job). The match is partial (`id`, `version`, `deadline_at`, `board_game_key` only) and may be outdated: reload it under lock and check it again before acting.
- `resumeAfterSeatTakeover(Game $game)`: attaching guest games calls it, with the match locked, after a guest seat in a playing match passed to an account.

Turn timing (deadlines, bot turns, the jobs that run them) lives in the module. Seats are platform: `App\Actions\Rooms\RemoveSeat` removes a lobby seat for any game and renumbers the rest 0..n-1. A game's Inertia pages are named `<slug>/pages/...` and live in `resources/js/games/<slug>/pages/`; no platform page may live under `resources/js/pages/*/pages/`. Deploy runs `php artisan games:sync` and `php artisan games:sync --check`, in the order that `docs/adding-a-game.md` gives. The minimal example is `tests/Fixtures/Games/CounterRules.php`.

## Player profile

The profile counts wins, games and points from `game_seats` for every game, and never names a game. A game that shows more implements `App\Games\Contracts\ShowsProfileDetails` on its manifest and draws it in `resources/js/games/<slug>/profile.tsx`. Both are optional. The page is public, so the details hold no names of others, email addresses, game IDs or seat IDs. See [Player profile](../../docs/adding-a-game.md#player-profile).

## Routes

- `routesFile()` returns the absolute path of the module's routes file, and the file exists. Null is for test fixtures only. `routes/web.php` calls `GameRegistry::registerRoutes()`, which loads it inside the `web` middleware group, behind the check that the visitor may see that game. A module adds no check of its own.
- The routes file owns the `games/<slug>` URI prefix and the `<slug>.` name prefix: `Route::prefix('games/<slug>')->name('<slug>.')->group(...)`.
- Every registered game has a front page: GET `games/<slug>`, named `<slug>.show`, without parameters. A game with matches has `<slug>.matches.show`, and a game with rooms has `<slug>.rooms.show`: GET, under `games/<slug>/`, each with exactly one parameter. `GameRegistry::frontPage()` and `GameRegistry::pageFor()` make these addresses.
- Controller-array actions only, so `route:cache` works.
- A 301 redirect from an old address lives with the owner of its target: a redirect to a game page is in the game's routes file.
- `games:sync` rejects a manifest whose routes file does not exist, so a game never loses its routes silently. Run it before `route:cache` on deploy.

## Current exceptions

- **Platform imports are allowlisted for now.** Some platform files still import Destination Göteborg (`app/Games/DestinationGoteborg/`, the reference module). `tests/Feature/Games/ModuleBoundaryTest.php` lists them, each with a one-line reason, and fails on any other platform file under `app`, `bootstrap`, `config`, `routes` or `database` that names `App\Games\DestinationGoteborg`. The allowlist is provisional: removing an entry is always allowed, and adding one needs a reason and reviewer acceptance.
