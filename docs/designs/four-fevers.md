# Four Fevers: a co-op game for Game Room

Tasks T44 to T77 in [`TODOS.md`](../../TODOS.md). Approach, setting, premises and shared chat approved by the owner 2026-12-26, and the name and real cities the same day. On 2026-12-27 the owner decided that the game follows the printed rulebook they supplied, see [`t44-four-fevers-rules.md`](t44-four-fevers-rules.md).

## What it is

Two to four people, or one person with bots, hold back four diseases on a world map. Everyone wins together or loses together. It plays as the rulebook says: the same actions, numbers, roles, events and Epidemic cards. The name, the city network, every text and all art are our own. No text, picture or board is copied from another game, and no other game is named in the app. The rulebook and photos of its cards are never added to the repository.

## Premises

1. Two to four seats. Any of them may be a bot. Solo is one person with one to three bots.
2. The rulebook's mechanics stay: four diseases, outbreaks, epidemics, an infection deck and a player deck, a fixed number of actions, cures, eradication, and roles with abilities.
3. All hands are open to everyone in the match.
4. Every change to Game Room is an issue of its own and waits for the owner's yes. Those issues have the label `needs-approval`.

## What makes it its own game

The rules are in [`rules.md`](../../app/Games/FourFevers/docs/rules.md), and the table is in [`table-design.md`](../../app/Games/FourFevers/docs/table-design.md).

How it plays is not new. What is ours:

- **The map.** 48 cities and 90 links of our own choice, with Göteborg as the start.
- **The fevers.** Four invented ones, given to the regions at random, so no real place always has the same disease. It only swaps the colours, and every rule works the same.
- **Words and art.** Every card text, picture, pawn and piece.
- **The digital table.** Bots in any seat, planes, boats and helicopters that show how a pawn travels, sound, chat and a guided first match.

## How it fits Game Room

| Part                   | What exists                                                  | What this game does                        |
| ---------------------- | ------------------------------------------------------------ | ------------------------------------------ |
| Module, versions, beta | Manifest, registry, `games:sync`, the beta check on routes   | Uses them unchanged. Closed beta until T77 |
| Engine                 | Destination Göteborg: a position and a move give a new one   | Same pattern, in its own module            |
| Live matches           | `GameChanged` sends a version number, each page fetches news | Same                                       |
| Guests                 | `IdentifyGuest` and seats with a guest hash                  | Same                                       |
| Start page             | One table for each published game, at random (T42)           | Adds its own files. No page changes        |
| Profile                | Wins and games for every game, `ShowsProfileDetails`         | Adds its own part, after T71               |

## Changes to Game Room

All five were approved by the owner 2026-12-26. The decisions are under each task in `TODOS.md`.

| Task | Change                                      | Why                                                                                                                       |
| ---- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| T53  | A rule for shared results                   | A win is `placement` 1. The platform has no rule for a match that everyone loses, and texts such as "2nd place" are wrong |
| T59  | A third bot level, `hard`                   | `App\Enums\BotLevel` had only `easy` and `normal`                                                                         |
| T66  | Sound, with a volume and an off switch      | Section 10 of the design language says "No sound for now"                                                                 |
| T68  | Chat                                        | There is none. The match channel holds only a version number, is public for a released game, and knows no guests          |
| T71  | Split and isolate each game's `profile.tsx` | Every visitor to a profile downloads all of them, and one that fails breaks the page                                      |

T57 also asks a question that may lead to a change: whether rooms stay in each game or move to the platform.

## Approaches considered

- **A. Rules, then a plain board (chosen).** The whole engine with a simulator, then a simple board that can be played, then bots, art, effects, sound, chat and the start page. Low risk. It looks plain for a while.
- **B. The smallest playable slice.** Two diseases, two roles and a small map first. Playable soonest, but the engine, the balance and saved matches are reworked as rules are added.
- **C. Shared platform parts first.** Rooms, bot turns and match flow move out of Destination Göteborg first. Best for a third game, but many platform changes come before anything can be played.

## Order

1. **Decide:** T44, T45.
2. **Playable core:** T46 to T57. At the end, people and bots can play a whole match on a plain board.
3. **Better bots:** T58 to T60.
4. **Look and feel:** T61 to T65.
5. **Sound and chat:** T66 to T69.
6. **Learn, profile, start page, documents, release:** T70 to T77.

T53, T59, T66, T68 and T71 do not depend on the game's art, so they can start at any time.

## Success

- A match of four seats can be played from start to end by any mix of people and bots, signed in or as guests.
- A thousand simulated matches finish without an illegal state, and a team of each bot level wins more often than a team of the level below.
- Every numbered rule is named by at least one test.
- A new player who follows "How to play" finishes a first turn without help.
- The next game can be built from `docs/adding-a-game.md` alone.
