# T05: Finish opening the site to the public (issue #2)

## ELI5

The shared password is gone. Anyone can now open Game Room.

One check in issue #2 still fails. Every answer from the live site carries a hidden line that tells Google and other search engines "do not list this". People with the link can visit, but nobody finds the site by searching.

That line comes from the web server's settings in Forge, where we put it until launch. Only the owner can change it.

Before search engines are let in, the start page needs a small fix. It says "Play as guest" and "No account needed", but the only game is in closed beta, so a guest reaches an empty lobby. In T27 we wrote down that this text must change if the password goes before the release. It has now gone.

So the order is: make the start page honest, deploy it, change the server setting, check, and close the issue. When Destination Göteborg is released, the guest button comes back by itself.

## Before → after

|                                                     | Now (checked 2026-12-28)                              | After                                                                    |
| --------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------ |
| Visit without the password                          | Works                                                 | Works                                                                    |
| Start page while no game is public                  | Offers "Play as guest", which leads to an empty lobby | Says there are no games to play right now, and offers log in and sign up |
| Start page once a game is public                    | "Play as guest"                                       | The same as today, with no new change needed                             |
| Search engines may list public pages                | No: `x-robots-tag: noindex, nofollow` on every answer | Yes                                                                      |
| Player profiles, shared flights and flight pictures | Hidden from search                                    | Still hidden                                                             |
| README                                              | Says "Not open to the public yet"                     | Says the site is open and the game is in closed beta                     |
| Issue #2 and T05                                    | Open                                                  | Closed and ticked                                                        |

## Why it matters

Issue #2 is done when the site is open and search engines are allowed in. Only the first half is true. If the issue is closed now, the site stays out of search results and nothing in the repository shows why. If only the header is removed, search engines spread a promise that the site cannot keep today.

## What caused this work

The owner asked for a review of issue #2 and said the site is open and the checks are working. The three checks in the issue were run against the live site:

1. **No `x-robots-tag` line: fails.** `/` gives `HTTP/2 200` and `x-robots-tag: noindex, nofollow`.
2. **robots.txt allows crawling: passes in substance.** It starts with `User-agent: *` and `Allow: /`. The third line in the issue, `/spel/sa-spelar-du`, is out of date: T09 changed the addresses to English.
3. **No password asked: passes.** `/` opens without a cookie, and `/site-password` leads home, which the code does only when the password is empty.

## Big decisions

1. **Let search engines in now, or wait for the first public game (T35)?** Pick: **now, after the start page is fixed**. It is what the issue asks for. The cost: until T35, search visitors find a site without a game to play. If you wait, the server setting stays and issue #2 stays open until T35. The start page fix is worth doing either way.
2. **What a guest sees while no game is public.** Pick: **no guest button, one honest sentence, and log in and sign up**. Signed-in players keep their button, since testers use it. The other way is to change only the sentence and keep a button that leads to an empty lobby.
3. **Keep the password code.** Pick: **keep it**. It is the switch that closes the site again, and it does nothing while the password is empty.
4. **Bigger outcome (recommended off): release Destination Göteborg (T35), so that visitors have a game to play.** It takes the 2.0.0 version, turning beta off, and a check of the look and accessibility. It is its own task, and it would do more for visitors than anything in this plan.

## Implementation plan

The password is off, but the site still tells search engines to stay away, and the start page promises guests a game they cannot reach. The one idea is to let the list of public games, which the page already has, decide whether it offers guest play. Then the server setting is narrowed to the one folder that needs it. No component, table, route or setting in the app is added. Nothing can be deleted.

### Step 1: the start page (pull request 1, `Refs #2`)

On a new branch from `main`, in its own worktree, because `feat/four-fevers-cures` has unfinished work that also changes `TODOS.md`.

- `app/Http/Controllers/LandingController.php`: `playAddress` is `null` when no game is public and the visitor is not signed in. The search description then says "Board games in your browser, with friends or against bots. There are no games to play right now."
- `resources/views/landing.blade.php` and `resources/js/components/landing/hero.tsx`, which must write the same: with no `playAddress`, the button is replaced by "There are no games to play right now.", a text the lobby already has in both languages. "Log in" and "Sign up" stay.
- `resources/js/pages/landing.tsx` and the text without scripts in `landing.blade.php`: with no public game, leave out "You can play as a guest, without an account."
- `resources/js/pages/dev/landing.tsx`: a choice that shows the page without a public game.
- `lang/sv.json`: the two new texts in Swedish.
- `README.md` line 10: the site is open, and Destination Göteborg is in closed beta. Line 124: it says that "Play as guest" leads to an empty lobby, which is no longer true.
- This plan file moves to that branch. `/gstack-ship` handles the version and the changelog.

### Step 2: the owner deploys `main` in Forge

The live site runs 0.5.27.0 and `main` is at 0.7.0.0, with one new table (chat messages). Deploy when no match is running. Then check that `/` no longer offers guest play.

### Step 3: the owner changes the server setting

Found after approval: the line is ours. It was added to the site's Nginx file on 2026-12-15 with the note "Remove these two lines at launch". That fits the live answers, where static files carry the header too.

