# Shared wins and losses in the platform

Task T53, issue [#114](https://github.com/bjorkgard/destination/issues/114). Branch `feat/shared-results`. Approved by the owner 2026-12-27.

## ELI5

Some games are played together: everyone wins, or everyone loses. Four Fevers will be the first one here.

Game Room thinks that players are ranked. If a team loses, all of them get place 2. One page would then tell you "Finished, 2nd place", which is nonsense when nobody was first.

A game can now say "in me, the whole team shares the result". Game Room then writes "Finished, won" or "Finished, lost" on that page.

The profile and the lobby already count such matches correctly: they only ask whether you won. We add tests so it stays that way.

Destination Göteborg shows exactly what it shows today. No match, table or saved result changes.

## Before → after

| Where                                                | Before, for a co-op match                      | After                |
| ---------------------------------------------------- | ---------------------------------------------- | -------------------- |
| Attach your guest games, team won                    | "Finished, 1st place"                          | "Finished, won"      |
| Attach your guest games, team lost                   | "Finished, 2nd place"                          | "Finished, lost"     |
| Attach your guest games, you left and a bot finished | "Finished, 1st place" or "Finished, 2nd place" | "Finished"           |
| Profile and lobby                                    | Right already, without a test                  | The same, with tests |
| Destination Göteborg, everywhere                     | "Finished, 2nd place" and so on                | The same             |

## Why it matters

Four Fevers cannot store its first result (T54) until this rule exists. The next co-op game gets it for free.

## What caused this work

You approved T53 on 2026-12-26, as one of five changes to Game Room for Four Fevers. You also decided the shape: a separate, optional contract on the manifest, placement 1 for all on a win, 2 for all on a loss, and no score.

## Big decisions

1. **The contract is an empty interface named `SharesResult`.** Pick: yes. A game adds the name to its manifest and nothing more. The other way is a method that returns true or false, which says the same thing in more code.
2. **A player who left a co-op match sees only "Finished".** Pick: yes. The rule today is that a match you left counts as played, never as won. "Finished, won" would promise a win that the profile then does not count. The other way is to show the team's result.
3. **The words "Against bots" stay for now.** Pick: leave them. In a co-op game the bots are on your team, so "Against bots" on the profile and in the lobby will be wrong for Four Fevers. It is not about ranking, and the task says that Destination Göteborg must look the same. The other way is to say "With bots" for every game now. That is three texts in three files, but it changes what players of Destination Göteborg see. If you leave it, I add a line to T57 in `TODOS.md`, so it is settled before the playable core is done.
4. **Bigger outcome (recommended off): a match history with the people you played with.** A list of matches on the profile: who was in the team, won or lost, and when. People come back for that more than for a win rate. It takes a new page part, a query and a privacy decision about showing the names of others. It would be a task of its own.

## Implementation plan

The platform has one text that ranks a player, on the page where guest games are attached to an account. It needs to know that a game shares its result. The one idea is a marker on the manifest, which the registry can answer a question about. Added: one empty interface, one method of one line, one field to the page and two texts. Nothing can be deleted, no table changes, and no route changes.

### What I checked in the code

Every reader of `placement` and `score` outside Destination Göteborg's own module:

| Reader                                                                                                | For a co-op match                                                                                                               | Change           |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `app/Actions/Players/SummarizeGames.php` (`isWin`, `tally`, `statistics`)                             | Counts placement 1 as a win, any other as none                                                                                  | None, tests only |
| `SummarizeGames::points()`                                                                            | Skips seats without a score, and gives null when none has one, so no points and no chart                                        | None, tests only |
| `resources/js/components/players/points-chart.tsx`, through `placeLabel()`                            | Has the text "2nd", but is drawn only when there is a score                                                                     | None             |
| `app/Http/Controllers/Players/PlayerController.php`, `LobbyController.php`                            | Pass on what `SummarizeGames` counts                                                                                            | None             |
| `app/Http/Controllers/Games/AttachGamesController.php` and `resources/js/pages/auth/attach-games.tsx` | "Finished, 2nd place"                                                                                                           | **Yes**          |
| `app/Console/Commands/CleanGames.php`                                                                 | Looks for finished matches where a seat has no placement and records them again. A loss is 2 and not empty, so it is left alone | None             |

`resources/js/lib/game.ts` and `resources/js/types/game.ts` hold Destination Göteborg's own result texts. A co-op game does not use them.

### Steps

1. **`app/Games/Contracts/SharesResult.php`**, new: an empty interface. Its comment holds the rule: every seat gets placement 1 on a win and 2 on a loss, bots too, and `score` is null.
2. **`app/Games/GameRegistry.php`**: `hasSharedResult(string $key): bool`. It uses the private `classOf()`, which returns null for a game that cannot be read and does not throw. Such a game counts as ranked, as today, so one broken game never breaks the page.
3. **`AttachGamesController::create()`**: for a game with a shared result, send `placement` as null and a new `hasWon` as true or false. `hasWon` is null for a ranked game, a match in progress, a match without a result and a player who left. The page then never gets a place that it could show by mistake.
4. **`attach-games.tsx`**: `gameStatus()` says "Finished, won" or "Finished, lost" when `hasWon` is not null. All else is as before.
5. **`lang/sv.json`**: "Avslutat, vunnet" and "Avslutat, förlorat".
6. **Documents**: the results table in `docs/adding-a-game.md` gets the co-op rule and the contract. The comment on `placement` in `GameSeat` names it. T53 is ticked in `TODOS.md`, and T57 gets the line from decision 3.

No existing manifest changes, so no game gets a new version. The README names published games only, and nothing a player can do today changes, so it stays.

### What can fail

| What                                                     | Then                                                                                                    |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| The game is no longer registered, or its manifest throws | It counts as ranked. The page works, and may show a place                                               |
| A finished match has no result yet                       | "Finished", as today                                                                                    |
| A co-op game stores a score by mistake                   | The profile would show points and "1st". The contract forbids it, and T54 tests what Four Fevers stores |
| A co-op game gives its seats different places            | Each seat gets its own won or lost. The contract forbids it, and T54 tests it                           |

### Tests

A new fixture, `tests/Fixtures/Games/SharedResultGame.php`, is the public counter game with the contract and a key of its own. Its `createFinished()` makes the matches for the three feature tests below: every seat, bots too, gets the same placement (1 or 2), no score and a finish time. The helpers that exist cannot be used, since they give the seats different places and a score. One test checks the stored seats, so that a page test never passes on a match that was in fact ranked.

Written first, and seen to fail where they should:

- `tests/Feature/Games/AttachGuestGamesTest.php`: a co-op win, a loss, a match in progress, a match without a result, and a player who left a winning team. The existing test of Destination Göteborg keeps its places and gets `hasWon` null.
- `tests/Feature/Games/GameRegistryTest.php`: true for a game with the contract, false for one without it, for an unknown key and for a manifest that throws.
- `tests/Feature/Players/ProfileTest.php`: a win, then a loss without a score. Two games, one win, no streak and no points.
- `tests/Feature/LobbyTest.php`: the same two matches give two games and one win.
- `resources/js/pages/auth-pages.test.ts`: the page says "Finished, won", "Finished, lost", "Finished", and "Finished, 2nd place" for a ranked game.

The profile and lobby tests pass at once, since that code is right already. To show that they can fail, I break `isWin()` for a moment and watch them.

Then `vendor/bin/pint --dirty`, PHPStan, the type check, ESLint and the affected tests. The page is looked at in the browser on a computer and at phone width, in English and Swedish.

### Prior art & build-vs-reuse

- **Q1, what exists:** `ShowsProfileDetails` is the same pattern, an optional interface that the platform checks with `instanceof`. `GameRegistry::classOf()` already finds a manifest by its key without throwing.
- **Q2, candidates:** reuse both. No package is relevant for one text and one marker, so none was searched for.
- **Q3, strongest evidence against:** a marker for one text is a lot of ceremony. A look at the stored places cannot replace it, because everyone sharing place 1 is also a draw in a ranked game.
- **Q4, what research changed:** nothing. The owner had decided the shape, and the code supports it.
- **Q5, where it stopped:** one pass through this repository, with no outside sources.

### Alternatives

- **A column on `board_games`, filled by `games:sync`.** Lets the database answer, but needs a migration and a deploy step for something the manifest already knows.
- **A method on `GameManifest`.** Every existing manifest and fixture would have to change. You decided against it.
- **Work it out from the places in the match.** All 1 could be a draw in a ranked game, so it would guess wrong.
- **A column for the outcome on `game_seats`.** Clearer than place 2 for everyone, but it is a second truth beside `placement`, and every reader would need both.

### Trade-offs

- "2 for everyone" is a convention. Someone who reads the table without the contract can take it for a shared second place.
- The platform does not check that a co-op game follows the rule. Each game tests its own results.

### What can't be undone

Nothing: no stored data, route or public page changes, and no game uses the contract yet. Once Four Fevers has stored matches, changing what 1 and 2 mean would need those rows to be rewritten.

### What's still uncertain

- Whether "Avslutat, vunnet" and "Avslutat, förlorat" are the words you want in Swedish.
- How Four Fevers treats a player who comes back after a bot held the seat. T57 settles it, and only `left_early` matters here.

## Review record

- F1: fixed: the fixture makes matches where every seat has the same placement and no score, and a test checks the stored seats.
