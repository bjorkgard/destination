# Closed beta: a game stage that only admins see

## ELI5

Today a game is either in beta or open to everyone. A beta game is seen by every player who has been given beta access.
This adds a third stage, closed beta, that only admins can open. For everyone else, testers included, the game is in no
list, and its pages, rooms, matches and shared flights answer "not found".
Destination Göteborg then moves from beta to closed beta. Four Fevers stays in beta, so testers keep it.
A game's stage is still one line in its code, and changes when the site is deployed.
In the lobby, an admin sees "Closed beta" on the game instead of "Beta".
Testers with an unfinished Destination match cannot get back to it, so check for running matches before the deploy.
The first page still shows Destination's table, and the credits page still names it, as they do today.

## Before → after

| Who                                | Destination today | Destination after | Four Fevers, before and after |
| ---------------------------------- | ----------------- | ----------------- | ----------------------------- |
| Guest, or player without access    | Hidden            | Hidden            | Hidden                        |
| Player with beta access, not admin | Plays it          | **Hidden**        | Plays it                      |
| Admin without beta access          | Hidden            | **Plays it**      | Hidden                        |
| Admin with beta access             | Plays it          | Plays it          | Plays it                      |

## Why it matters

A game that is being rebuilt can be on the live site without testers seeing it half done, while they go on testing another game.

## What caused this work

The owner asked for it on 2026-12-31: "I want to add a new state on a game 'closed beta'. Games that is closed beta should
only admin see. Then set Destination to Closed beta."

## Big decisions

1. **What lets you in is the admin role alone.** Pick: yes. An admin needs no beta access for a closed beta game, and beta access never opens one.
2. **Beta works as today.** Pick: yes. An admin without beta access still does not see beta games, and can turn it on for themselves on `/admin/users`.
3. **Testers lose Destination at once, also in the middle of a match.** Pick: yes, it is what was asked. First count the running matches with the command under "Deploy", and let the players finish if there are any:
    - In a room, a bot takes over after two missed turns and plays to the end. The tester's result then says that they left early, which takes away a win and can end a winning streak. Opening the game again does not change that.
    - A match against bots only waits. After 7 days without a move, the cleanup that already runs deletes it.
4. **The README keeps its Destination text, with the note changed.** Pick: yes. The project rules allow it for a released game that the owner took back.
5. **A tester cannot remove their own shared flight link while the game is closed (recommended: leave it so).** Only admins can open the link meanwhile, but a preview picture made while the game was public stays public. The other reader wants a way to remove links in the account settings. That is a new page part, route and tests, and the same gap exists today for anyone without beta access.
6. **Bigger outcome (recommended off): change a game's stage with a switch on the admin page, without a deploy.** It takes a stored stage that wins over the code, a log of who changed it, and new answers for public files, which are fixed when the site is built.

## Implementation plan

A manifest answers `isBeta()` with yes or no, so there is no room for a third stage. The one idea: replace it with
`stage()`, which returns one of three values, and let the one place that decides visibility read it. Everything else
(routes, lobby, rooms, matches, chat, channels, avatars, profile, shared flights) already asks that place,
`GameRegistry::visibleKeys()`, so it follows without a change. One small enum is added. `isBeta()` goes away.

### Files and steps

1. `app/Enums/GameStage.php`, new: `ClosedBeta = 'closed-beta'`, `Beta = 'beta'`, `Released = 'released'`.
2. `app/Games/Contracts/GameManifest.php`: `stage(): GameStage` replaces `isBeta(): bool`.
3. `app/Games/GameRegistry.php`, `visibleKeys()`: a `match` without a default. Released: everyone. Beta: `has_beta_access`. ClosedBeta: `role === Role::Admin`. Comments and the log text that say "beta flag" say "stage".
4. `app/Games/DestinationGoteborg/DestinationGoteborg.php`: `GameStage::ClosedBeta`, version 1.19.0 and changelog.
5. `app/Games/FourFevers/FourFevers.php`: `GameStage::Beta`, version 1.16.1 and changelog, because every change to a module bumps it.
6. `app/Console/Commands/SyncGames.php`: `is_beta` is stored as "not released". The column and the table stay as they are, so there is no migration.
7. Lobby: `LobbyController` sends `stage` from the manifest instead of `isBeta` from the row, so the label can never disagree with the access. `resources/js/types/lobby.ts`, `components/lobby/game-box.tsx` and `pages/dev/lobby.tsx` follow. New text "Closed beta", in Swedish "Sluten beta", in `lang/sv.json`. It names no game.
8. Documents: `.ai/rules/game-modules.md` (rules 2 and 4), `.ai/rules/documentation.md`, `.ai/rules/avatars.md`, `docs/adding-a-game.md`, `README.md` (the note, "What you can do today", and "Run it yourself", where beta access is no longer needed for Destination), and `TODOS.md` (T35, and Four Fevers is in "beta", not "closed beta"). Old plans and changelogs are not rewritten.
9. `php artisan wayfinder:generate` is not needed: no route changes. Run `graphify update .` and Pint.

### Day one

