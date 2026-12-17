# Game modules, versions and beta access

Globs: `app/Games/**`, `resources/js/games/**`, `resources/games/**`, `database/**`, `routes/**`

Game Room hosts many board games. Adding a game must be a self-contained, repeatable task.

## Rules

1. **One game, one module.** Platform code never imports from a game module. A game module may use platform code. All code for a game lives in its own folders, named by its slug:
    - `app/Games/<StudlyName>/` (manifest, rules engine, actions, bots, controllers, routes file)
    - `resources/js/games/<slug>/` (pages, components, art)
    - `resources/games/<slug>/` (maps, data files)
    - `tests/Feature/Games/<StudlyName>/` and `tests/Unit/Games/<StudlyName>/`
2. **Every game has a manifest** that implements the platform's game-manifest contract: key, slug, name, short description (one sentence, translated), version, beta flag, min/max players, the avatars it contributes, and its routes file. The manifest is the source of truth. The sync command upserts it into the `board_games` table, which adds `created_at` and `updated_at`.
3. **Versions are SemVer `X.Y.Z`.** Any pull request that changes a game module bumps that game's manifest version and records the change in the game's `CHANGELOG.md` in its module folder:
    - `X` major: rules change, saved games or stats are no longer comparable, or a full redesign.
    - `Y` minor: new feature or visible design change that keeps the rules.
    - `Z` patch: bug fix, balance tweak, copy fix.
4. **Beta is enforced on the server.** A beta game is visible and playable only to signed-in users with beta access. Every route, query, broadcast channel, room join code and share link of a beta game checks this through the board-game policy and answers 404 to everyone else. Hiding it in the UI is not enough. Each game's tests cover a guest and a signed-in user without beta access.
5. **Games are stored by key.** A played match (`games` table) stores the `board_game_key` it belongs to. Stats are computed per game key.
6. Follow `docs/adding-a-game.md` when adding a game. Update that guide when the process changes.
