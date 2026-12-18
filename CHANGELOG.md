# Changelog

All notable changes to Game Room are listed here. Versions use four parts: `MAJOR.MINOR.PATCH.MICRO`.

## [0.3.1.0] - 2026-12-18

### Changed

- **Each game now runs its own matches.** Overdue turns, missing results and guest seats taken over at login are now handled by the game a match belongs to, not by code written only for Destination Göteborg. Destination Göteborg plays exactly as before and is now version 1.0.1.
- **A match of a game that is not installed is not found.** Its pages answer 404 instead of an error, and Destination Göteborg's room and match links only open Destination Göteborg matches.
- **The scheduled commands name the matches they skip.** When a match's game is missing or fails, `game:play-overdue` and `game:clean` carry on with the other matches. They then list the skipped matches and exit with an error, so the problem shows up in the scheduler.

### Fixed

- **Logging in keeps every guest game it can.** If one chosen guest game cannot be attached, the others are still attached, and the player gets the usual note about the game that could not be.

## [0.3.0.0] - 2026-12-18

### Added

- **Destination Göteborg is listed in the game catalog.** It now appears as version 1.0.0, for 1 to 5 players, with a short description in English and Swedish. `php artisan games:sync` creates its entry on the first deploy.
- **Every match records its game.** New matches store which game they belong to, and the game version they started with. Matches from before this release count as Destination Göteborg, with no version recorded.

### Changed

- **Destination Göteborg lives in its own module.** Its rules, bots, pages and commands moved into one folder, so a second game can be added beside it. Gameplay is unchanged: a recorded simulation gives the same result before and after the move.
- **Deploys must run more steps.** After this release, deploy with `config:cache`, `route:cache`, `migrate --force`, `games:sync`, then `queue:restart`, so queue workers drop old code.

## [0.2.0.0] - 2026-12-17

### Added

- **Game catalog.** Each game now declares its name, description, version, player counts and beta status in one place, and Game Room keeps a catalog of them. This is the groundwork for adding more games next to Destination Göteborg.
- **`php artisan games:sync`.** Run on every deploy, it brings the catalog in line with the games the app ships. It checks every game first and writes nothing if any is invalid, printing every problem with a fix. Removed games are marked retired, not deleted, and come back if they return. Use `--allow-downgrade` when rolling back to an older game version.

## [0.1.0.0] - 2026-12-17

### Added

- Game Room with its first game, Destination Göteborg: play solo or in rooms with friends.
