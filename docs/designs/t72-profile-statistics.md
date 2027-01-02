# Four Fevers on the player profile

Task T72 in `TODOS.md`, issue [#133](https://github.com/bjorkgard/destination/issues/133). Branch `feat/four-fevers-profile`.

## ELI5

Today the profile counts your matches of Four Fevers, your wins and your win rate, and nothing more.
After this it also shows how the team did against each of the four fevers: how many times it was cured, and how many times it was wiped out completely.
It shows how many outbreaks there were, which difficulties you have played and won, and which roles you have had.
Everything is counted from matches that are already saved, so the matches you have finished before today count from the first day.
If you let a bot take over and never came back, the match counts as played but not as a win, as it does today.
A guest who makes an account and brings the matches along gets these numbers too.
Nobody else's name is shown.
Only people who may see Four Fevers see this part, as today.

## Before → after

|                                 | Before                   | After                                                        |
| ------------------------------- | ------------------------ | ------------------------------------------------------------ |
| Matches, wins, win rate, streak | Shown                    | The same                                                     |
| The four fevers                 | Nothing                  | Each with its shape, times cured and times eradicated        |
| Outbreaks                       | Nothing                  | The total over the matches                                   |
| Difficulty                      | Nothing                  | Matches and wins for each difficulty played                  |
| Roles                           | Nothing                  | Matches and wins for each role played, the most played first |
| A player who never played it    | Not on the profile       | The same                                                     |
| A viewer without beta access    | Sees nothing of the game | The same                                                     |

## Why it matters

Four Fevers has no points, so its page on the profile is almost empty today. These numbers are what a player can come back to. T75, the guide for the next game, and T77, the release, build on it.

## What caused this work

T53 and T54 store won or lost for every seat, and T71 lets each game load its own part of the profile. Four Fevers does not have such a part yet.

## Big decisions

1. **Where do the numbers come from? This differs from the task.** `TODOS.md` asks for a table of the game's own that is filled when a match ends. Pick: no table. Count from the finished match itself. Its saved position already has the difficulty, every role, the cures, the pieces left on the board and the outbreaks, and finished matches are never deleted.
    - A table would be a second copy of the same facts. It needs a migration, a job to fill in the old matches, and a way to catch matches that end during a deploy: the migration runs while the old code still serves players, and a match that ends then would never get its row.
    - The cost is that a profile reads each match. Measured on this computer with copies of the one finished match in the local database (2.4 kB): 500 matches take 24 ms and 2.5 MB of memory to read into positions, 2,000 take 69 ms and 5,000 take 165 ms. The time of the database query is not in that, and the server in production may be slower. If it is ever too slow, a table can be filled from the same matches then.
    - The other way is the table, as the task says. It reads less for each profile, at the price above. It is built as a row for each match, written in `RecordResults`, and a command that can be run again and fills only the gaps, run once the old code has stopped.
2. **Does a match that you left count?** Pick: yes, in every number except wins. That is the rule of the platform and of Destination Göteborg, and the page already says "counts as played, not as a win". The cures in it are the team's, also those that came after you left. The other way is to leave such matches out of the fevers and outbreaks. Then the numbers on the page no longer add up to the number of matches.
3. **One small change to Game Room that nobody sees.** Pick: the rule for "won" moves from a private method in `SummarizeGames` to `GameSeat::hasWon()`, so that the platform and the game cannot come to disagree. The other way is a copy of the line in the game.
4. **Extras (recommended off):** a mark on the game's small lid in place of the letter F, and "New game" in the header in place of "Play". Destination Göteborg has both. The task does not ask for them.

Bigger outcome (recommended off): a list of past matches with the people you played with, each opening its final board. People return for that more than for totals. It needs a page part of its own and a decision about showing other people's names, so it is a task of its own, as noted in T53.

## Implementation plan

The problem: the profile knows only won or lost for Four Fevers. The one idea: read the final position of each finished match, which is already stored, and sum it up when the profile is opened. The parts added are one action on the server and one `profile.tsx`. No table, migration, backfill or route is added. Nothing is deleted except the private method `isWin()`, which moves.

### Files

| File                                                                                               | Change                                               |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `app/Games/FourFevers/Actions/SummarizeProfile.php`                                                | New. Sums up the seats                               |
| `app/Games/FourFevers/FourFevers.php`                                                              | Implements `ShowsProfileDetails`; next minor version |
| `app/Models/GameSeat.php`                                                                          | `hasWon()`                                           |
| `app/Actions/Players/SummarizeGames.php`                                                           | Uses `hasWon()`; `isWin()` goes                      |
| `resources/js/games/four-fevers/profile.tsx`                                                       | New. Exports `Details`                               |
| `lang/sv.json`                                                                                     | The new texts                                        |
| `tests/Feature/Games/FourFevers/ProfileTest.php`, `resources/js/games/four-fevers/profile.test.ts` | New                                                  |
| `docs/adding-a-game.md`, `TODOS.md`, both changelogs, `VERSION`                                    | See step 5                                           |

### Steps

1. **`GameSeat::hasWon()`**: `placement === 1 && ! left_early`. `SummarizeGames` calls it in the tally, the streak and the points.
2. **`SummarizeProfile::handle(Collection $seats)`**:
    - Reads `id` and `state` of the matches of these seats in one query, and turns each into a position with `MatchState::of()`. That reader already has to open every old match, since a finished match can still be opened, and tests hold it to files saved by 1.7.0 and 1.12.0.
    - Splits on `people > 0`, as the platform does, and returns the same shape for `people` and `bots`:

        ```
        fevers:       list of {fever, cured, eradicated}, always all four in the order of the enum
        outbreaks:    int
        difficulties: list of {difficulty, games, wins}, only those played, easiest first
        roles:        list of {role, games, wins}, only those played, most games first, ties in the order of the enum
        ```

    - Cured is `isCured()`. Eradicated is `isEradicated()`, which stays true to the end of a match because no piece of an eradicated fever is placed again. An eradicated fever counts as cured too.
    - The role is that of the player's own seat, `position->seats[$seat->seat]`. Nothing about other seats is returned: no name, role, match ID or seat ID.
3. **The manifest** implements `ShowsProfileDetails` and hands the seats to the action.
4. **`profile.tsx`**, `Details` only, for the split that is shown. It uses `ProfilePart`, `FeverShape`, `RoleSymbol`, and the names in `lib/names.ts`.
    - **Fevers.** A dark panel, `.four-fevers` on the felt colour, since the four colours are made for a dark ground and cannot be read on white paper. Four places in a row, two by two on a phone. Each has the large shape in its colour, the name, "Cured 5 times" and, when it is more than none, "Eradicated 1 time". A fever that was never cured says "Not cured yet" and its shape is dimmed. So a player with only losses sees what is left to do, not a row of zeros.
    - **Outbreaks.** One line under the panel: "14 outbreaks in 5 games".
    - **Difficulty and roles.** Two lists side by side from 768 px, under each other below that. Each row is at least 44 px high: the symbol for a role, the name, and to the right "3 games, 2 wins". Long names wrap.
    - Words carry everything and the symbols are hidden from screen readers. Nothing moves, so reduced motion needs nothing. In forced colours the shapes follow the text colour.
    - Empty: the page shows the part only for a game with a finished match, and always a split that has one, so there is no empty state. Loading and failure are the platform's from T71: "Statistics could not be loaded", with a button to try again.
5. **Documents.** `docs/adding-a-game.md`: what a game shows comes from its own saved matches when they hold it, or else from the game's own tables. `TODOS.md`: tick T72, and correct its line about the table, which your yes to decision 1 changes. A minor version of Four Fevers with its changelog, and the version and changelog of Game Room, which does not name the game. The README is not touched, since the game is beta. Look at the pictures in the game's document (T76) and change them only if one shows the profile.
6. Run Pint, the type check, the affected tests and `graphify update .`. Look at the page at 375, 768 and 1440 px, in light and dark, in Swedish and English.

The worktree has no `vendor` or `node_modules` yet, so the build starts with `composer install` and `npm ci`. T74 and T76 also change the version of Four Fevers. Whichever is merged later takes in `main` and the next number.

### Day one

What a beta player does with it, from the first version on. All of it is in this pull request.

| Action                                              | How often     | Source                                     | Feature                  | Route                | First build       | Check                            |
| --------------------------------------------------- | ------------- | ------------------------------------------ | ------------------------ | -------------------- | ----------------- | -------------------------------- |
| See how the team did against each fever             | After a match | T72: "cures, eradicated diseases"          | The dark panel           | `profile`            | This pull request | `ProfileTest`, `profile.test.ts` |
| See the outbreaks                                   | After a match | T72: "outbreaks"                           | The line under the panel | `profile`            | This pull request | The same                         |
| See which difficulties and roles are played and won | Now and then  | T72: "the difficulty and the roles played" | The two lists            | `profile`            | This pull request | The same                         |
| Look at a friend's public profile                   | Now and then  | T72: "The page is public"                  | The same part            | `players.show`       | This pull request | `ProfileTest`                    |
| Bring matches from before the account               | Once          | T72: "a guest who later makes an account"  | The same part            | `attach-games.store` | This pull request | `ProfileTest`                    |

### What can fail

| What                                                     | What happens                                                                                                                 |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| One saved match cannot be read                           | The platform reports the error, and the page says "Statistics could not be loaded" in this part. The rest of the page stands |
| A later version of the game changes how a match is saved | The tests on saved files fail before it is merged, as today                                                                  |
| A match ends while the page is opened                    | It is counted or not. The next visit is right                                                                                |
| The player's account is deleted                          | The platform already unlinks the seats, and nothing else is stored                                                           |

### Tests

`ProfileTest.php` in the module, through the real page:

- A win and a loss, set up as in `MatchResultsTest`: cures, one eradicated fever, outbreaks, difficulty, and games and wins for the role. A loss counts its cures and no win.
- A match that was left early in a room counts its role and difficulty as played, without a win, and its cures.
- A match with another person and one with bots only are not mixed.
- A guest finishes a match, makes an account and attaches it: the numbers are there.
- A player who never played it: `?game=four-fevers` shows no part of the game. So does the profile of a tester for a viewer without beta access.
- The details hold no name of another player, match ID or seat ID.
- The saved file from 1.12.0, marked as finished, is summed up without an error.
- Ten matches take as many queries as one.

`profile.test.ts`: the texts for one and several, "Not cured yet", no line about eradication at none, and the split that is chosen. The platform's tests in `tests/Feature/Players/ProfileTest.php` and the lobby's pass unchanged, which shows that step 1 changed nothing.

### Prior art & build-vs-reuse

- **Q1, what exists:** all of it is in this repository. `ShowsProfileDetails` and `GamePartProps` are the way in, `SummarizeProfile` in Destination Göteborg is the pattern, `MatchState::of()` reads the matches, and the shapes and names of fevers and roles are drawn and translated. Nothing outside was searched: these are sums of this game's own data.
- **Q2, reuse or build:** reuse the contract, the reader, the shapes, the names and `ProfilePart`. Build only the sums and the layout.
- **Q3, the strongest evidence against:** `docs/adding-a-game.md` and the task both say that a game's extra numbers live in its own tables. That was written before T54 settled what a finished match keeps.
- **Q4, what the research changed:**

    | Decision                           | Changed (yes/no) | Origin                   | Note                                                                                 |
    | ---------------------------------- | ---------------- | ------------------------ | ------------------------------------------------------------------------------------ |
    | No table                           | yes              | internal peer/code audit | The saved position has every number, and `game:clean` never deletes a finished match |
    | The rule for a match that was left | no               | internal peer/code audit | Unchanged (justified): the platform has the rule and the text                        |

    External decision shifts: 0

- **Q5, where it stopped:** one pass over the code, no calls outside. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because every source is in this repository and was read.

### Alternatives

- **The table in the task.** Described in decision 1. It is worth it if a profile becomes slow, or if finished matches are ever deleted. Nothing in `TODOS.md` plans that.
- **Columns in `game_seats`.** `docs/adding-a-game.md` forbids it, and the platform would know about fevers.
- **Let the database pick the values out of the saved match.** Less to send, but it ties a query to the inside of the saved form, in two kinds of database, and goes around the reader that the tests protect.
- **Count from the event log.** It has every cure and outbreak, but not the difficulty, and is many rows for each match.

### Trade-offs

Opening a profile costs more for each finished match than a table would. The saved form of a match must stay readable for ever, which the game already promises for opening old matches.

### What can't be undone

Nothing: no results are written, moved or deleted, and taking the change back gives today's page. The deploy does store the new version number of the game, and new matches keep it, so `games:sync` refuses an older version. Take the change back as a new, higher version, or run `php artisan games:sync --allow-downgrade` on a deploy of the old one, as `docs/adding-a-game.md` says. While it is live, a profile that its owner has made public shows these numbers to those who may see the game.

### What's still uncertain

- How many finished matches the busiest beta player has in production. I have only looked at the local database, with one finished match, and measured with copies of it.
- How the dark panel looks on the white sheet. That is judged in the browser in step 6.

## Review record

- F1: kept: whether to have the table is the owner's choice, and is asked as decision 1. The table is described there with a row for each match and a fill that can be run again, as the reader asks. `TODOS.md` changes only after a yes.
- F2: fixed: measured with 500, 2,000 and 5,000 matches. The numbers and what they leave out are in decision 1, and the claim about "thousands of matches" is gone.
- F3: fixed: "What can't be undone" says that the version number stays, and how to take the change back.
