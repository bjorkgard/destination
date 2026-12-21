# Changelog

All notable changes to Destination Göteborg are listed here. Versions use SemVer `X.Y.Z` (see `.ai/rules/game-modules.md`).

## [1.1.1] - 2026-12-19

### Changed

- The `map:stills` command moved into the module (`App\Games\DestinationGoteborg\Console\RenderCityStills`); its name and output are unchanged.
- The `map:stills` tests moved into the module's test folders (`tests/Feature/Games/DestinationGoteborg/`, `tests/Unit/Games/DestinationGoteborg/`), so a change to them counts toward the game's version.
- `RoomController` answers a throttled room page through the platform's `AnswersLimitedVisits` interface. The limited-room page is unchanged; any other throttled room action gets the usual 429.
- The manifest declares `resources/maps/goteborg.json` as a versioned path, so a change to the map's trip points and routes bumps the game's version.

## [1.1.0] - 2026-12-19

### Changed

- The game's pages and actions moved to English addresses under `/games/destination-goteborg/` (`how-to-play`, `play`, `rooms`, `matches`, `flights`), loaded from the module's own routes file. Old shared links to players, flights, rooms, matches, the guide and the legal pages redirect for good (301).

## [1.0.1] - 2026-12-18

### Changed

- The platform reaches matches through the game's `MatchRules` (results, overdue turns, guest seats), the bot and deadline jobs live in the module, and the room and match pages answer 404 for a room of any other game. Play is unchanged.

## [1.0.0] - 2026-12-18

### Added

- Destination Göteborg as the first game module of Game Room: claim tram and ferry lines across Göteborg and link the stations on your trips, solo against bots or in rooms with 1 to 5 people. Every match records the game and the version it started with.
