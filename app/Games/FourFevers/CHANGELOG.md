# Changelog

All notable changes to Four Fevers are listed here. Versions use SemVer `X.Y.Z` (see `.ai/rules/game-modules.md`).

## [1.10.0] - 2026-12-29

### Added

- A drawn world map. The board has coasts, islands, mountains, woods, deserts, ice, waves and ships, in our own drawing round the cities of the game. The land of each region has the tint of the fever that it has in this match, also under the drawing. Land routes stay on land and sea routes cross open water. The coasts show in flat colour until the picture has come, or when it fails. The rules are the same.

## [1.9.0] - 2026-12-29

### Added

- The turn checklist. Beta testers now see the actions taken this turn as a numbered list, and can press "Take back" to undo the last one, again and again, until the cards are drawn. An event card closes what came before it. Every player's sheet says what each role does, the roles that nobody has too, and the cities that the Quarantine Specialist protects can be shown on the map. A question says what happens if you say yes, a slip says that the match waits for you, and the discard slip names the cards that you throw away.

### Fixed

- Stopping early no longer fills all the rings.

## [1.8.0] - 2026-12-29

### Added

- The board. Beta testers can now play a whole solo match on the page: the map with its cities, fevers, pawns and stations, the players and their cards, the tracks and the decks. Every action and every event can be played, and questions can be answered. The match goes on by itself after each step, and stops when you hold an event that fits or when you must choose. It ends with a result: won or lost, turns, outbreaks and player cards left. Everything works with the keyboard and with large text, and changes are read out to screen readers. Rooms with friends, undo and sounds are not there yet.

## [1.7.0] - 2026-12-28

### Added

- A solo match on the server. Beta testers can start a match with one to three bots on `/games/four-fevers/play`, with the bot level and the match difficulty as two choices. The match is saved after every move and can be resumed from the lobby. In the turn of a bot it stops before each step while you hold an event that fits. A trade that you decline is not asked for again until the position has changed. The result counts in the profile. There is no board yet, only a page that says how the match stands.

### Changed

- The fevers that can be treated in a city are always listed in the same order. The easy bot can therefore choose otherwise with the same seed, and two numbers in `docs/simulation.md` are new.

## [1.6.0] - 2026-12-28

### Added

- An easy bot that can hold any seat and any role. It treats sick cities and finds a cure when it can, and it sees only what a player at the table sees. A command lets teams of it play whole matches, checks every position against the rules and prints how the matches went. The results are in `docs/simulation.md`. The game still cannot be played.

## [1.5.0] - 2026-12-28

### Added

- The rules engine knows the seven roles and the five events. Each role changes what its player may do, and an event can be played on anyone's turn in every pause that allows it. A player is asked before another moves their pawn. The game still cannot be played.

## [1.4.0] - 2026-12-28

### Added

- The rules engine lets the team fight back: treating, building research stations, sharing a card with a player who agrees, finding cures and eradicating fevers. The fourth cure wins the match, and a position can be saved as plain data and read back. The game still cannot be played.

## [1.3.0] - 2026-12-27

### Added

- The rules engine carries out the rest of a turn: drawing two cards, epidemics, the hand limit of 7, the infection step and chains of outbreaks. The team can now lose, by the 8th outbreak, a missing piece or too few cards to draw. The game still cannot be played.

## [1.2.0] - 2026-12-27

### Added

- The rules engine can set up a match and take turns: up to four actions, with drive or ferry, direct flight, charter flight and shuttle flight. The game still cannot be played.

## [1.1.0] - 2026-12-27

### Added

- The city network as checked data: 48 cities and 90 links in `resources/games/four-fevers/map.json`, and the classes that read it.

## [1.0.0] - 2026-12-27

### Added

- The front page.
- The rules and the table design, in `docs/`.
