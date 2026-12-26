# A start page picture for each game, shown at random

Task T42, issue [#84](https://github.com/bjorkgard/destination/issues/84). Branch `feat/landing-per-game`. Approved by the owner 2026-12-26: all of it, optional extras left out.

## ELI5

The start page shows a photo of a game table with trams and cards from Destination Göteborg. When there are more games, each one should have its own table there, and a visit should show one of them at random.

Today the page can only show that one table. Its pictures and measurements are written into the page itself.

We move everything that belongs to that table into the game's own folder. The server picks one table on each page load and sends it with the page. A new game then adds its files, and nobody touches the start page.

There is only one game now, so visitors will see no difference. This work makes the page ready for the second one.

## Before → after

|                                                       | Today                           | After                                                 |
| ----------------------------------------------------- | ------------------------------- | ----------------------------------------------------- |
| Tables the start page can show                        | 1, fixed                        | One for each published game, picked on each page load |
| What a visitor sees now, with one game                | The tram table                  | The same tram table                                   |
| Where the picture's address and layout are worked out | Twice, in PHP and in TypeScript | Once, in PHP. The page prints what it gets            |
| Adding a game's table                                 | Change the start page's code    | Add the game's files                                  |
| Picture in a shared link to `/`                       | The tram table                  | Always the first published game's table               |
| Credits for a table's picture                         | In the platform's credits text  | In the game's folder, shown on the same page          |

## Why it matters

A second game cannot be released before this is done (rule 7 in `.ai/rules/game-modules.md`). Doing it now means that game's release is about the game, not about rebuilding the start page.

## What caused this work

The owner decided with T18 that every game brings its own start page picture. T18 built the first one as a fixed page, and T42 was written down as the next step.

## Big decisions

1. **What `/` shows while no game is published.** Destination Göteborg is in closed beta until T35, so today there is nothing to pick from. Pick: keep showing its table, as now. Its own files mark it as the one to fall back to, so no other hidden game can take that place. Rule 4 already lets a game that was taken back to beta keep its start page picture. The other way is a plain empty table until T35, which would make the start page worse for no gain.
2. **Which picture a shared link to `/` shows.** T42 asks for this decision. Pick: always the table of the first published game, the one with the lowest number in the catalogue. A preview is fetched once and kept, so a random one would give two friends different pictures of the same link. The cost: later games never show there.
3. **Switching language can change the table.** The language button loads the page again, and each load picks at random. Pick: accept it, since T42 says every page load. Remembering the last table would need a cookie or a session value.
4. **Tell visitors which game the table is from (optional, recommended off).** Rule 7 says only the scene differs between versions.
5. **Bigger outcome (recommended off): the table is a way into its game.** Pressing the table would start that game at once, so the picture sells a game and not only a mood. It takes a new action in the picture, a keyboard and screen reader way to it, and a change of rule 7. It is worth more once there are two games.

## Implementation plan

The start page has its picture data in the platform, read once by PHP and once by TypeScript. The one idea: the server picks a scene and sends it as a page prop, so the HTML and React print the same values and cannot disagree. One small PHP class is added, `LandingScenes`. `LandingStills.php`, `stills.ts` and the test that compares the two languages can be deleted. The moving layer keeps its code and gets its data from the chosen game.

### Owner's words

- Nathanael, 2026-12-26: "Create a branch for issue #84 and start a review" → does it

### Day one

| Action                                           | Frequency                         | Source                                         | Feature                             | Route                           | First build                             | Check                                            |
| ------------------------------------------------ | --------------------------------- | ---------------------------------------------- | ----------------------------------- | ------------------------------- | --------------------------------------- | ------------------------------------------------ |
| Open the start page and see the tram table       | Every visit                       | T42: "With one such game the page is as today" | The scene from the server           | `/`                             | This pull request                       | Looks and moves as today at 375, 768 and 1440 px |
| Read the credits of the picture                  | Rarely                            | T42: the credits come from the game            | The game's credits file             | `/credits`                      | This pull request                       | The section is there in Swedish and English      |
| Open a shared link's picture, new or old address | Now and then                      | T42: decide the picture of a shared link       | One fixed preview, and the redirect | `/landing/table-wide-1280.webp` | This pull request                       | The old address leads to the same picture        |
| Look at one game's table while building it       | When a game is made               | T42: a game is added without changing the page | The preview's `?game=`              | `/dev/landing`                  | This pull request                       | The chosen game's table shows, locally only      |
| See different tables on different visits         | Every visit, from the second game | T42: every page load shows one at random       | The random pick                     | `/`                             | The pull request that releases game two | Both tables turn up                              |

### What each game owns

`<slug>` is `destination-goteborg` for the first one.

| What                                         | From                                    | To                                                  |
| -------------------------------------------- | --------------------------------------- | --------------------------------------------------- |
| `stills.json`, `crops.json`, `layer.json`    | `resources/art/landing/`                | `resources/games/<slug>/landing/`                   |
| The 8 stills                                 | `public/landing/table-*`                | `public/landing/<slug>/table-*`                     |
| The 36 pieces                                | `public/landing/layer/`                 | `public/landing/<slug>/layer/`                      |
| The section about the picture in the credits | `resources/markdown/credits.{en,sv}.md` | `resources/games/<slug>/landing/credits.{en,sv}.md` |

Files are moved with `git mv` and no picture is encoded again, so the versions in the JSON files stay. The scene script, its sources and the card drawings stay in `resources/art/landing/`, because the board script imports from there.

`resources/games/<slug>/` is already a module folder for `games:check-versions`, so the move needs a version of the game: 1.15.1, with a line in its changelog.

### Steps

1. **Move the files** as in the table. Point `encode.py`, `layer.py` and `scene.py` at the new places, with the game's slug as one constant in `encode.py`. Change the ignore rule for drafts to `/public/landing/**/draft-*`, which also covers the drafts that lie there now.
2. **`app/Http/LandingScenes.php`** replaces `LandingStills`. Its constructor takes the folder of the games, by default `resource_path('games')`, so that tests can give it another.
    - `of(slugs)`: the scenes of these games that have a `landing/stills.json`, in the given order. When there are none, the one scene whose `stills.json` says `"isFallback": true`. Only Destination Göteborg's does. It never takes just any folder it finds.
    - `props(slug)`: `slug`, `sources` (media, type, srcset and sizes, ready to print), `image` (the WebP that the server's `<img>` and the link preview use) and `places` (the custom properties for `landing.css`).
    - `credits(slugs, locale)`: the credits of the scenes of these games and of the fallback scene, each once.
3. **`LandingController`** asks for the scenes of the games it already lists: public, not retired and with a front page. `scene` is a random one of them, and the link preview has the first.
4. **`landing.blade.php`** prints `$page['props']['scene']`. **`hero.tsx`** prints the same sources and places. Its `<img>` still gets no `src`, or Safari downloads a second picture of 161 KB. `stills.ts` goes. The picture and its layer get the scene's slug as React `key`, so that a visit inside the app never lays one game's pieces on another's still.
5. **The moving layer.** `layer.tsx` finds the data with a lazy `import.meta.glob('../../../games/*/landing/layer.json')`, as the lobby finds its lids, so a visitor loads one game's file. The size, the pieces and their addresses travel together as one value from the loading to the drawing, so pieces of two games cannot be mixed. The functions in `layer-rules.ts` take that data and the scene's places as arguments instead of importing them. The one name from the game in there, `tram-card`, becomes `"measure": "tram-card"` in `layer.json`, written by `layer.py`: the object whose width tells how large things are drawn. A piece with `roll` rolls when pressed and one with only an `outline` lifts, as today.
6. **Credits.** `LegalController` puts the credits of the scenes that `/` can show after the platform's text. The heading becomes "The picture of Destination Göteborg's table", so that two games' sections can be told apart.
7. **The old address of the shared picture**, `/landing/table-wide-1280.webp`, gets a permanent redirect (301) to the moved file, since links people already sent may use it. It stands in `routes/web.php`: the game's own routes answer 404 while the game is in beta.
8. **The preview** `/dev/landing` gets its scene from the server too. `?game=<slug>` picks one, and without it the first is shown.
9. **Documents:** rule 7 and the "Today" line in `game-modules.md`, the landing page part of `docs/adding-a-game.md` (which files, their limits, which tests check them), the credits row in `documentation.md`, the addresses in `SOURCES.md`, T42 in `TODOS.md`, and the platform's version and changelog.

### What can fail

| What                                                                       | What happens                                                                                       |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A published game has no scene                                              | It is not picked, the page still works, and a test fails before the merge                          |
| No published game                                                          | The scene marked as fallback, which is today's                                                     |
| A scene's JSON is broken                                                   | `/` fails on the visits that pick it. Tests read every scene on the disk, so it stops before merge |
| A beta game's scene is merged by mistake                                   | A test fails, as the one for lid pictures does. The page and the credits do not show it either     |
| `measure` names no usable piece                                            | A test fails before the merge, since the light needs it while the page is drawn                    |
| `layer.json` or a piece does not load                                      | The still stays, as today                                                                          |
| A page that was open during the deploy asks for a piece at its old address | No moving layer on that page until it is loaded again                                              |

### Tests

- **`LandingTest`:** with two published games both tables turn up (it loads the page until both have, at most 64 times); the picture in the HTML is the one in the `scene` prop; a beta, retired or unopenable game with a scene is never picked and its slug is nowhere in the page; with no published game the page is as today, also when a hidden game's folder comes first in the alphabet, and neither the page, the preview nor the credits in the two languages name that game; the link preview is the first game's on every load.
- **Shared fixture:** `tests/Fixtures/landing/scene.json` replaces `places.json`. PHP must produce it for Destination Göteborg, and the tests of `hero.tsx` and the layer draw from it.
- **`LandingArtTest`** runs its checks of sizes, bytes, metadata, contrast, versions and piece places for every scene on the disk. New: every published game has a complete scene, no beta game has any file of one, exactly one scene is the fallback, and in every size `measure` names a piece whose outline has a width. As with the lids, the suite counts Destination Göteborg as released, which matches rule 4.
- **A second, invented scene** in `tests/Fixtures/landing/`, with other places, version and piece names. The PHP tests pick between the two, and the frontend tests check that `hero.tsx` and `layer-rules.ts` give each scene its own addresses, places and pieces.
- **`PublicPagesTest`** reads the moved JSON and expects the new preview address in both languages, and the old address leads to it with a 301.
- **To the game's tests:** the list of its nine pieces and the third tram's direction.
- **`stills.test.ts`** compares every scene's `sizes` with `landing.css`.
- **`ModuleBoundaryTest`:** no file of the start page names a game's slug.
- **`LegalPagesTest`** as today, and that the picture's credits come from the game's file.
- **By eye:** `/` and `/dev/landing` at 375, 768 and 1440 px against today's page, trams, cards and light included. Also a change of scene while the first one's pieces are still loading, with a local second scene that is not committed: no test library here can draw a page, and adding one needs the owner's yes.

The four PHP files for these pages have 110 tests. All pass before the change when no dev server runs. With one running, 11 fail, because it draws the page on the server. The 143 frontend tests in the landing and page folders pass.

### Prior art & build-vs-reuse

- **Q1, what exists:** `lid-files.ts` finds each game's pictures by folder, `LidPictureTest` keeps beta games out, `Collection::random()` picks, and Inertia props already carry data to both the HTML and React. No outside library is needed to choose one of a few pictures.
- **Q2, reuse or build:** reuse all four. Build only `LandingScenes`, mostly from `LandingStills`.
- **Q3, strongest evidence against:** there is no second game, so its needs are guesses. The plan therefore adds no settings for it, only a place for its files.
- **Q4, what the research changed:**

| Decision                        | Changed (yes/no) | Origin                   | Note                                                                               |
| ------------------------------- | ---------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| Scene sent as a prop            | yes              | internal peer/code audit | The view already reads `$page['props']`, so a second lookup in React is not needed |
| Fallback to a scene on the disk | yes              | internal peer/code audit | The only game's manifest is beta                                                   |

External decision shifts: 0

- **Q5, where it stopped:** one pass, in this repository only. Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because every part is already in the repository.

### Alternatives

- **A `landingScene()` method on the game manifest.** It says plainly what a game has, but every game and test fixture must then have it, and the files must exist anyway. The lids are already found by their files.
- **React finds the scene's data itself, by the slug.** Then both languages work out the same addresses again, and every game's measurements go to every visitor.
- **Pick in the browser.** The first screen is in the HTML, so the picture would change after it has been drawn.
- **Wait until the second game.** Less to guess, but it would then hold up that release.

### Trade-offs

- About 3 KB more in the page before compression, since the picture's sources are both in the HTML and in the prop.
- Each game repeats the window shapes in its `stills.json`. A change of `landing.css` then means changing every game's file, and a test says which.
- A picture is the largest thing on the page, and with several games a returning visitor has it stored less often.

### What can't be undone

Nothing: no data is stored, no game becomes visible and no picture is new to the public. The address of the shared picture leads on to the new one. The other old picture addresses stop working, and only the start page itself used them. A revert brings them back.

### What's still uncertain

- Whether the second game's table fits what the layer can do, which is lift and roll. If it needs another movement, that is work in the platform then.
- Whether the web server in production passes a missing picture on to Laravel, which the redirect needs. To be checked after the deploy.

## Review record

- F1: fixed: the fallback is the one scene marked in its own files, never the first folder found. Credits list only scenes that `/` can show. Tests cover a hidden game that sorts first. A plain table for "no fallback either" is left out, since a test requires exactly one fallback.
- F2: fixed: React's `<img>` keeps having no `src`. The WebP address is for the server's `<img>` and the link preview only.
- F3: fixed: a test checks `measure` in every size of every scene. No extra guard while the page runs, since the file is part of the build that was tested.
- F4: fixed: an invented second scene in the PHP and frontend tests, and one value that keeps a scene's pieces together. The race while loading is checked by hand in the browser, since a test of it needs a new library.
- F5: fixed: a tested 301 from the old address of the shared picture, and `PublicPagesTest` follows the move.
