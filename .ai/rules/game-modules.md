# Game modules, versions and beta access

Globs: `app/Games/**`, `resources/js/games/**`, `resources/games/**`, `database/**`, `routes/**`

Game Room hosts many board games. Adding a game must be a self-contained, repeatable task.

## Rules

1. **One game, one module.** Platform code never imports from a game module. A game module may use platform code. All code for a game lives in its own folders, named by its slug:
    - `app/Games/<StudlyName>/` (manifest, rules engine, actions, bots, controllers, routes file)
    - `resources/js/games/<slug>/` (pages, components, art)
    - `resources/games/<slug>/` (maps, data files)
    - `tests/Feature/Games/<StudlyName>/` and `tests/Unit/Games/<StudlyName>/`
2. **Every game has a manifest** that implements the platform's game-manifest contract: key, slug, name, short description (one sentence, translated), version, beta flag, min/max players, the avatars it contributes, and its routes file. The manifest is the source of truth. The sync command creates or updates it in the `board_games` table, which adds `created_at` and `updated_at`. To add a game:
    - Write the manifest class (reference: `tests/Fixtures/Games/ExampleGame.php`).
    - Add its class to `manifests` in `config/games.php`.
    - Add the English description to `lang/sv.json` with its Swedish translation. Changing the English description changes that key.
    - Run `php artisan games:sync`.
3. **Versions are SemVer `X.Y.Z`.** Any pull request that changes a game module bumps that game's manifest version and records the change in the game's `CHANGELOG.md` in its module folder:
    - `X` major: rules change, saved games or stats are no longer comparable, or a full redesign.
    - `Y` minor: new feature or visible design change that keeps the rules.
    - `Z` patch: bug fix, balance tweak, copy fix.
4. **Beta is enforced on the server.** A beta game is visible and playable only to signed-in users with beta access. Every route, query, broadcast channel, room join code and share link of a beta game checks this through the board-game policy and answers 404 to everyone else. Hiding it in the UI is not enough. Each game's tests cover a guest and a signed-in user without beta access.
5. **Games are stored by key.** A played match (`games` table) stores the `board_game_key` it belongs to. Stats are computed per game key. A game key never changes once synced. A rename needs its own migration of matches, stats and avatar references. A game slug never changes once synced.
6. Follow `docs/adding-a-game.md` when adding a game. Update that guide when the process changes. The guide lands in T10.

## Current exceptions

- **Platform imports are allowlisted for now.** Some platform files still import Destination Göteborg (`app/Games/DestinationGoteborg/`, the reference module). `tests/Feature/Games/ModuleBoundaryTest.php` lists them, each with a one-line reason, and fails on any other platform file under `app`, `bootstrap`, `config`, `routes` or `database` that names `App\Games\DestinationGoteborg`. The allowlist is provisional: removing an entry is always allowed, and adding one needs a reason and reviewer acceptance.
- **One game until T37.** T37 ([#46](https://github.com/bjorkgard/destination/issues/46), decouple the platform from Destination Göteborg) must land before a second game is registered. Until then, the same test file fails when `config/games.php` registers more than one game that is not beta.