| Action                              | Frequency | Source              | Feature            | Route                         | First build | Check                                        |
| ----------------------------------- | --------- | ------------------- | ------------------ | ----------------------------- | ----------- | -------------------------------------------- |
| Open Destination as an admin        | Daily     | The owner's request | Admin role lets in | `/games/destination-goteborg` | This one    | The front page opens without beta access     |
| See which stage a game is in        | Daily     | The owner's request | Lobby label        | `/lobby`                      | This one    | "Closed beta" on Destination                 |
| Check that a tester does not see it | Once      | The owner's request | Hidden game        | `/lobby`                      | This one    | A tester sees Four Fevers and no Destination |

### Deploy

1. On the live server, count the running Destination matches that somebody who is not an admin sits in. It only reads:

    ```bash
    php artisan tinker --execute 'echo App\Models\Game::query()->where("board_game_key", "destination-goteborg")->where("status", "playing")->whereHas("seats", fn ($seats) => $seats->whereNull("left_at")->whereHas("user", fn ($user) => $user->where("role", "player")))->count();'
    ```

2. When it says 0, or the owner accepts what happens to those matches, deploy as usual. `games:sync` writes the new versions.

### What can fail

| Failure                                              | What happens                                                                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A manifest cannot be read                            | Hidden from everyone, as today                                                                                       |
| Two manifests hold the same key, in different stages | Only those whom both allow see it, as today                                                                          |
| An admin loses the role                              | The game is gone on their next request, as when a tester loses access today                                          |
| An admin invites a friend to a closed beta room      | The friend gets 404 unless they are an admin. Matches with others wait for beta or release                           |
| A tester chose one of Destination's two avatars      | Others see their first letter. They still see the picture in their own menu, as when beta access is taken away today |
| A tester has a match page open during the deploy     | Their next move answers 404. The open connection gives version numbers only, until closed                            |

### Tests

- `BoardGameVisibilityTest`: a guest, a player, a tester, an admin and an admin with beta access, against all three stages. Also two manifests with one key, one in beta and one in closed beta: only an admin with beta access sees it.
- `DestinationGoteborg/BetaTest`: with the real manifest, a tester gets 404 on the front page, flight, room and match, also in their own seat, and the game is not in their lobby. An admin gets the front page.
- `MatchChannelTest`: a tester in their own seat is refused the channel of a closed beta match, and an admin in theirs is let in.
- `LobbyTest`: the lobby tells an admin that the game is in closed beta, and still says beta for a beta game.
- `SyncGamesTest`: a closed beta game is stored as `is_beta` true.
- `AvatarArtTest`, `LidPictureTest`, `LandingArtTest`: "no public files" holds for beta and closed beta alike.
- The fixtures and tests that say `isBeta` follow the new method. No test is removed.
- Run: the full Pest suite, `npm` type check, lint and tests, `games:sync --check` after a sync, and `games:check-versions`. Look at the lobby label at 375 and 1440 px in both languages.

### Alternatives

- **An extra marker or a second yes/no question beside `isBeta()`.** Fewer lines changed, and Four Fevers would not be touched. Rejected: two flags can contradict each other, and a forgotten one could open the game to everyone.
- **Take beta access away from every tester.** No code. Rejected: they would lose Four Fevers too, and it is not a stage of a game.
- **Beta access per game and player.** Rejected: more than was asked, with a new table and admin page.
- **Store the stage in `board_games`.** Rejected: only the lobby label would read it, and the manifest already says it.

### Trade-offs

- About ten test fixtures and the guide change with the contract, for a rule that is one line.
- `board_games.is_beta` is then read by `games:sync --check` only. It can be dropped later.
- Admins can only play Destination against bots or with other admins.

### What can't be undone

Access gets narrower, so nothing private is exposed. Two things stay done after a revert. A tester locked out of a running
room is recorded as having left early, without a win. Testers' matches against bots that nobody has touched for 7 days are
deleted by the existing cleanup, and rooms not started within 2 hours too. Matches that were finished before are kept, and
show again when the stage changes back.

### What's still uncertain

- How many testers are in a running Destination match on the live site. The live database was not read; the deploy step counts them.

### Prior art & build-vs-reuse

- **Q1:** The repo has the whole check already: manifest, `GameRegistry::visibleKeys()`, the policy, the route middleware and the `admin` role. Nothing outside was searched.
- **Q2:** Reuse all of it. Skip a feature-flag package such as Laravel Pennant: a new dependency for one line of logic.
- **Q3:** Strongest evidence against: the marker alternative changes fewer files.
- **Q4:** Nothing was changed by outside research. External decision shifts: 0.
- **Q5:** One pass, no external calls. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because the rule is internal and has one home.

## Review record

- F1: fixed: the plan now tells rooms from matches against bots, says that a lost win stays lost, and counts running matches before the deploy.
- F2: kept: only admins can open such a link while the game is closed, the same gap exists today for players without beta access, and removing links from the settings is a feature of its own. It is choice 5.
- F3: fixed: the ELI5 now says that the first page keeps Destination's table and the credits page its name, which the project rules allow. The art tests stay, because they already treat Destination as released.
- F4: kept: the player picked the picture themselves and only they see it there, so nothing is revealed. The plan's table said it wrong and is corrected.