1. In Forge, open the site's Nginx configuration and find these two lines:

    ```nginx
    add_header X-Robots-Tag "noindex, nofollow" always;
    fastcgi_hide_header X-Robots-Tag;
    ```

    Remove both. The second hides the header that our code puts on player profiles.

2. Flight pictures keep the header. Their file names hold the same secret code as the share link, and pictures from before the beta are still public. In place of the two lines:

    ```nginx
    add_header X-Robots-Tag $game_room_robots always;
    ```

    and at the top of the file, above `server {`:

    ```nginx
    map $request_uri $game_room_robots {
        default "";
        ~^/storage/flights/ "noindex, nofollow";
    }
    ```

    Nginx leaves out a header whose value is empty. A separate `location` block was rejected, because an `add_header` in it would drop the other security headers there.

3. Save. Forge tests and reloads Nginx. By hand:

    ```bash
    sudo nginx -t && sudo systemctl reload nginx
    ```

### Step 4: check from the outside

| Check                                                                                     | Expected                                                                                    |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Headers of `/`, `/privacy`, `/terms`, `/credits`, `/favicon.ico`, `/robots.txt`           | no `x-robots-tag`                                                                           |
| Headers of `/`                                                                            | `x-frame-options`, `x-content-type-options` and `strict-transport-security` are still there |
| Headers of `/storage/flights/anything.webp`, and of a real flight picture if there is one | `x-robots-tag: noindex, nofollow`                                                           |
| `/` in a private window                                                                   | opens without a password and offers no guest play                                           |
| `/site-password/check`                                                                    | `204`, so live matches can still connect                                                    |
| A public player profile, if there is one                                                  | still `noindex`                                                                             |

### Step 5: close the task (pull request 2, `Closes #2`)

Only after step 4 passes. `TODOS.md`: tick T05 and write what was done, which folder keeps the header, and how to close the site again (set `SITE_PASSWORD` and deploy).

### Failures

| What can go wrong                             | What happens                                          | What to do                                                        |
| --------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| The start page in HTML and in React differ    | The page changes as it loads                          | The shared fixture test fails before merge                        |
| The live file differs from our copy           | The two lines are not where we expect                 | Run `sudo grep -rin "x-robots-tag" /etc/nginx/`, which only reads |
| A mistake in the Nginx settings               | `nginx -t` refuses, and the old settings keep running | Fix the line                                                      |
| Another security header is removed by mistake | The site works with less protection                   | Step 4 checks the three that are there today                      |
| Forge writes the old line back later          | The site drops out of search again                    | Run step 4 again after a change to the site in Forge              |

### Tests

- `LandingTest`: with no public game, a new visitor and a returning guest get no guest button and see the sentence, in Swedish and English. The description and the text without scripts do not promise guest play. A signed-in player keeps the button.
- The case is added to `tests/Fixtures/landing/first-screen.json`, so `hero.test.ts` proves that React writes the same as the server. `landing.test.ts` covers the paragraph.
- The tests that exist prove the page with a public game. `tests/TestCase.php` swaps in a released Destination Göteborg, so the new tests must take that away, as `BetaTest` does.
- Seen in the browser at 375, 768 and 1440 px, in both languages.
- Before any change, on `main` in a clean worktree, `PublicPagesTest`, `SitePasswordTest`, `ProductionTest` and `LandingTest` gave 101 passed, 1 skipped, 0 failed. In the main folder 12 `LandingTest` tests fail. The likely cause is the running Vite dev server (`public/hot`), since the clean worktree has none.
- The server setting is outside the repository, so step 4 is its only check.

### Alternatives

- **Change nothing and close the issue.** Rejected: its own first check fails.
- **Only delete the header.** Rejected: it spreads the false guest promise and uncovers the flight pictures.
- **Send a different header from Laravel.** Rejected: Nginx adds its own on top, and static files never reach Laravel.
- **Block the flight pictures in `robots.txt`.** Rejected: that would also stop chat apps from showing the picture of a shared link.
- **Write the new start page text without looking at the game list.** Rejected: someone would have to remember to change it back at T35.
- **A scheduled check of the live headers.** Rejected: a new moving part for a setting that rarely changes.

### Trade-offs

The start page gets a second form to keep right in two places, HTML and React. Search visitors can arrive before there is a game for them. The server setting stays outside the repository, so no test guards it.

### What can't be undone

Search engines may list and keep copies of the start page, privacy, terms and credits. Putting the header back removes them only after the next crawl, which can take days or weeks. The privacy and terms pages show the owner's name and email address, which then become searchable. Everything else can be reverted.

### What's still uncertain

- Whether the live Nginx file still matches our copy from 2026-12-15.
- Whether the live site has a public player profile or a flight picture to check.

## Review record

- F1: fixed: the start page stops offering guest play while no game is public, and that is deployed before the header changes. T27 had already recorded that this must happen.
- F2: fixed: the header stays on `/storage/flights/`, and step 4 checks it.
- F3: fixed: Nginx was first called an inference. After approval our own notes confirmed it, so step 3 now names the exact lines.
- F4: fixed: "What can't be undone" says that the owner's name and email address become searchable.
