# Changelog

All notable changes to Four Fevers are listed here. Versions use SemVer `X.Y.Z` (see `.ai/rules/game-modules.md`).

## [1.23.0] - 2027-01-02

### Added

- The player profile shows how the team did: how often each fever was cured and eradicated, the outbreaks, and the matches and wins for each difficulty and role. Matches with people and matches with bots only are shown apart. Matches that were finished before count too, and a match that you left counts as played, not as a win.

## [1.22.1] - 2027-01-02

### Added

- A document about the game for new players, `docs/four-fevers.md` in the module's folder: how to play, and what the bots do. Nothing on screen has changed by it.

## [1.22.0] - 2027-01-02

### Added

- A front page with a picture of the table in the evening, in a wide and a tall shape. From it you can play with bots, create a room or type the code of a room. It names the number of players and shows the version.
- The name, the description and the picture for a shared link.

### Changed

- The front page is always dark, whatever appearance you chose.

## [1.21.0] - 2027-01-02

### Added

- "How to play": a page with the short rules, and a guided match. You play it on the real table with Anna and Erik, both bots. A strip at the top says what to do one step at a time, and a dashed line marks what to press. You move, treat, share a card, draw, see an outbreak and find a cure. Nothing is saved.
- A link to "How to play" on the front page and in the menu of a match, with a way back to the match. From a room, the page warns that the match goes on without you.

## [1.20.0] - 2027-01-01

### Added

- A chain of outbreaks plays one city at a time. Each city gets the number of its outbreak, one piece goes along each link, and a full city that is hit breaks out after that. Each outbreak takes 0.9 seconds, and a chain at most 4.5. The numbers stay until the next move.
- "Show again" plays the chain once more. It stands in the slips of the spread, the epidemic and the loss, and in the sheet of what happened since your last move.
- The log, the slip and the screen reader name the cities that were already full.
- The markers of both tracks move, a cured fever's vial and an eradicated one's cross land, and in an epidemic the used cards go back on the deck.
- A cure turns the pieces pale from the city where it was found and outwards.

### Changed

- The result of a win comes when the board has shown the last cure. After a loss the lamp goes to the city or the deck when the chain is over. Any press or key ends the wait.
- A step that comes by itself waits for the chain, and so does a bot in a room.

## [1.19.0] - 2027-01-01

### Added

- A pawn that moves travels on the map: in a plane for every flight, in a boat on a sea link, and in a helicopter for Airlift and when the Dispatcher moves it to another pawn. Over land it steps. Each vehicle carries the shape and colour of its player.
- The log and the screen reader say "by plane", "by boat" or "by helicopter".

### Changed

- The pieces in the cities change when the pawn has arrived. All of it takes at most 1.2 seconds, and any press or key ends it at once.
- After a short break in the connection the position just shows, without movement.

## [1.18.0] - 2027-01-01

### Added

- Pictures on the cards. From 1435 px wide, a city card in the hand shows the painted map round its city, and an event card its drawing. The used cards on the board have them too.
- A portrait and a symbol for each of the seven roles. The symbol stands in the seats, the status line and the lists, and on a pawn on the map where 14 px of it are free.
- The pawns and the research station drawn beside the names in "Cities" and in the slips that choose them.

### Changed

- The slip of an epidemic is a dark card with a mark for each step.
- On wide screens the turn and the actions lie on one sheet. An action that cannot be used is grey text with its reason, without a box.

## [1.17.0] - 2026-12-31

### Added

- A hard bot. It plans the rest of its turn before each action, and weighs how soon each city can be hit again.
- "Hard" as a bot level in a solo match, and "Add hard bot" in a room. Normal is still chosen from the start.
- A match remembers how many cards an epidemic or a Forecast put on top of the infection deck, as the players can. Bots see that too, but never the order that nobody knows. A match that was saved before has no such memory until its next epidemic.
- `--level=hard` in `four-fevers:simulate`, and the longest turn in processor time in what it prints.

### Changed

- In a room the buttons that add a bot stand below each other on a phone, and in one row on wider screens.

Easy and normal bots choose as before.

## [1.16.1] - 2026-12-31

### Changed

- The manifest says that the game is in beta in a new way. The same players see and play it as before.

## [1.16.0] - 2026-12-31

### Added

- A normal bot. It plays with its team: before each action it tries what it may do and takes what helps the team most.
- The reason for a normal bot's move, in a few words after what it did and in the question it asks you.
- A choice of level in a solo match, with normal chosen from the start.
- Two buttons in a room, "Add easy bot" and "Add normal bot".
- `--level` in `four-fevers:simulate`, and the longest turn in what it prints.

### Changed

