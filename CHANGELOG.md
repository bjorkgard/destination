# Changelog

All notable changes to Game Room are listed here. Versions use four parts: `MAJOR.MINOR.PATCH.MICRO`.

## [0.2.0.0] - 2026-12-17

### Added

- **Game catalog.** Each game now declares its name, description, version, player counts and beta status in one place, and Game Room keeps a catalog of them. This is the groundwork for adding more games next to Destination Göteborg.
- **`php artisan games:sync`.** Run on every deploy, it brings the catalog in line with the games the app ships. It checks every game first and writes nothing if any is invalid, printing every problem with a fix. Removed games are marked retired, not deleted, and come back if they return. Use `--allow-downgrade` when rolling back to an older game version.

## [0.1.0.0] - 2026-12-17

### Added

- Game Room with its first game, Destination Göteborg: play solo or in rooms with friends.
