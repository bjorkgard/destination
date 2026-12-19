# Changelog

All notable changes to Destination Göteborg are listed here. Versions use SemVer `X.Y.Z` (see `.ai/rules/game-modules.md`).

## [1.1.0] - 2026-12-19

### Changed

- The game's pages and actions moved to English addresses under `/games/destination-goteborg/` (`how-to-play`, `play`, `rooms`, `matches`, `flights`), loaded from the module's own routes file. Old shared links to players, flights, rooms, matches, the guide and the legal pages redirect for good (301).

## [1.0.1] - 2026-12-18

### Changed

- The platform reaches matches through the game's `MatchRules` (results, overdue turns, guest seats), the bot and deadline jobs live in the module, and the room and match pages answer 404 for a room of any other game. Play is unchanged.

## [1.0.0] - 2026-12-18

### Added

- Destination Göteborg as the first game module of Game Room: claim tram and ferry lines across Göteborg and link the stations on your trips, solo against bots or in rooms with 1 to 5 people. Every match records the game and the version it started with.
