# T46: Four Fevers gets its empty module, in closed beta

Task T46, issue [#107](https://github.com/bjorkgard/destination/issues/107). Branch `feat/four-fevers-skeleton`.

## ELI5

Four Fevers has rules and a table design, but no code. This change makes an empty place for it in Game Room. The place has a name, a version number, one simple page and a lock. Only signed-in people with beta access can see it. Everyone else gets "not found", as if the page did not exist. The page says what the game is and that it cannot be played yet. The rules and the table design move into the game's own folder. After this, every later step can be merged a little at a time without a visitor noticing.

## Before → after

| Before                                                | After                                                                                         |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Game Room knows one game                              | It knows two, and Four Fevers is version 1.0.0 in closed beta                                 |
| `/games/four-fevers` does not exist                   | A beta user sees a front page. A guest and a user without beta access get 404                 |
| The lobby shows a beta user one game                  | It shows two. Everyone else sees no change                                                    |
| The rules and the table design are in `docs/designs/` | They are in `app/Games/FourFevers/docs/`, with the four pictures, and every live link follows |
| The name was searched for on the web only             | The trademark registers are searched too, and the result is in `TODOS.md`                     |

## Why it matters

T47 to T57, the playable core, all build in this folder. The version check, the beta lock and the sync then guard each of them from the first line.

## What caused this work

T44 (the rules) and T45 (the table design) are done, so nothing blocks T46. It is the first task of Phase 8 in `TODOS.md`.

## Big decisions

1. **Keep the name and the slug `four-fevers`.** Pick: yes. The slug and the key can never change once synced. TMview, which covers EUIPO, PRV and USPTO, was searched 2026-12-27 for "four fevers" and "4 fevers", as "contains". Both give the same single hit: FOUR FEVERS, USPTO 73556658, filed 1985 by General Travel Company, Inc. for wholesaling tours (class 42), status ended. No live mark was found. This is a search and not legal advice, and TMview itself says that its data has no legal force.
2. **Say in the manifest now that the team shares the result.** Pick: yes. The marker `SharesResult` from T53 was made for this game. It is one word and no logic, and it is true from the first day. The other way is to wait for T54, which stores the first result.
3. **Say in the description that the game cannot be played yet.** Pick: yes. The lobby shows the button "Play" for every game that has a front page, so a tester must learn this before they press it. The description is in the lobby and on the front page, so one sentence covers both. The front page shows the name, the description, the version and a way back to the lobby, in the existing white card, `CardPage`. T55, which makes the game playable, writes the final description.
4. **Where the notes about the guide go.** Pick: under T75 in `TODOS.md`, since T75 uses them. Plain mistakes in the guide would be fixed at once, but none has been found so far.
5. **Bigger outcome (recommended off): a command, `games:make`, that writes a new module from a name.** It would turn this task into a minute for the third game. It takes a command, templates and tests, and there is no third game yet. T75 is the place to ask again.

## Implementation plan

The platform already does the hard parts: the registry, the beta lock on every route, the sync, the version check and the lobby. The one idea is to follow the quickstart in `docs/adding-a-game.md` and add nothing to the platform. The parts added are a manifest, match rules that do nothing, a routes file, one controller, one page and one test file. Nothing can be deleted, but two documents and four pictures move.

A dry run in a throwaway copy, with its own database, showed that this works: `games:sync` creates the game, `games:sync --check` and `games:check-versions` pass, and no test fails that did not already fail in an untouched copy.

### Files

| File                                                                        | Change                                                                                                                                                |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/Games/FourFevers/FourFevers.php`                                       | New. The manifest: key and slug `four-fevers`, name, description, `1.0.0`, beta, 2 to 4 players, no avatars, no extra versioned paths, `SharesResult` |
| `app/Games/FourFevers/FourFeversRules.php`                                  | New. The three match-rule methods, empty                                                                                                              |
| `app/Games/FourFevers/CHANGELOG.md`                                         | New. `## [1.0.0]` with the date of the pull request                                                                                                   |
| `app/Games/FourFevers/routes.php`                                           | New. GET `/games/four-fevers`, named `four-fevers.show`                                                                                               |
| `app/Games/FourFevers/Http/Controllers/FrontPageController.php`             | New. Sends the page the description in the visitor's language and the version, as `gameVersion`                                                       |
| `resources/js/games/four-fevers/pages/front.tsx`                            | New. The page of decision 3                                                                                                                           |
| `tests/Feature/Games/FourFevers/FrontPageTest.php`                          | New. See Tests                                                                                                                                        |
| `config/games.php`                                                          | One `use` line and one registration line                                                                                                              |
| `lang/sv/games.php`                                                         | "Håll tillbaka fyra sjukdomar tillsammans i ett spel som fortfarande byggs och inte går att spela än."                                                |
| `docs/designs/four-fevers-rules.md`                                         | Moves to `app/Games/FourFevers/docs/rules.md`                                                                                                         |
| `docs/designs/four-fevers-table-design.md`, `four-fevers-table/`            | Move to `app/Games/FourFevers/docs/table-design.md` and `docs/table/`                                                                                 |
| `docs/designs/four-fevers.md`, `docs/design/design-language.md`, `TODOS.md` | Links and paths follow the move. `TODOS.md` also gets T46 ticked, the register search, the notes for T75 and a line in T55 about the description      |
| `graphify-out/`                                                             | Rebuilt with `graphify update .`                                                                                                                      |

The English description is "Hold back four diseases together in a game that is still being built and cannot be played yet." `lang/sv.json` does not change: "Back" is there already, and no other text is new.

The plans of T44 and T45 keep the old paths in their text, because they tell what was done then. A link in them that would break is updated.

`README.md`, `public/robots.txt`, the lid picture and the start page files are left alone. They are public and would announce a beta game.

### Steps

1. Write the tests and see them fail.
2. Write the module, the page and the two registration lines. See the tests pass.
3. Move the documents with `git mv`, then fix the links inside them and to them. Check that every relative link in the changed documents leads to a file.
4. Update `TODOS.md` and the code graph.
5. Run `vendor/bin/pint --dirty --format agent`, PHPStan, the type check, `npm run check` and the build. Commit, and then run `games:sync`, `games:sync --check` and `games:check-versions`, which refuses uncommitted changes.
6. Look at the page and the lobby as a beta user, at 1440 and 375 px, in English and Swedish. Look at the lobby as a guest.

### What can fail

| What                                              | Then                                                                                                                                                                                     |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Someone without access opens the address          | 404 from the platform's lock, with the same answer as an unknown address. While the site password is on, someone who has not given it meets the password page first, as on every address |
| The game is deployed but not synced               | It is not in the lobby. The hourly `games:sync --check` logs an error                                                                                                                    |
| The box in the lobby has no picture               | Expected: the lid picture waits for the release. Step 6 checks that the box still looks whole                                                                                            |
| The page is missing from an old frontend build    | "Unable to locate file in Vite manifest". The deploy builds the frontend, and locally `npm run build` fixes it                                                                           |
| A later task changes the module without a version | `games:check-versions` stops the pull request                                                                                                                                            |

### Tests

`tests/Feature/Games/FourFevers/FrontPageTest.php`:

- a guest gets 404;
- a signed-in user without beta access gets 404;
- a user with beta access gets the page with the description and the version;
- after a sync, the game is in the lobby for a user with beta access, and not for a guest or a user without it.

Existing tests cover the rest for every registered game: `BetaAccessTest` (the lock is on each route), `GameRegistryTest` (a front page exists), `ManifestVersionTest` (the version equals the changelog's), `TranslationsTest` (every text has Swedish, and no whole game description is in `lang/sv.json`) and `InertiaPagesTest` (the page file exists).

No test looks for the game's name inside other texts, so the review of the change checks that `lang/sv.json` names neither the game nor its slug.

Then the whole suite. On this computer one test fails before this change too, in `RenderCityStillsTest`, because this PHP has no `imageavif()`. `LandingTest` needs a fresh `npm run build`. The suite also needs more than PHP's 128 MB here. The result is compared with that list, and CI has the last word.

### Prior art & build-vs-reuse

- **Q1, what exists:** the quickstart in `docs/adding-a-game.md`, its tested copy in `tests/Fixtures/Games/TicTacToe/`, the registry with the beta lock, `SharesResult` from T53 and the `CardPage` component.
- **Q2, candidates:** reuse all of them. No package is relevant, since the module format is Game Room's own.
- **Q3, strongest evidence against:** the slug becomes permanent while the game cannot be played. The register search is done first for that reason.
- **Q4, what research changed:** nothing in the design. The dry run confirmed that a second registered game breaks no test.
- **Q5, where it stopped:** one web search and two TMview searches for the name, and one dry run. Another pass would not change the design, since the registers were the only outside question.

### Alternatives

- **Copy Destination Göteborg's front page.** It is a finished page built round the city and the light in Göteborg. T73 makes this game's own page, so a copy would be thrown away.
- **Wait with the registration line until the game can be played.** The version check rejects an unregistered module on purpose, and the beta lock is what makes early merging safe.
- **Leave the documents in `docs/designs/`.** Less work now, but the version check would not see a changed rule, and T51 reads the rule numbers from the module's document.

### Trade-offs

- Everyone with beta access sees a game they cannot play, under a button that says "Play". The description says so in the lobby and on the page.
- Every later change to the rules or the table design needs a version bump, since they are part of the module.
- The page texts and the name are in the public JavaScript. The guide accepts this: the goal is no access and no announcement, not a secret.

### What can't be undone

The key and the slug `four-fevers` are permanent once the change is deployed and `games:sync` has run. Taking the game away afterwards retires its row, and the slug can never be used by another game. Everything else can be reverted: no player data is stored, and no access is widened.

### What's still uncertain

- Whether a mark that only sounds or looks like the name is close enough to matter. The search was for the words, not for similar ones.
- How the lobby's box looks for a second game without a lid picture. Step 6 shows it.

## Review record

- F1: fixed: the description says that the game cannot be played yet, in both languages, so the lobby tells it before the link is followed. T55 gets a line to change it.
- F2: fixed: the plan says that the site password, when it is on, comes before the 404.
- F3: fixed: the claim about `TranslationsTest` is narrower, and the review checks `lang/sv.json` for the name and the slug.
