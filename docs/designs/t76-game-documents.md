# A document for each game

Task T76 in `TODOS.md`, issue [#137](https://github.com/bjorkgard/destination/issues/137). Branch `docs/game-documents`.

## ELI5

The README is about two things at once: the Game Room and one of its games. With a second game on its way, it would only grow.
After this, each game has a document of its own. It says what the game is, how you play, what the bots can do and what it looks like, and it links to the changelog.
Destination Göteborg's document takes over the long text from the README. The README keeps a few sentences, one picture and a link.
Four Fevers gets its document too, but it stays inside the game's own folder, and the README does not mention it until the game is released.
Every document starts with a "Go back" link to the README.
A small test checks that the links and pictures in these documents lead somewhere, because the Four Fevers document will move later and that is when links break.
No page on the site changes, and no rule in any game changes.

## Before → after

|                                  | Before                                               | After                                                                        |
| -------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| How Destination Göteborg plays   | Four sections in the README                          | `docs/games/destination-goteborg.md`, and a short presentation in the README |
| How Four Fevers plays            | A numbered rule list for developers, and an app page | Also `app/Games/FourFevers/docs/four-fevers.md`, for people                  |
| What the bots do                 | One line in the README, and comments in the code     | A section in each document                                                   |
| A third game                     | The README grows by a page                           | The README grows by a few sentences and a link                               |
| A broken link in these documents | Someone finds it on GitHub                           | The test fails                                                               |

## Why it matters

T77 releases Four Fevers and needs its document finished. T75, the guide to building any game, lists "its document" among what each game needs, so the form has to exist first.

## What caused this work

T70, which blocked it, was ticked on 2027-01-02. It is an open task in Phase 12 of `TODOS.md`.

## Big decisions

1. **The Four Fevers document waits in its module.** Pick: yes, as `TODOS.md` says: `app/Games/FourFevers/docs/four-fevers.md`, moved to `docs/games/` by T77. `docs/games/` then holds only games that the README may name. The cost is one move and a patch version of the game (1.22.1), which the version guard demands for any file in the module. The other way is to put it in `docs/games/` now without a link: no move, but the folder would announce the game.
2. **The documents link to the changelog and do not copy it.** Pick: yes. `TODOS.md` says each document "has" its changelog. A copy would be wrong after the next version. The other way is to paste it in, and update two files at each change.
3. **The README keeps one picture of a match.** Pick: yes. Rule 3 in `.ai/rules/documentation.md` asks for one real picture of each published game. The same file is shown in the document, so there is still one picture to replace when the board changes. The flight picture moves to the document only. The other way is a README with only the artwork of the table.
4. **A test for the links.** Pick: yes, one small Pest file. "Every link works on GitHub" is what the task is done by, and T77 moves a file whose links all change. The other way is to click through them by hand now and again in T77.
5. **English only.** Pick: yes, like the README and every other document here. `TODOS.md` says that new text in Four Fevers exists in Swedish and English. The pick reads that as text in the game, and T76 writes it down in `.ai/rules/documentation.md`. It hits a Swedish reader on GitHub, who still has "How to play" in Swedish in the game. The other way is both languages in each document, twice the text to keep true.
6. **Bigger outcome (recommended off): the document as a public page for each game on the site**, in Swedish and English, which search engines can find and a player can send to friends. It takes a page for each language, and a game that is released. None is today. A task of its own after T35 or T77.

## Implementation plan

The README carries the long text of one game and has no room for a second. The one idea: **one document for each game, all with the same headings, and a README that presents each game briefly and links to it.** Added are two documents, two pictures and one test. From the README, the sections "The city is the board" and "Then you fly over it" go away, and so does the detail in "The game" and in "What you can do today".

### Facts checked

- `README.md` names Destination Göteborg although it is in closed beta. Rule 2 in `.ai/rules/documentation.md` allows it with a note, since the owner took the game back. The note stays in the README, and the new document gets it too.
- No file links to a heading inside the README, so moving sections breaks no link.
- `docs/images/match.webp` and `flight.webp` are used by the README only. They stay where they are.
- `games:check-versions` counts every file under `app/Games/<Folder>/`, documents included. `docs/games/` belongs to the platform, so it needs no game version.
- The repository is public. The rules, table design and pictures of Four Fevers are already in `app/Games/FourFevers/docs/`, so its document shows nothing new.
- The pictures in `app/Games/FourFevers/docs/table/` are in Swedish and belong to the table design. The document needs new ones in English.
- Destination Göteborg has easy and normal bots. Four Fevers has easy, normal and hard.

### The form of a game document

1. `[Go back](<path to README.md>)`, the first line.
2. `# <Name>`, then what the game is in two or three sentences: the number of players, what you try to do, and the stage while it is not released.
3. A picture of a real match, with alt text and caption.
4. `## How to play`: the goal, setup, a turn, and how the match ends.
5. `## The bots`: each level, what it does and does not do, and what happens when a person is away.
6. Sections of the game's own, such as the flight.
7. `## More`: the changelog, the full rules or the table design, and for Destination Göteborg the credits for the map.

English only, see decision 5. Our own words throughout.

### Files

| File                                                           | Change                                                                                                                                                                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/games/destination-goteborg.md`                           | New. The text from the README, completed from `Rules.php`, `Engine.php` and the two bots: cards dealt, drawing one or two cards, taxis, points by length, parallel routes, the last round                             |
| `app/Games/FourFevers/docs/four-fevers.md`                     | New. From `rules.md`, the "How to play" page and the three bots. Links to `rules.md` for the details and to `simulation.md` for how often the bots win                                                                |
| `app/Games/FourFevers/docs/images/match.webp`, `outbreak.webp` | New. Real pictures in English with invented players, 1920 x 1200, each under 400 kB                                                                                                                                   |
| `app/Games/FourFevers/FourFevers.php`, `CHANGELOG.md`          | 1.22.1                                                                                                                                                                                                                |
| `README.md`                                                    | "The game" becomes a presentation of a few sentences with the match picture and the link. Details about this game leave "What you can do today"; what the platform gives stays. "Documentation" links to the document |
| `.ai/rules/documentation.md`                                   | Where a game's document lives before and after its release, its form, and a changed row in the table: how a game plays, its bots or its pictures, update its document. Rule 3 gets the move and the link              |
| `docs/adding-a-game.md`                                        | "Release" says that the document moves to `docs/games/` and the README links to it. The rest of the guide is T75                                                                                                      |
| `TODOS.md`                                                     | Ticks T76. T77 gets the exact move: the document and its `images/`, the links that change, and the links to it                                                                                                        |
| `tests/Feature/Games/GameDocumentsTest.php`                    | New                                                                                                                                                                                                                   |

### Steps

1. Write the test, and see it fail because no document exists.
2. Write the document for Destination Göteborg, then shorten the README. Go through the old README text line by line: each fact is in the document, still in the README, or named in the pull request as dropped.
3. Take the two pictures of Four Fevers from a solo match on the local site, in English, with an invented test account that a local admin gives beta access in `/admin/users`. Without it the game answers 404, for an admin too. Write its document.
4. Check every number against the code. Update the rules, the guide, `TODOS.md` and the version.
5. Run the checks below, push, and open both documents and the README on GitHub on the branch. Press every link.

### The test

For `README.md`, `docs/games/*.md` and `app/Games/*/docs/<slug>.md`:

- Each relative link and picture leads to a file that exists in the repository, and a link with `#` leads to a heading in that file.
- Each game document begins with "Go back", and that link leads to `README.md`.
- `README.md` links to every document in `docs/games/`, and to none that still lies in a module.
- A released game has its document in `docs/games/`.

A game that is not released may lack a document, so someone who follows the quickstart is not stopped. T75 decides when in the work on a game it is written.

### What can fail

| What                                            | What stops it                                                                                 |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| The README names Four Fevers before its release | Step 2 never touches it, and `grep -i "four fevers\|four-fevers" README.md` must find nothing |
| A fact is lost when the text moves              | The line by line check in step 2                                                              |
| A number in a document is wrong                 | Step 4, against `Rules.php` of each game and the map file                                     |
| A picture shows a real person or address        | A test account with an invented name, and bots for the rest                                   |
| The move in T77 breaks links                    | The test, and the list in T77                                                                 |

### Checks

`php artisan test --compact tests/Feature/Games/GameDocumentsTest.php`, `RuleCoverageTest`, `CityMapTest` and `CheckGameVersionsTest`; `php artisan games:check-versions`; `vendor/bin/pint --dirty --format agent`; `npm run check`; `graphify update .`

### Alternatives

- **Both documents in `docs/games/` now.** One move less, but the folder would announce a game in beta, against the decision in `TODOS.md`.
- **Link to the rules that exist and write no document.** `rules.md` is a list of numbered rules for tests, and Destination Göteborg has no such file. Neither is something to give a new player.
- **Let the code generate the documents.** The numbers would always be right, but it takes a command, templates and a CI step for two texts that seldom change.

### Trade-offs

- How Four Fevers plays is told in three places: the app page, `rules.md` and the document. The document stays short and links to `rules.md`, and the new row in the documentation rules says to update it.
- No test compares the numbers in the text with the code.
- No test notices that an unreleased game has no document. It is stopped at its release.

### What can't be undone

The version number of Four Fevers. After the merge and deploy, 1.22.1 stands on its front page and is stored on each new match. A revert takes back the text, but ships as a higher version and keeps the changelog entry, as `docs/adding-a-game.md` says. The rules do not change, so no match is affected.

The rest can be reverted: text, pictures and a test. The repository already shows Four Fevers, so no secret comes out.

### What's still uncertain

- Whether an outbreak comes soon enough in a solo match to take its picture. If not, the guided match has one at a fixed step, and its strip at the top shows in the picture.

## Review record

- F1: fixed: the test checks that the README links to every document in `docs/games/` and to none in a module
- F2: fixed: a document is required at the release, not at registration, so the quickstart needs no change
- F3: fixed: "What can't be undone" names the version on the page and on new matches, and how a revert ships
- F4: fixed: the test account gets beta access in `/admin/users` first
- F5: fixed: English only is now decision 5, with Swedish as the other way
