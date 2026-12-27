# Load each game's part of the profile alone, and keep a broken one from breaking the page

Task T71, issue [#132](https://github.com/bjorkgard/destination/issues/132). Branch `feat/profile-parts`.

## ELI5

A player's profile has a common part, made by Game Room, and a part that each game draws itself. For Destination Göteborg that is the flight, the map and the trips.

Today every visitor downloads the parts of all games, also of games the player never played. If one of them crashes, the whole profile goes blank.

After this, the profile fetches only the parts of the games it shows. It does so before the page appears, so nothing pops in later and pushes the text down.

If a part cannot be fetched, takes more than five seconds or crashes, the rest of the profile stands. Where the part should have been it says "Statistics could not be loaded", with a button to try again.

The profile of Destination Göteborg looks as it does today. No saved data changes.

## Before → after

| Situation                                | Before                                 | After                                                      |
| ---------------------------------------- | -------------------------------------- | ---------------------------------------------------------- |
| Profile without games                    | Downloads every game's part            | Downloads none                                             |
| One game shown                           | Downloads every game's part            | Downloads that game's part                                 |
| All games shown                          | Downloads every game's part            | Downloads the parts of the games in the list, for the lids |
| A part crashes when it is drawn          | The whole page is blank                | The page stands, with a message in the part's place        |
| A part cannot be downloaded              | The whole page fails                   | The same as above                                          |
| A part is slow                           | The page waits for as long as it takes | The page waits at most 5 seconds, then shows without it    |
| Destination Göteborg, everything working | As today                               | The same                                                   |

## Why it matters

Four Fevers gets its own part in T72. Without this, a mistake in it would take down the profile of people who only play Destination Göteborg, and everyone would download both.

## What caused this work

You approved T71 on 2026-12-26, as one of five changes to Game Room for Four Fevers. `docs/adding-a-game.md` and a comment in `game-parts.ts` both ask for it before a second game has a part.

## Big decisions

1. **The page waits for the part instead of showing a placeholder.** Pick: wait, at most 5 seconds. The part's height depends on the player's results, so a placeholder of the right size cannot be made, and a wrong one makes the page jump. The other way is to show the page at once with a grey box, which jumps.
2. **A part that failed or came too late stays out until the page is loaded anew.** Pick: yes, and "Try again" does that. Putting it in later would be the jump that the task forbids, and one fixed answer per page load means that going back never waits another 5 seconds. The other way, a new try on every visit, brings both problems back.
3. **"Try again" loads the whole page anew.** Pick: yes. The likeliest reason for a missing file is that a new version was deployed while the page was open, and only a full load cures that. The button that exists today, for when the server cannot give the statistics, stays as it is.
4. **If only the showpiece at the top crashes, its place is left empty without a message.** Pick: yes. The showpiece and the statistics below often fail for the same reason, and then the same message would stand there twice. The other way is a message in both places.
5. **Bigger outcome (recommended off): reports of crashes in the browser.** Today a crash in a player's browser reaches nobody; you hear of it only if the player tells you. It takes an address that receives the reports, a limit on how many, and a text about privacy. It would be a task of its own.

## Implementation plan

The profile imports every `games/*/profile.tsx` at once, and nothing catches an error in them. The one idea: Inertia waits for `resolve` in `app.tsx` before it shows a page, so the parts are fetched there, together with the page's own code, and are ready when the page is first drawn. Added: a loader with a time limit and one small error boundary. The eager import and its `shortcut:` comment go away. On the PHP side one line changes, and no route, table or dependency does.

### What I checked in the code

| Claim                                                         | Evidence                                                                                                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All parts are imported at once                                | `resources/js/components/players/game-parts.ts`, `eager: true`                                                                                                                        |
| Two places read them                                          | `resources/js/pages/players/show.tsx` and `game-lid.tsx`, which `games-table.tsx` also uses                                                                                           |
| Only Destination Göteborg has a part today                    | `resources/js/games/four-fevers/` holds only `pages`                                                                                                                                  |
| Inertia waits for `resolve`, on first load and on every visit | `@inertiajs/react` 3.11.0, `dist/index.js`: the first render follows `resolveComponent`, and `swapComponent` runs after it                                                            |
| `resolve` gets the page's props                               | `app.tsx` reads `page?.props.pageAppearance` there already                                                                                                                            |
| The server's half is isolated already                         | `PlayerController::details()` catches, reports and sends `detailsFailed`                                                                                                              |
| React's server renderer ignores error boundaries              | Run with the installed React: a boundary alone throws; a boundary with `Suspense` inside shows its fallback. The dev server and our tests render so                                   |
| Inertia resolves the first page twice                         | `@inertiajs/core`, `InitialVisit.handleDefault()` calls `page.set()`, which resolves again. So a failed part must not get a second try there                                          |
| Production does not render on the server                      | Nothing in `composer.json`, `.github` or the docs runs `build:ssr`, and there is no `bootstrap/ssr`. `npm run dev` does render on the server. The deploy script on Forge was not read |
| There is no DOM in the tests                                  | No jsdom, happy-dom or browser plugin in `package.json` or `composer.json`                                                                                                            |

### Prior art & build-vs-reuse

- **Q1, what exists:** `components/landing/layer.tsx` here loads one game's file by a glob that is not eager, and `withPageAppearance` in `app.tsx` already waits beside a page's code. Outside: `React.lazy`, and the package `react-error-boundary`.
- **Q2, for each:** the glob pattern: reuse. Waiting in `resolve`: adapt. `React.lazy`: skip, since it shows a placeholder. `react-error-boundary`: skip, since a new dependency would replace about 20 lines.
- **Q3, the strongest evidence against:** React's own guidance is to show a placeholder at once and not hold back the page. It assumes that the size is known, and here it is not.
- **Q4, what the research changed:** the `Suspense` inside the boundary. React's documentation says that an error on the server falls back to the closest `Suspense`, and running it here confirmed that. External decision shifts: 1.

    | Decision                               | Changed (yes/no) | Origin                  | Note                                                 |
    | -------------------------------------- | ---------------- | ----------------------- | ---------------------------------------------------- |
    | A `Suspense` inside the error boundary | yes              | external primary source | The server renderer honours it, and not the boundary |

- **Q5, where it stopped:** one pass, 3 calls (2 sources read, 1 check run, none failed). Invariance check: would another pass flip a disposition, license constraint or architectural fork? no, because both mechanisms are settled by the documentation and the installed source.

### Steps, test first

1. **`resources/js/components/players/game-parts.ts`**
    - `import.meta.glob` without `eager`.
    - `loadGameParts(slugs, files = parts)`: fetches the parts of those games at the same time and never throws. Each game gets one answer for as long as the document lives: its part, or `null` when it failed or was not there after 5 seconds. A second call shares the answer, or the wait that is under way. What arrives after the limit is dropped. The timer is cleared when the part arrives.
    - `gameParts(slug)`: the kept result: `{}` for a game without a `profile.tsx`, `null` for one that could not be fetched.
    - `shownSlugs(props)`: the selected game, or every game in the list when none is selected.
2. **`resources/js/app.tsx`**: in `resolve`, for the page `players/show`, wait for `loadGameParts(shownSlugs(props))` beside the page's code. Every other page is resolved as today. In `app/Http/Middleware/HandleInertiaRequests.php`, `$withoutSsr` names `profile` and `players/*`: a server that has the part and a browser that does not would otherwise show it first and then take it away. Only the dev server is affected today.
3. **`resources/js/components/players/part-boundary.tsx`** (new): an error boundary with a `fallback`, and a `Suspense` with the same fallback inside it. React has no error boundary without a class, so this is one. The `Suspense` is what lets a test without a DOM draw a crashing part.
4. **`resources/js/pages/players/show.tsx`**
    - `Actions` in a boundary that falls back to "Play", `Showpiece` in one that falls back to nothing, and `Details` in one that falls back to the message.
    - The boundaries are keyed by the game's slug, so that a crash in one game does not follow the reader to the next.
    - The message also stands in the place of `Details` when the part could not be fetched and the server did send details.
    - The message is the text that exists, "Statistics could not be loaded", and "Try again", which calls `window.location.reload()`. No new texts to translate.
5. **`resources/js/components/players/game-lid.tsx`**: `Mark` in a boundary. The first letter of the name stands in for a mark that is missing or crashes.
6. **`docs/adding-a-game.md`**: the last paragraph of "Player profile" says what happens now.
7. **Destination Göteborg**: its own test asks for the part directly and must load it first. A change to a test in a game's folder counts as a change to the game, so its manifest gets a patch version and `CHANGELOG.md` a line.
8. **`TODOS.md`**: tick T71. The tick for T49 that lies uncommitted in the working tree belongs to `feat/disease-spread` and is not committed here.

### What can fail

| Failure                                                         | What happens                                                                                                                               |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| The file is gone after a deploy, or the network died            | The page stands with the message. "Try again" loads the page anew                                                                          |
| The file hangs                                                  | After 5 seconds the page shows with the message                                                                                            |
| The part throws while it loads                                  | The same as a failed download                                                                                                              |
| The part throws when drawn, or on a later click that redraws it | Only its own place falls back. React writes the error in the console                                                                       |
| The part throws in a click handler                              | Nothing breaks, as today: React does not take the page down for that                                                                       |
| The player goes on to another page while it loads               | Inertia drops the page that was overtaken, as today                                                                                        |
| The player goes back twice, quickly                             | A part that has its answer is not waited for again. Only a first load that is still under way can come last, as with any page's code today |
| The server cannot give the details                              | As today: its own message and button                                                                                                       |

### Tests

- `game-parts.test.ts` (new): fetches only the games asked for; no games fetches nothing; a failing part gives `null` and the others stand; a late part gives `null` after 5 seconds, and stays `null` when it arrives and when it is asked for again; a second call neither fetches nor waits again; a game without a file gives `{}`; `shownSlugs` for one game, for all games and for none.
- `part-boundary.test.ts` (new): a child that throws gives the fallback, and what stands beside it is left. The state after an error draws the fallback.
- `show.test.ts`: a `Details` that throws leaves the numbers, the points and the lid, with the message; an `Actions` that throws gives "Play"; a `Showpiece` that throws leaves the rest and gives no message; a part that was not fetched gives the message once; a profile without games stands. Every test that is there today passes unchanged.
- `destination-goteborg/profile.test.ts`: the platform finds the part under its slug, after loading it.
- **In the browser**, since the tests have no DOM: the network list of a profile with and without games; a part made to throw on purpose, a blocked file and one delayed by 6 seconds, on a direct visit, followed by switching between people and bots and by going back twice, each undone afterwards; the profile of Destination Göteborg before and after, on phone and desktop width, in light and dark.
- `npm run build` puts the part in a file of its own. Then `npm run check`, `npm run types:check`, `npm test`, the PHP tests for modules and profile, and `php artisan games:check-versions`.

### Alternatives

- **`React.lazy` with a placeholder.** The usual way, and the page's common part shows sooner. Rejected because the height is not known, so the page jumps.
- **`React.lazy`, and hold back everything below the part.** Does not jump, but the page then shows in two steps, and the numbers that Game Room has at once wait anyway.
- **The error boundary alone, with the import as it is.** Less code. Rejected because the task asks for both, and a file that throws while it loads never reaches the boundary.
- **Move the mark on the lid to a file of its own**, so that the list of all games loads only the marks. Rejected for now: one more file for every game, to save little while there are two games.

### Trade-offs

- The first visit to a profile fetches one more file before anything is drawn. It is fetched together with the page's code, but only after the app's own script has run.
- With a file that hangs, the first visit shows an empty page for up to 5 seconds. Today it does so without a limit.
- The view of all games fetches the whole part of each game in the list, to draw its lid.
- After a short network failure, that game's part stays away until "Try again" or a reload, also when the player leaves the profile and returns.
- `app.tsx` learns the name of one page.
- That a crash in the browser is caught is checked by hand, not by a test that runs again.

### What can't be undone

The new version number of Destination Göteborg. The project's rules ask for one when a test in the game's folder changes. The lobby shows it, and every match started after the deploy stores it. A revert then needs a higher number, or `games:sync --allow-downgrade`. Nothing else: no saved match, result, access, message or cost is touched.

### What's still uncertain

- How much smaller the download gets for a profile without games. The build will show it. Some of the part's code is shared with the game's own pages.
- If 5 seconds is right on a poor mobile network. It is one number in one file.

## Review record

Read once by gpt-6.3-astra on 2026-12-27.

- F1: fixed: each part gets one answer per page load, so the second resolve that Inertia does at start cannot put a late part in. Confirmed in Inertia's source. A test and a browser check cover it.
- F2: fixed: the two profile addresses are left out of server rendering, so only the browser decides. It affects the dev server only, as far as the repo shows.
- F3: fixed: a part that has its answer is not waited for again when going back. A first load still under way can come last, as for every page today.
- F4: fixed: the lasting version number stands under "What can't be undone", with how to revert.
