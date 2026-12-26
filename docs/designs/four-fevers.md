# Four Fevers: a co-op game for Game Room

Tasks T44 to T77 in [`TODOS.md`](../../TODOS.md). Approach, setting, premises and shared chat approved by the owner 2026-12-26, and the name, real cities, seven roles and win rates the same day.

## What it is

Two to four people, or one person with bots, hold back four diseases on a world map. Everyone wins together or loses together. It uses the well-known mechanics of the co-op outbreak genre and is an original game: its own name, city network, roles, numbers, card text, rulebook and art. Nothing is copied from another game's board, cards, role texts or rulebook, and no other game is named in the app.

## Premises

1. Two to four seats. Any of them may be a bot. Solo is one person with one to three bots.
2. The genre's mechanics stay: four diseases, outbreaks, epidemics, an infection deck and a player deck, a fixed number of actions, cures, eradication, and roles with abilities.
3. All hands are open to everyone in the match.
4. Every change to Game Room is an issue of its own and waits for the owner's yes. Those issues have the label `needs-approval`.

## What makes it its own game

The rules are in [`four-fevers-rules.md`](four-fevers-rules.md).

- **Land, sea and air play differently.** Land is one step, a boat follows up to two sea links, and a plane goes from any airfield to a region whose card you give up.
- **Cures need field work and research.** Treating a city gives samples, and a cure takes samples and cards.
- **Each fever gets its home region at random**, so matches differ and no real place always has the same disease.
- **Seven roles of our own**, such as a Rescue Pilot who lifts others by helicopter and a Community Organiser who places guards.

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
| T59  | A third bot level, `hard`                   | `App\Enums\BotLevel` has only `easy` and `normal`                                                                         |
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
- A thousand simulated matches finish without an illegal state, and the win rate of each bot level is inside the band that T44 sets.
- A new player who follows "How to play" finishes a first turn without help.
- The next game can be built from `docs/adding-a-game.md` alone.