- A bot that takes over a seat plays at normal.
- A no, or no answer in time, lasts the whole turn: the bot asks that player nothing more until its next turn. This holds for easy bots too.
- The slip gives the news three lines.

## [1.15.0] - 2026-12-30

### Added

- Rooms. Open one, share its code or link, fill empty seats with easy bots and choose the difficulty, which everyone in the room sees at once. The host starts the match. The limits, the name rules and the answers for a full, started, closed or unknown room are those of Destination Göteborg, and a code from another game is unknown here.
- The pages for rooms. "With bots" and "With friends" stand beside each other where a new match starts. In a room the match difficulty and the players are two groups, one after the other. Everyone sees who comes and goes and what the host changes, and a screen reader says it.
- A match for two to four seats, each in its own browser. It tells whom it waits for and until when, who can play an event, and which seats a bot holds. "Wait" and "Do not play" have an address of their own. So has the order of a Forecast while it is laid, which the others see change.
- "Leave the match" and "Take back my seat". The same link leads back until the match ends. A seat that a bot plays lies flat with a bot sign, and a win does not count for whoever has a bot on their seat at the end. The menu, the notice and the result say so.
- The match page follows the others live, and asks every five seconds when the connection is gone. What you have picked and the focus stay when someone else does something. The time of whoever is waited for shows on their seat and in the slip, by the clock of the server, and your own is read out at 30 and 10 seconds.
- A slip for each thing that the match waits for from someone else, and one with your role when the match begins.

A solo match gets the same data as before.

## [1.14.0] - 2026-12-30

### Added

- What a room needs, on the server. Two to four seats with any mix of people and easy bots, a difficulty that the host chooses, and one clock: 3 minutes for a turn, 60 seconds to answer, discard or order a Forecast, 30 seconds after "Wait" and 20 seconds to press it on a bot's turn. The clock of the turn stands still while the match waits for someone else. Nobody can reach a room yet: the pages come in the next version.
- A bot that takes over. It finishes a turn whose time ran out, and keeps the seat after two in a row or when its player leaves. The seat keeps its role, cards, pawn and stored event, and its player can take it back until the match ends.

### Changed

- "Take back" now also works after another player's yes, and after a card that they discarded because of it. A solo match plays as before, and matches in play load as they are.

## [1.13.0] - 2026-12-30

### Added

- 3D markers and vials on the board. The outbreak marker is a cracked amber block with six sides, and the marker of the infection rate is a green token with a grooved edge. Each fever has a glass bottle that is empty until the fever is cured.

### Changed

- An eradicated fever has a dimmed vial and ✕ in place of its number. The check mark now means cured only, so the two can be told apart without colour.
- Drawn markers and vials stand in the same places while the picture of the objects loads or when it fails, and for a player who asks for more contrast. The rules are the same.

## [1.12.0] - 2026-12-30

### Changed

- A new board, in our own drawing. All land is one blue on a deep sea, with a frame and the title. Each city has a disc in the colour and with the symbol of the fever of its region, and a station or a pawn in a city without pieces stands beside the disc.
- In a window of at least 1143 x 710 pixels the decks, the used cards, both tracks and the four fevers lie on the board, and the players and their cards are counted in the right column. A larger text size needs a larger window. Smaller windows have them beside the map, as before.
- The lamp no longer lights or shades the board. A choice still shades it.
- The words "Stop early and go on to the draw" under the steps are gone. The buttons are the same.

## [1.11.0] - 2026-12-30

### Added

- 3D objects on the map. Fevers, pawns and research stations stand on the board and throw shadows: thorny coal for Ember, sharp crystals for Glass, a rotting growth for Moss and a broken ring for Static. Three of a fever stand on broken or overgrown ground. A cured fever is pale, and Glass, Moss and Static have also come apart. Each pawn has a head of its own: a ball, a three-sided one, a cube or a diamond.
- Movement. New pieces fall onto the map one after another while their shadows grow, and treated pieces shrink away with their shadows. Broken ground goes away when it no longer has three pieces. Play never waits for it. Nothing moves for a player who asks for less movement, or for an action that was taken back.

### Changed

- A city shows up to three pieces one by one, also in the whole map on a tablet. In the whole map on a phone, and in a city with more than it has room for, each fever is one object with its number. A number is never smaller than 12 pixels.
- A press on an object, its number or broken ground now means its city, also when it is far from the dot of the city.
- The cities that you can go to have a ring on the ground, where they had a square line. The ring of the picked city is gold.
- The map is drawn again. The name of each city now stays on the same side of it, at every size and in both languages, and trees and mountains keep clear of the names.
- Flat symbols, pawns and stations stand in the same places while the picture of the objects loads or when it fails, and for a player who asks for more contrast. The rules are the same.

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
