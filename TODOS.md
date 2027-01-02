# TODOS: Game Room

This file is the source of truth for planned work (see `.ai/rules/todos-and-issues.md`). Every task has a GitHub issue with a short description. Tick a task when its pull request is merged.

Design record: `docs/designs/game-room-platform.md`. For Four Fevers: `docs/designs/four-fevers.md`.

## Decisions already made

- The app is renamed **Game Room**. The current game is renamed **Destination Göteborg**, slug `destination-goteborg`, key `destination-goteborg`.
- Games are defined by a **code manifest per game**, synced into a `board_games` table by an artisan command. The manifest holds name, short description, SemVer version and stage (closed beta, beta or released). The table adds `created_at` and `updated_at`.
- The existing `games` table keeps its name and keeps meaning "one played match". It gets a `board_game_key` column. The model stays `App\Models\Game`.
- Beta access is a per-user flag that admins tick. The stage of a game lives in its manifest: only admins see a game in closed beta, and only users with beta access a beta game.
- The landing page is **hybrid**: photoreal pre-rendered table stills plus a light moving layer. It is cutouts moved with CSS, not three.js (T18).
- Card art is a **new set of 9 original watercolour illustrations** in the style of the approved mockup (`~/.gstack/projects/bjorkgard-destination/designs/mockup-20261214/variant-A.png`). It is not cropped from the mockup.
- `main` is guarded on GitHub by the ruleset `Protect main` (`.github/rulesets/protect-main.json`, T04) and locally by committed git hooks.

## Phase 0: Process and tooling

- [x] **T01 Add project rules** [#3](https://github.com/bjorkgard/destination/issues/3)
      `.ai/rules/` with index, design quality, English routes, game modules and versions, avatars, TODOS and issues, git workflow.
- [x] **T02 Install and set up graphify** [#4](https://github.com/bjorkgard/destination/issues/4)
      Global CLI installed. `graphify claude install` wrote the `## graphify` section to `CLAUDE.md`. `graphify hook install` added the post-commit rebuild hook. First graph built in `graphify-out/` (git-ignored).
- [x] **T03 Local guard for `main`** [#5](https://github.com/bjorkgard/destination/issues/5)
    - Add a committed hooks folder (`.githooks/`) with `pre-commit` and `pre-push` hooks that refuse commits on, and pushes to, `main`.
    - `composer setup` (and a `composer hooks` script) runs `git config core.hooksPath .githooks`.
    - `.githooks/` also has pass-through `post-checkout`, `post-commit` and `post-merge` hooks that run the same-named hook from `.git/hooks/` (graphify), since `core.hooksPath` disables that folder.
    - Add `.github/pull_request_template.md` with a checklist: TODOS task ticked, issue linked (`Closes #N`), game version bumped if a game changed, screenshots for visual changes.
    - Done when: `git push origin main` from a fresh clone after `composer setup` is refused with a clear message, and a push of a feature branch works.
- [x] **T04 Server-side protection for `main`** [#6](https://github.com/bjorkgard/destination/issues/6)
      Applied 2026-12-17 after the repository was made public (ruleset id 29816403). The committed ruleset is `.github/rulesets/protect-main.json`:
    1. Run `gh api --method POST repos/bjorkgard/destination/rulesets --input .github/rulesets/protect-main.json`. (Or in `https://github.com/bjorkgard/destination/settings/rules` choose **New ruleset > Import a ruleset** and pick the file.)
    2. The ruleset targets the default branch with no bypass actors. It blocks deletion and force pushes, requires a pull request (0 approvals for a solo developer, 1 once there is a team; stale approvals dismissed) and requires the `ci` check from `.github/workflows/tests.yml` on an up-to-date branch. Change rules in the JSON file, then update the live ruleset with `gh api --method PUT repos/bjorkgard/destination/rulesets/<id> --input .github/rulesets/protect-main.json`.
    3. Done when: `gh api repos/bjorkgard/destination/rulesets` lists `Protect main` as active, and `git push origin main` is refused.
- [x] **T05 Open the site to the public (remove site password)** [#2](https://github.com/bjorkgard/destination/issues/2)
    - Plan: [docs/designs/t05-open-the-site.md](docs/designs/t05-open-the-site.md). Open since 2026-12-28: no password is asked, and search engines may list the public pages.
    - While no game is public, the start page says so and offers no guest play. The guest button comes back by itself when a game is released.
    - The Nginx settings in Forge still send `X-Robots-Tag: noindex, nofollow` for `/storage/flights/`, since those file names hold the secret code of a shared link. Keep that when the settings change.
    - To close the site again: set `SITE_PASSWORD` in Forge and deploy.

## Phase 1: Platform foundation

- [x] **T06 Rename the app to Game Room** [#7](https://github.com/bjorkgard/destination/issues/7)
    - `APP_NAME` in `config/app.php` and `.env.example`, `VITE_APP_NAME` default in `resources/js/app.tsx`, title fallback in `resources/views/app.blade.php`, aria-label in `resources/js/components/legal-links.tsx`, `lang/sv.json` ("About Destination"), OG texts, favicon/logo text.
    - Legal markdown (`resources/markdown/{privacy,terms,credits}.{sv,en}.md`): platform name Game Room; game name Destination Göteborg where the text is about the game. The session cookie becomes `game-room-session` (users are logged out once; the `guest` cookie is unchanged, so guest games are kept). Update the privacy text to the new cookie name.
    - Tests that use `destination.test` keep working (`tests/Feature/Games/DestinationGoteborg/RenderCityStillsCommandTest.php`).
    - Done when: `grep -ri "destination" app config lang resources routes` shows only the game name "Destination Göteborg" or its slug.
- [x] **T07 Game catalog: manifest, registry and `board_games` table** [#8](https://github.com/bjorkgard/destination/issues/8)
    - Contract `App\Games\Contracts\GameManifest` (key, slug, name, translated short description, version, stage, min/max players, avatars, routes file).
    - `App\Games\GameRegistry` lists manifests from config (`config/games.php`).
    - Migration and model `BoardGame` (`key` unique, `slug` unique, `name`, `description`, `version`, `is_beta`, timestamps).
    - Command `games:sync` creates or updates manifests in `board_games`. It rejects a version that is not SemVer `X.Y.Z` or that is lower than the stored one, unless run with `--allow-downgrade` (the rollback step). `composer setup` and deploy run it, after `config:cache` and `migrate --force`.
    - A game's key and slug never change once synced; the slug `general` is reserved. A game missing from the registry gets `retired_at`, never deleted.
    - Tests: sync creates and updates rows, `updated_at` changes only when the manifest changed, bad versions fail.
    - Follow-up (P2, skipped at ship review): in `games:sync` failure output, escape manifest values with `OutputFormatter::escape()`, so console tags such as `<info>` print as text and a bad tag cannot crash the failure list. Print the collected failures and a `-v` hint on `[db.write]`. Make the "restores a retired row with changed fields" test assert the stored name and version.
- [x] **T08 Move Destination into the Destination Göteborg module** [#9](https://github.com/bjorkgard/destination/issues/9)
      Blocked by: T07.
    - Move `app/Game/*` to `app/Games/DestinationGoteborg/`. Move the game controllers, actions, requests and resources into the module, except `AttachGamesController`, which stays in the platform. Move `resources/js/pages/games|rooms|flights` to `resources/js/games/destination-goteborg/pages/`. Move game-only components and libraries there too; a file moves only when everything that imports it also moves.
    - The 3D city code and `resources/maps/*` stay in the platform: the landing page, the player profile and the tile commands use them.
    - Module page names are their path under `resources/js/games`, for example `destination-goteborg/pages/games/show`.
    - Manifest: name "Destination Göteborg", short description (sv and en), version `1.0.0`, not beta, 1 to 5 human players.
    - Migration: `games.board_game_key` (string, indexed, default `destination-goteborg`) and `games.board_game_version` (nullable, set when a match starts).
    - The job classes `LetBotAct` and `EndTurnAtDeadline` keep their names this release, so jobs already in the queue keep working.
    - Platform files that still import the module are listed in an allowlist test, each with a reason. A second test failed when more than one non-beta game was registered; it was removed when the player profile began to count each game (T22).
    - Keep game logic unchanged. Done when: the full test suite passes with only moved namespaces and paths, and a golden test shows that `php artisan game:simulate --seed=1 --games=8` and a per-step state trace are unchanged.
    - Deploy: run `config:cache`, `route:cache`, `migrate --force`, `games:sync`, then `queue:restart` (workers still hold the old class map); after deploy, check that `destination-goteborg` is the only active game.
- [x] **T09 English, namespaced routes** [#10](https://github.com/bjorkgard/destination/issues/10)
      Blocked by: T08.
    - Platform: `/lobby`, `/players/{handle}`, `/flights/{flight}`, `/city/positions`, `/site-password`, `/language`, `/privacy`, `/terms`, `/credits`.
    - Game: `/games/destination-goteborg` (front page), `/games/destination-goteborg/how-to-play`, `/games/destination-goteborg/play` (new solo game), `/games/destination-goteborg/rooms`, `/rooms/{room:code}`, `/rooms/{room:code}/seats`, `/seats/{seat}`, `/rooms/{room:code}/start`, `/games/destination-goteborg/matches/{game}` plus `/state`, `/actions`, `/seat`, `/flight`, `/flight/register`. Route names follow, for example `destination-goteborg.rooms.show`.
    - The game's routes file is loaded from its manifest.
    - 301 redirects from the old shareable URIs: `spelare/{handle}`, `flyg/{flight}`, `spel/rum/{code}`, `spel/{game}`.
    - Regenerate Wayfinder, update every link, update tests. Done when: `php artisan route:list --except-vendor` shows no Swedish segment, and redirect tests pass.
    - Loading a game's routes file from its manifest tolerates a bad manifest class-string: log it and skip that game, never fail the whole app boot (deferred from the T07 and T08 reviews).
    - Done in PR #51 (v0.4.0.0). Shared flights live at `/games/destination-goteborg/flights/{flight}`, inside the game's prefix, not at the root. `/lobby` and the `/games/destination-goteborg` front page stay with T20 and T21.
    - Ten GET-only 301 redirects: the four above plus `spel`, `spel/rum`, `spel/sa-spelar-du`, `integritet`, `villkor` and `kallor`. An old POST gets 405.
    - The old Nginx check path `losenord/kontroll` stays one release as `site-password.check-legacy`, beside `/site-password/check`; remove it once Nginx asks the new path.
    - Allowed Swedish segments in `route:list`: the redirect routes and `site-password.check-legacy` only (the denylist test exempts exactly these).
- [x] **T10 Version-bump guard, changelog and adding-a-game guide** [#11](https://github.com/bjorkgard/destination/issues/11)
      Blocked by: T08.
    - CI step: if a pull request changes files in a game module, it fails unless that game's manifest version increased and its `CHANGELOG.md` has an entry.
    - `app/Games/DestinationGoteborg/CHANGELOG.md` starts at `1.0.0`.
    - `docs/adding-a-game.md`: step by step, from an empty module to a listed game, including the 2-avatar limit, stage, routes, tests and version.
    - Consider a `make:game` scaffold command alongside the guide (deferred from the T07 review).
    - From the T08 review: the guide names Destination Göteborg as the reference module. Make the command names consistent (`game:simulate`, `game:play-overdue`, `games:sync`, `map:stills`) or document why they differ. Derive a game's page layout and console commands from the registry instead of hard-coding them in `resources/js/app.tsx` and `bootstrap/app.php`.
- [x] **T11 User roles and admin gate** [#12](https://github.com/bjorkgard/destination/issues/12)
    - `App\Enums\Role` (`Player`, `Admin`), `users.role` column defaulting to `Player`.
    - Gate `admin`, middleware alias for admin routes.
    - Command `users:make-admin {email}` (and `--revoke`).
    - Tests: only `Admin` passes the gate; the command changes only the given user.
    - The alias is the middleware group `admin`: `auth`, `verified`, `EnsureHasHandle`, `can:admin`. Guests, unverified users and users without a handle are redirected; only a verified player with a handle gets 403.
- [x] **T12 Beta access enforced on the server** [#13](https://github.com/bjorkgard/destination/issues/13)
      Blocked by: T07, T08.
    - `users.has_beta_access` boolean, default false. Guests never have it.
    - `BoardGamePolicy::view` and `play`; scope `BoardGame::visibleTo(?User)`.
    - A middleware on every game route group answers 404 when the game is not visible to the user. The same check guards room codes, match pages, state polling, actions, broadcast channels and flight share links.
    - Tests: guest, user without beta and user with beta, for the lobby list, the front page, a direct match URL, a room code and a broadcast channel.
    - Decided in the T07 review: access reads `stage()` from `GameRegistry` by key, not `board_games.is_beta`, and denies access (404) when the manifest is missing or cannot be resolved. Test a stored public row whose current manifest is beta.
    - Also guard the public broadcast channel (`app/Events/GameChanged.php`) and public flight preview images (`app/Games/DestinationGoteborg/Actions/DrawFlightPreview.php`) for beta games.
    - Add a read-only readiness check that fails when registered manifests and active `board_games` rows disagree, so a deploy that never ran `games:sync` is not silent.
    - Moved from T08: game descriptions must not reach users who cannot see the game. `HandleInertiaRequests` shares the whole locale dictionary, so serve catalog descriptions from a server-only or allowlisted translation source. A broken or missing manifest must never cause beta text to be sent.
    - The lobby list is tested through `BoardGame::visibleTo()`, since the lobby comes with T20. T20 also looks up the Swedish descriptions in `lang/sv/games.php`, with the manifest's English as fallback.
    - Deploy: the owner adds `games:sync --check` after `games:sync` once, and checks that the script stops at a failed command and that the Reverb keys are set. The full order and the accepted limits are in `docs/adding-a-game.md`.
- [x] **T13 Admin: users and beta access** [#14](https://github.com/bjorkgard/destination/issues/14)
      Blocked by: T11, T12, T16.
    - `/admin/users`: paginated, searchable list (handle, email, created, games played, role, beta access).
    - A checkbox per user ticks or unticks beta access with an optimistic update.
    - Only admins reach it (403 for others, link hidden in the menu).
    - The Admin link is a row in `menuRows` in `resources/js/components/shell/menu-rows.ts`, for admins only, at every width. The server's `admin` middleware stays the guard.
    - Tests: admin can toggle, non-admin gets 403, toggle is idempotent.
    - Not built: a way for an admin to remove a retired `board_games` row, which frees its slug (deferred from the T07 review). It waits until a game is retired.
    - Every change of beta access is one info line in the log, with the IDs of the admin and the user and the new value.
- [x] **T37 Decouple the platform from Destination Göteborg** [#46](https://github.com/bjorkgard/destination/issues/46)
      Blocked by: T08.
    - Platform code still assumes one game: `App\Models\Game` casts state to Destination's `GameState`, scores results and dispatches its jobs; `PlayOverdueTurns` and `CleanGames` act on every match. Route these through the game's manifest (or a game contract it returns) by `board_game_key`.
    - Move `App\Jobs\LetBotAct` and `App\Jobs\EndTurnAtDeadline` into the module once no old jobs remain in the queue.
    - Shrink the T08 allowlist test to the files that truly belong to the platform, and remove the "one non-beta game" test.
    - `resources/views/app.blade.php` picks the page file by the `destination-goteborg/` prefix; make it generic for any module.
    - Must be done before a second game is registered.

- [x] **T38 End old access when a password is reset** [#54](https://github.com/bjorkgard/destination/issues/54)
    - A completed password reset ends all the account's sessions and removes all its passkeys.
    - A password change in settings ends the account's other sessions, keeps the current one and leaves passkeys alone.
    - A login waiting at the two-factor challenge is refused when the password has changed since the password step.

- [x] **T39 Clear a player's page data from browser history on log out** [#64](https://github.com/bjorkgard/destination/issues/64)
    - After log out, Back must not show any page data of the player who logged out. Today Inertia keeps each page's props in history state, so `/settings/profile` can show the name and email again on a shared computer.
    - Encrypt history for pages behind log in and clear it on log out. Inertia v3 offers history encryption (globally in `config/inertia.php` or per response) and clearing; check the current documentation for the exact API first.
    - Done in T13: the admin pages ask for encrypted history, and log out and account deletion clear it, in the browser and on the next page from the server. Done in T39: `HandleInertiaRequests` encrypts the history of every page a signed-in player gets, public ones too, and sends it with `no-store`.
    - Encrypted history needs a secure context (HTTPS or localhost).
    - Tests: authenticated responses ask for encrypted history, and the page after log out clears it. Checked by hand in Chromium: log in, open settings, log out, press Back; no name or email appears.
    - Found in the T16 plan review; kept out of T16 because it touches every page behind log in.

## Phase 2: Design language

- [x] **T14 Design language spec** [#15](https://github.com/bjorkgard/destination/issues/15)
    - `docs/design/design-language.md`: the "game table" look for the whole platform. Materials (wood, felt, paper, brass, enamel), colour tokens (light and dark), typography, light direction, shadow and depth scale, corner radii, motion principles and timings, sound (none for now), reduced-motion behaviour, and a per-page mood (landing, lobby, auth, settings, admin, in-game).
    - Uses `.ai/rules/design-quality.md` and the approved mockup direction (dramatic light, large type, illustrated cards).
    - Done when: every later design task can take its tokens and primitives from this spec.
- [x] **T15 Tactile UI primitives** [#16](https://github.com/bjorkgard/destination/issues/16)
      Blocked by: T14.
    - Tailwind tokens and React components in `resources/js/components/table/`: `TableSurface`, `PaperPanel`, `TactileButton`, `PlayingCard` (front/back, flip, lift on hover), `Piece`, `Die` (with roll), `Token`, `ScoreTrack`, plus effect helpers (spring, drop-and-settle, glow) that honour `prefers-reduced-motion`.
    - A dev-only preview page showing every primitive.
    - Start with a trial of the lamp on a mid-range phone (section 3 of `docs/design/design-language.md`), then all of its section 13: tokens, the font change to Familjen Grotesk, evening pages, `.game` kept as it looks today, reduced motion for the whole platform.
    - A Pest contrast test that reads the colours from `app.css` (section 14).
- [x] **T16 Platform shell** [#17](https://github.com/bjorkgard/destination/issues/17)
      Blocked by: T15.
    - Replace the starter-kit sidebar/header layouts with a Game Room shell: logo, lobby link, user menu (settings, admin for admins, log out), language switch, guest state ("Playing as guest", sign-up prompt).
    - Used by lobby, settings and admin.
- [x] **T41 README, logo and icons** [#77](https://github.com/bjorkgard/destination/issues/77)
    - The logo is a hanging lamp whose light forms a pawn. Its drawings and export script are in `resources/art/logo/`, and its rules are under "Logo" in `docs/design/design-language.md`.
    - The bar, log in, the browser tab and the phone icons use it. `tests/Feature/IconsTest.php` checks the files.
    - `README.md` shows the game first, then how to run it. The setup was followed in a fresh clone, and `composer setup` now fills blank keys and keeps those that are set.
    - When the look of the match changes (T28, T30, T31, T33), take new pictures for `docs/images/`.

## Phase 3: Landing, lobby and auth

- [x] **T17 Landing page art** [#18](https://github.com/bjorkgard/destination/issues/18)
      Blocked by: T14.
    - Photoreal stills of a wooden game table in warm light with Destination Göteborg's own objects: a tram card, a ferry card, a ticket, a piece of route board and a painted wooden tram. Stills in wide and tall crops, AVIF and WebP, 2 sizes each.
    - Done, the stills: `public/landing/destination-goteborg/`, with the scene script, its sources and the two card drawings in `resources/art/landing/`. The preview is `/dev/landing` (local and testing only).
    - Done, the tiles: wood, felt and paper for the whole platform in `public/materials/`, with their script and sources in `resources/art/materials/`. Section 2 of `docs/design/design-language.md` says how to lay them. T40 lays wood and felt.
    - Original art only. Record its source and licence in the credits page.
- [x] **T40 Lay the wood and felt tiles on `TableSurface`** [#73](https://github.com/bjorkgard/destination/issues/73)
      Blocked by: T17.
    - The wood and felt tiles from T17 lie over the flat colours, which stay complete if a tile fails to load. The `plain` material gets no tile, and neither do sheets.
    - No tile in forced colours or with `prefers-contrast: more`.
    - Paper on `PaperPanel` is a separate decision.
- [x] **T18 Landing page** [#19](https://github.com/bjorkgard/destination/issues/19)
      Blocked by: T15, T17, T21.
    - Done, the still page: `/` with the hero, **Play as guest**, **Log in**, the sign up line, what Game Room is and the public games. `welcome.tsx` is gone. The first screen is in the HTML (`resources/views/landing.blade.php`), and the scripts wait for the picture.
    - Done, the moving layer: the four green trams in front roll, the two cards lift, and the light leans towards the pointer. It is cutouts moved with CSS (`resources/js/components/landing/layer.tsx`), without three.js. Its rules:
        - **Pictures:** nine pieces for each of the four sizes of the stills, in `public/landing/destination-goteborg/layer/`: the empty table, each card, each card's shadow, and each tram with its shadow. A card's shadow is a piece of its own that stays on the table. AVIF only, since the still under them has the WebP. At most 400 KB for one visitor, and 550 KB for the 2560 pictures. `scene.py` renders them, `layer.py` cuts and measures them, and `SOURCES.md` has their row. A change of the still means making them again.
        - **Movement:** a tram rolls a quarter of its own length with the time `move` when it is pressed, and back at the next press. Three of them roll away from the cards, and the third towards them, or it would run into the second. A card rises 18 px (for a still drawn 1280 px wide, else to scale) with the time `lift` and goes back when the pointer leaves. The light shifts at most 4% of the table's width; no object or shadow moves with it, and it never reaches the text zones of `crops.json`.
        - **Answers:** what can be pressed is at least 44 px. The text and its links win where they overlap an object. A lifted ferry card stays under the tram card, which answers where they overlap. On touch only the trams answer, and a press never stops scrolling.
        - **Decoration:** hidden from screen readers and out of reach of the keyboard. No action depends on it.
        - **Coming and going:** it loads after the first paint, and all its files are decoded before it lies over the still, at rest. A new window size or a removal cuts straight to the still. One file that fails means no layer.
        - **Not loaded** with reduced motion, data saving or forced colours, or when the browser has fallen back from the city.
        - **Slow devices:** three movements in a row under 30 frames a second, not counting the first, remove it until the page is opened again. It reads the city's fallback mark and never writes it.
    - Released together with T19.
    - LCP under 2.5 s on a mid-range phone, measured with Lighthouse and `--throttling-method=devtools`. 2026-12-23, local production build, 0.93 s on a computer (median of five), and 2.05 s on a phone (six runs). 2026-12-24, with the moving layer: 0.14 s on a computer (median of three) and 2.06 s on a phone (median of five), no layout shift. A proxy in front must send `Content-Length` for the picture. Without it Chrome first counts the picture when React draws it, and reports 3.95 s.
- [x] **T19 Play as guest and post-login redirect** [#20](https://github.com/bjorkgard/destination/issues/20)
      Blocked by: T20.
    - **Play as guest** creates the guest identity (`IdentifyGuest` cookie). With exactly one public game it opens that game's front page, otherwise the lobby. **Continue as guest** and **Play as** a player always open the lobby. A guest picks a display name the first time they join a game, as today.
    - Fortify `home` and every login, register and 2FA success path redirect to `/lobby`. `/dashboard` redirects to `/lobby`.
    - Tests for both paths.
    - Done: the button leads to `/play-as-guest`, which sets the cookie and goes on. `/dashboard` is a 301 without its query. The lobby also has a line that asks a player with an unconfirmed email to confirm it.
- [x] **T20 Lobby** [#21](https://github.com/bjorkgard/destination/issues/21)
      Blocked by: T07, T12, T16, T22.
    - `/lobby` for guests and users: the player's statistics (totals and per game), the list of games visible to them (name, short description, version, beta badge, last played), click opens the game's front page.
    - Settings link for signed-in users only. Guests see a "create an account to keep your stats" prompt.
    - The Lobby link in the bar is one `pageLinks()` entry in `resources/js/components/shell/page-links.ts`.
    - Done, and also: matches that are not finished and rooms that wait, on each game's box. "Your turn" is not shown.
    - For T19: a guest without the `guest` cookie sees the lobby too, and the visit sets no cookie. `/lobby` has the middleware `EnsureHasHandle` and a limit of its own, `lobby`.
    - For T21: a game opens at `<slug>.show`. The results screen has no "Back to lobby" link.
    - For a new game: a lid picture is four files in its module, added when it is released, see `docs/adding-a-game.md`. The preview with made-up games is `/dev/lobby` (local and testing only).
- [x] **T21 Destination Göteborg front page** [#22](https://github.com/bjorkgard/destination/issues/22)
      Blocked by: T08, T09.
    - Move today's landing content (3D city fly-over with light phases, `CityBackdrop`, stills mode) to `/games/destination-goteborg`.
    - Actions: play against bots, create a room, join with a code, how to play. Shows version and short description.
    - Done: `/games/destination-goteborg` is the front page, with the city, the four actions, the version and the description (game 1.4.0). A room code is entered on the page itself.
- [x] **T22 Per-game statistics** [#23](https://github.com/bjorkgard/destination/issues/23)
      Blocked by: T08.
    - `SummarizeGames` groups by `board_game_key`, returns totals across games and per game.
    - Guest stats come from seats with the guest's `guest_hash`.
    - Done, the profile part: the profile (`/players/{handle}` and `/profile`) counts every game, and a selector shows one game's own statistics.
    - Done: `SummarizeGames` also takes a guest hash; the lobby (T20) shows the guest statistics.
    - Tests: two games' seats are not mixed; guest stats only show the guest's own seats.
- [x] **T23 Auth pages redesign** [#24](https://github.com/bjorkgard/destination/issues/24)
      Blocked by: T15.
    - login, register, forgot-password, reset-password, verify-email, confirm-password, two-factor-challenge, choose-handle, attach-games and site-password in the new design language. Passkey flows keep working.
    - Done when: every auth page was checked on desktop and phone, and `tests/Feature/Auth` passes.
    - Done: each page is one sheet on the wooden table in `resources/js/layouts/auth-layout.tsx`, inside the platform's frame. The site password page has the same sheet under a bar without links, and is evening unless the visitor chose Light.
    - Avatars are chosen on tiles, also on the profile settings page.
    - For T24: `SheetField` in `resources/js/components/table/sheet-field.tsx` is the field on a sheet, and `AuthForm` in `resources/js/components/auth/auth-form.tsx` says when a request fails and moves the focus to the first wrong field.
- [x] **T24 Settings pages redesign** [#25](https://github.com/bjorkgard/destination/issues/25)
      Blocked by: T16.
    - profile, security (password, 2FA, passkeys), appearance, inside the platform shell.
    - Done: each topic is a sheet of its own on the plain table (`SettingsTopic`), and the lamp follows the keyboard focus between them (`resources/js/layouts/settings/layout.tsx`). "Saved." stands beside the button instead of in a corner message.
    - Done, and also: removing a passkey can be tried again after a failure, the QR code is dark on white in the evening too, the setup key and its copy button have names, and what could not be loaded for two-factor has "Try again".
    - For other pages: `SheetDialog` is the dialog and `SheetChoice` the choice between a few, both in `resources/js/components/table/`.
- [x] **T42 A landing page for each game, shown at random** [#84](https://github.com/bjorkgard/destination/issues/84)
      Blocked by: T18. Before a second game is released.
    - `/` has one version for each published game, and every page load shows one of them at random. Rule 7 in `.ai/rules/game-modules.md` says what a version must have. Destination Göteborg's (T17, T18) is the first.
    - The server chooses, and the first screen in the HTML and the page itself show the same version. Only games that every visitor may see take part. With one such game the page is as today.
    - What belongs to a scene comes from its game: the stills, the zones of `crops.json`, the pieces and the credits. The platform page names no game, and a game is added without changing it.
    - The heading, the ways in, the list of games, the limits for bytes and speed, and the still for those who want no motion are the same for every version.
    - A beta game has no public file and is never chosen.
    - Decide: which picture a shared link to `/` shows, since a preview is fetched once and kept.
    - Tests: only published games are chosen, each of them can be, the server and the page agree, and a beta game leaves no trace.
    - While Destination Göteborg is in closed beta (until T35) there may be no published game.
    - Plan: `docs/designs/t42-landing-per-game.md`.
    - Done: a game's table is files in its own folders, listed in `docs/adding-a-game.md`. The server picks one of the published games' and sends it as a prop, which the HTML and the page both print. A shared link always shows the first published game's. While none is published, `/` shows the scene marked as the fallback, Destination Göteborg's.

## Phase 4: Avatars

- [x] **T25 General avatar structure** [#26](https://github.com/bjorkgard/destination/issues/26)
      Blocked by: T07.
    - Avatar registry with namespaced keys (`general/<name>`, `<game-slug>/<name>`). The general set is defined in the platform. Games declare at most 2 avatars in their manifest (test enforces it).
    - Migration: `users.avatar` already holds 255 characters, so it is not widened; map today's 12 Göteborg avatars. The 2 kept for Destination Göteborg: `destination-goteborg/herring-gull` and `destination-goteborg/crane` (Eriksbergskranen). The other 10 map to null (the player's initial shows until they pick again).
    - Choosers in choose-handle and settings list general avatars first, then game avatars visible to the user.
- [x] **T26 Avatar artwork** [#27](https://github.com/bjorkgard/destination/issues/27)
      Blocked by: T14, T25.
    - 12 general avatars (board-game themed) and the 2 Destination Göteborg ones, as SVG. `PlayerAvatar` renders the art, falling back to the initial.

## Phase 5: Destination Göteborg redesign

- [x] **T27 Board and table design spec** [#28](https://github.com/bjorkgard/destination/issues/28)
      Blocked by: T14.
    - `app/Games/DestinationGoteborg/docs/table-design.md` (or the module's docs folder): composition of the game screen as a table (board in the centre, own hand fanned at the bottom edge, draw pile and face-up row beside the board, opponents' seats along the top and sides, score track around the board). Inspired by the reference game's composition, hierarchy and tactile feel, without copying it.
    - Information audit: what a player needs on the board at all times (route colour or type, length as slots, owner) and what moves to hover or selection (points, parallel route, line badge, station names in dense areas).
    - Desktop and phone layouts.
    - Decided: points and the parallel rule move to the picked route. The line badge was to stay on every free route in the detail view; on 2026-12-26 the owner removed it, because players read its number as how many cards the route costs. The colour is enough on the board; hover, the routes list and the slip name the type.
    - Also: the game went back to beta (1.7.0), and to closed beta, for admins only, in 1.19.0.
- [x] **T28 Illustrated board map of Göteborg** [#29](https://github.com/bjorkgard/destination/issues/29)
      Blocked by: T27.
    - Replace the hand-drawn `Land` and `PARKS` background with a board-game style illustrated map: Göta älv and the harbour, islands, hills, parks, districts lettered like a printed board, compass rose, cartouche with the game name, paper texture and a printed board edge.
    - Route lines stay on top and stay readable (contrast checked against the map).
    - Done: `resources/art/destination-goteborg/board.py` draws the map from the game's own map data, and `components/game/board-ground.tsx` in the module lays it under the routes. The old flat map stays under it as the fallback. The edge is a plain frame until T33 prints the score track on it.
    - Left out: the names Majorna and Slottsskogen, which found no room between the routes.
- [x] **T29 Readable routes** [#30](https://github.com/bjorkgard/destination/issues/30)
      Blocked by: T27, T28.
    - Routes drawn as chains of slots with a casing so they stand out from the map. Fewer always-visible labels per the T27 audit; full details (length, points, type, parallel route) in a hover/selection card.
    - Keeps a non-colour signal for every vehicle type.
    - Done: each route is a chain of steps on one dark bed, with the shorter route on top where routes meet and five lines moved a little. Picking a route you can claim darkens the rest of the board, and one slip has its type, cars, points, parallel rule and payment. A mouse gets its name, type, cars and points as a small text.
    - Left out: the lasting letters of the trips, which T32 does together with the tickets, and the lamp's light and the shade beside the board, which T33 does.
- [x] **T30 3D placed pieces** [#31](https://github.com/bjorkgard/destination/issues/31)
      Blocked by: T15, T29.
    - A claimed route shows one piece per slot in the owner's colour with depth (gradient body, top highlight, contact shadow), plus a pattern per player so colour is not the only signal and the marker with the shape of the owner's seat.
    - Claiming plays a drop-and-settle animation, piece by piece. Reduced motion shows the final state.
    - Done when: in a screenshot of a 4-player game, every claimed route and its owner can be named without hovering.
    - Done: one piece per step with the pattern of the seat, and markers that shrink or give way in the overview. In a game for four, 30 of 30 routes and owners were named from a greyscale picture.
    - Left out: avatars, which the page gets for the seats in T33.
- [x] **T31 New card artwork** [#32](https://github.com/bjorkgard/destination/issues/32)
      Blocked by: T14.
    - 9 original high-resolution watercolour illustrations: 6 trams (lines 1, 2, 3, 4, 5, 8), ferry, bike, taxi. Style of the approved mockup cards (variant-A), with no Västtrafik logo, name or livery copied.
    - Delivered as AVIF/WebP in 2 sizes in the module's art folder; replaces the SVG `card-art` components, keeping the line number or symbol on every card.
    - From T17: two cards exist, the line 1 tram and the ferry, in `resources/art/landing/cards/`. At 24 px high their fine lines blur, so compact cards need a simpler crop. Moving them into the game raises the game's version.
    - Record the source and licence in the credits page.
    - Done: nine drawings, AVIF and WebP in 2 sizes, in the module's `cards/`, shown by `CardArt`. The pictures in the hand are 44 px high. Prompts and sources are in `resources/art/destination-goteborg/`.
    - Left out: the 6% border, the fan, the piles, the animation and the card back, which wait for T32 and T34.
- [x] **T32 Cards on the table** [#33](https://github.com/bjorkgard/destination/issues/33)
      Blocked by: T27, T31.
    - The hand is a fan of real-looking cards with the art large enough to see; grouped by type with a count. The face-up row and draw pile sit on the table. Trip cards look like tickets with a mini map.
    - Draw animations from pile and row into the hand.
    - From T29: each trip you hold has one lasting letter, the same on its ticket and its pins on the board (section 6 of `table-design.md`).
    - Done: the hand is a fan of the types you hold, with counts, also under the piles on a phone. Decks and open cards lie on felt, a drawn card flies to the hand, and trips are tickets with a mini map and a letter that lasts.
    - Left out: one table for the whole page, with the paying cards lit and slips for drawing and keeping trips (T33). Cards of other players flying, a card that turns over in the air and sounds (T34).
- [x] **T33 Cohesive game screen** [#34](https://github.com/bjorkgard/destination/issues/34)
      Blocked by: T27, T29, T32.
    - Rebuild `games/show` (now in the module) as one table scene: board, hand, piles, opponents' seats (avatar, name, cars left, card count, score), turn indicator and timer, all on the same surface. No dashboard panels.
    - Phone layout from T27. Existing game flow, guide and announcements keep working.
    - Done: the match is one table without tabs, with seats that show avatars on a press, a lamp on whose turn it is and on the picked route with its paying cards, one slip for a claim, sheets for routes, trips, the log and leaving, a score frame round the board on large screens, a "Show move" marker, and the guide and the result on the same table.
    - Left out: effects and movement (T34), the full-screen flight, which shares its look with the flight page, and the call when it is your turn, which the owner declined.
- [x] **T43 Untangle the lines on the board** [#101](https://github.com/bjorkgard/destination/issues/101)
    - Step 1: routes taken by others are thin, plain and dimmed, your own are bright, and every line stops before the station.
    - Step 2: the stations in the centre stand further apart, and the drawn map follows them. Rules, routes, lengths and trips do not change.
    - Plan: `docs/designs/t43-untangled-board.md`.
    - Done: others' routes are thin, plain and at 60%, yours are bright, and every line stops before the station. Stations are at least 85 units apart, no drawn lines cross, each line keeps 40 units from stations it does not serve, no name lies on a line, and every name is nearest its own station, by at least 3 units and for Brunnsparken by 6. The smallest angle between two lines is 14.4 degrees, against 19.3 before, and 11 pairs are under 30, against 13. At the smallest scale of the detail view at least 49% of every step shows while all routes are free, and at least 60% of all but four. In the worst mix of owners it is at least 45%, whether the step is free, yours or another player's.
    - Also done (owner, 2026-12-26): free routes have no number and no icon on the board.
    - Left out: the start page pictures, which show the older layout.
- [x] **T34 Effects pass** [#35](https://github.com/bjorkgard/destination/issues/35)
      Blocked by: T30, T33.
    - Turn change, card draw, route claim, trip completed, last round and final scoring effects, linked to the end-of-game flight. Every effect has a reduced-motion version.
    - Done: the turn's ring lands and your hand rises, the cards that others draw and the points for a route travel to their seats, a completed trip lights its ticket and is told in a toast, the last round lights the table, and at the end brass lands on the winner, everyone else is told their best thing and the trip points travel into the scores. With reduced motion the results and texts show without movement. Plan: `docs/designs/t34-effects-pass.md`.
    - Measured at 59.8 frames a second with the processor slowed four times, in a production build with software graphics. Never tried on a real phone.
    - Left out: sound, playback, sliding score markers, "Anna is here" and the personal record.
- [ ] **T35 Release Destination Göteborg 2.0.0** [#36](https://github.com/bjorkgard/destination/issues/36)
      Blocked by: T10, T34, T83, T84, T85.
    - Bump the manifest to `2.0.0`, write the changelog entry, run `games:sync`.
    - Decided by the owner on 2026-12-31: the game is in closed beta while the redesign is built, so only admins see it. Before that it was in beta (T27). Plan: `docs/designs/closed-beta-stage.md`.
    - At release: set `stage()` to `GameStage::Released`, remove the test binding (`tests/TestCase.php`, `PublicDestinationGoteborg` and `BetaTest.php`) and the README note.
    - Visual QA with screenshots at 375, 768 and 1440 px, an accessibility check (keyboard, contrast, screen-reader labels) and the full test suite.

## Phase 6: Manual and optional

- [ ] **T36 Rename the repository, folder and local domain** [#37](https://github.com/bjorkgard/destination/issues/37)
      Manual, optional. Rename the GitHub repository to `game-room` (Settings > General > Repository name), update the git remote (`git remote set-url origin git@github.com:bjorkgard/game-room.git`), rename the Herd folder, and update `APP_URL`. Update the issue links in this file.

## Phase 7: Four Fevers, decisions

A co-op game with our own map, words and art: name Four Fevers, slug `four-fevers`, folder `FourFevers`. Design record: `docs/designs/four-fevers.md`. Rules: `app/Games/FourFevers/docs/rules.md`.

For every task from T46 on: the game stays in beta, a change to the module bumps its version and changelog, new text exists in Swedish and English, tests cover the behaviour, and a visual change is looked at on computer and phone. A task marked **Changes Game Room** does not start before the owner has said yes in its issue. Open questions are answered before the task starts, and the answer is written here.

- [x] **T44 Rules, cities and roles of Four Fevers** [#105](https://github.com/bjorkgard/destination/issues/105)
    - Settle the rules in our own words: the turn, the seven roles, the events and Epidemic cards, the city network, the ways to win and lose, and the levels of difficulty.
    - The rules: `app/Games/FourFevers/docs/rules.md`. The plan: `docs/designs/t44-four-fevers-rules.md`.
    - Decided by the owner 2026-12-26: the name Four Fevers, real cities of our own choice, and all seven roles in the first release. Outbreak was dropped as a name, since other games and trademarks use it.
    - Decided by the owner 2026-12-27, after a round on paper: the game follows the printed rulebook they supplied, with its roles, events and Epidemic cards. This replaces the draft of 2026-12-26, its own roles and its win rates of 60%, 40% and 20%.
    - Our own: the wording, the city network and the art. No text, picture or board is taken from another game, and the rulebook and photos of its cards are never added to this repository.
    - Decided by the owner 2026-12-27: the name stays. They found no other game with it. The search of the trademark registers moved to T46.
    - Every rule has a number, and T48 to T51 name each one in a test.
- [x] **T45 Table and board design spec** [#106](https://github.com/bjorkgard/destination/issues/106)
      Blocked by: T44.
    - Design the whole match screen for computer and phone before anything is drawn.
    - `app/Games/FourFevers/docs/table-design.md`: the board, the open hands, the role cards, the turn with its checklist, the outbreak and infection tracks, the decks, the chat and the sound switch, on a wide screen and at 375 px.
    - What a player must always see, and what waits for a press. Colour is never the only signal: each disease also has a shape and a symbol.
    - The disease pieces: translucent, sick and dangerous, lit by the table's lamp. The look of pawns, cards, vehicles and effects, each with its version for reduced motion.
    - Follows `docs/design/design-language.md`, section 12 for what a game may change.
    - Done when: the owner has approved a picture of the board for each width, and every later design task can take its answers from the document.
    - Decided 2026-12-27: the disease pieces are pictures rendered in 3D and moved with CSS.
    - Decided 2026-12-27: both day and evening, as on every table.

## Phase 8: Four Fevers, playable core

- [x] **T46 Module skeleton, registered as beta** [#107](https://github.com/bjorkgard/destination/issues/107)
      Blocked by: T44.
    - Add the empty game module with manifest, routes, a simple front page and the beta check, so every later step can be merged safely.
    - First: search the trademark registers (EUIPO, PRV and USPTO) for Four Fevers, before the slug becomes permanent. A web search on 2026-12-26 and the owner's own search found no game with the name.
    - Move the rules, and the table design with its pictures, from `docs/designs/` to `app/Games/FourFevers/docs/`, and update the links.
    - The quickstart in `docs/adding-a-game.md`: manifest (2 to 4 players, `stage()` beta, `1.0.0`), match rules that do nothing yet, changelog, routes, front page, Swedish description, and the line in `config/games.php`.
    - Tests: a guest and a user without beta access get 404, a user with access gets the page.
    - Note where the guide was unclear or wrong. T75 uses the notes.
    - Register search 2026-12-27 in TMview, which covers EUIPO, PRV and USPTO, for "four fevers" and "4 fevers" as "contains". Both gave the same single hit: FOUR FEVERS, USPTO 73556658, filed 1985 by General Travel Company, Inc. for wholesaling tours (class 42), status ended. No live mark was found. This is a search and not legal advice, and TMview says that its data has no legal force.
    - Done when: `games:sync --check` and `games:check-versions` pass, and the game is in the lobby for a beta user only.
- [x] **T47 City network as checked data** [#108](https://github.com/bjorkgard/destination/issues/108)
      Blocked by: T46.
    - Put the cities, links, regions and populations in a data file that the server and the page both read.
    - `resources/games/four-fevers/map.json` and the classes that read it.
    - Also the place of each city on the board, the curved link and the three links over the edge, from section 2 of `app/Games/FourFevers/docs/table-design.md`.
    - Each link is land or sea, which only decides how it looks. The populations and their source are in the rules.
    - Tests: 48 cities, twelve in each region, no two populations alike, every link goes both ways, every city has 2 to 6 links, and every city can still be reached when any one link is taken away.
    - Done when: the tests pass and the data matches the approved rules.
- [x] **T48 Engine: setup, turns and movement** [#109](https://github.com/bjorkgard/destination/issues/109)
      Blocked by: T47.
    - Start a match and take turns with up to four actions, moving by drive or ferry, direct flight, charter flight and shuttle flight.
    - An engine without a database: a position and a move give a new position and the events that happened. It lists every legal move, as Destination Göteborg's does.
    - Setup from a seed with the start in Göteborg, the hands for two, three and four players, and the first player by population. The actions of a turn, the four kinds of movement, passing, and the change of player.
    - Each event says how the pawn moved and if the link was land or sea, since T64 picks its vehicle from that.
    - Done when: every rule number in sections 2 to 4 and R5.1 to R5.4 is named by a test, unit tests cover each move, each refusal and the count of actions, and the same seed always gives the same match.
- [x] **T49 Engine: decks, infection, outbreaks and epidemics** [#110](https://github.com/bjorkgard/destination/issues/110)
      Blocked by: T48.
    - Let the diseases spread: both decks, the infection step, chains of outbreaks, epidemics and every way to lose.
    - Drawing two cards together, the limit of 7, the infection step and its rate, outbreaks and chains, and each loss: the 8th outbreak, a missing piece, and fewer than two cards to draw.
    - The Epidemic card and its three steps: Increase, Infect and Intensify. 4, 5 or 6 of them, in piles as R3.7 says.
    - The pauses in section 13 of the rules, where T51 lets events be played.
    - One event for each step of a chain, in order, so T65 can show it.
    - Done when: every rule number in sections 6 to 9 and R1.3 to R1.5 is named by a test, and unit tests cover a chain that comes back to its start, two outbreaks at once, an epidemic in a full city, the last card and each loss.
- [x] **T50 Engine: treating, research stations, cures, eradication and winning** [#111](https://github.com/bjorkgard/destination/issues/111)
      Blocked by: T49.
    - Let the team fight back: treat, build research stations, share knowledge, find cures, eradicate and win.
    - Every remaining action in the rules, a cured disease, an eradicated one, and the win. A cure takes five cards of one colour, and there are six research stations.
    - Sharing knowledge asks the other player, and waits for the answer (R13.4).
    - Done when: R1.1, R1.2 and R5.5 to R5.10 are each named by a test, unit tests cover each action and refusal, a whole match can be won and lost in a test, and a saved position reads back unchanged.
- [x] **T51 Engine: roles and events** [#112](https://github.com/bjorkgard/destination/issues/112)
      Blocked by: T50.
    - Give each player a role whose ability changes what the engine allows, and let the five events be played.
    - Roles: Contingency Planner, Dispatcher, Medic, Operations Expert, Quarantine Specialist, Researcher and Scientist. Events: Airlift, Forecast, Government Grant, One Quiet Night and Resilient Population.
    - Each ability lives in one place and adds or changes legal moves. No role is named elsewhere in the engine.
    - Moving another player's pawn needs that player's yes. It is an event of its own, since the helicopter shows it.
    - A small test reads the rule numbers from the rules document and fails if one that belongs to the engine has no test. R12.8, R13.5 and R13.6 belong to T57.
    - Done when: that test passes, and each ability and each event has tests for use, limit and refusal, and for each pair of roles that touch the same rule.
- [x] **T52 Easy bot and match simulator** [#113](https://github.com/bjorkgard/destination/issues/113)
      Blocked by: T51.
    - Add the first bot and a command that plays thousands of matches, to prove the rules and measure our map.
    - An easy bot that picks sensible legal moves and sees only what a person in its seat sees.
    - A command with a name of its own that prints win rate, reasons for losing, length and the win rate of each role.
    - The rulebook sets the numbers, so nothing is tuned and there is no win rate to reach. Report the result for 4, 5 and 6 Epidemic cards. It says nothing about how our map compares with another. If the map plays badly, change links and never rules.
    - Done when: 1,000 matches from a fixed seed finish without an illegal position or an empty infection deck, and the results are written down for the owner.
- [x] **T53 Shared wins and losses in the platform** [#114](https://github.com/bjorkgard/destination/issues/114)
    - Let Game Room record and show a match that everyone wins or everyone loses.
    - A win is `placement` 1 in `game_seats`. A co-op win gives every seat 1, a loss gives every seat 2, and `score` is null.
    - Texts that rank players, such as "2nd place" when guest games are attached to an account, say won or lost instead for such a game.
    - Check every reader of `placement` and `score`: the profile, the lobby and `attach-games`.
    - Done when: tests cover a co-op win and loss in each of them, and Destination Göteborg shows the same as before.
    - **Changes Game Room**, approved by the owner 2026-12-26. The platform assumes that players are ranked. A match that everyone loses has no rule, and some texts would be wrong.
    - Decided: a co-op game says so with a separate, optional contract on its manifest, as `ShowsProfileDetails` works. Existing manifests do not change.
- [x] **T54 Solo match on the server** [#115](https://github.com/bjorkgard/destination/issues/115)
      Blocked by: T52, T53.
    - Save a match, play it through the server and let bots take their turns, for guests and signed-in players.
    - Create a solo match with one to three bots, a role each and a difficulty. Send a move, fetch the position, resume later, and store the result.
    - Bot level and match difficulty are two separate choices, and the start screen labels each so they are not mixed up.
    - Two moves at once never break a match. The page gets only legal moves.
    - The server saves the match and hands it back at each pause where a person can play an event or must answer, also in a bot's turn (R13.3). Destination Göteborg's runner plays all bot moves in one go, so that part cannot be copied as it is.
    - Done when: feature tests play a whole match as a guest and as a user, and cover a stranger, a stale move, beta access, and a person who plays Resilient Population between Infect and Intensify in a bot's turn.
- [x] **T55 Plain playable board** [#116](https://github.com/bjorkgard/destination/issues/116)
      Blocked by: T45, T54.
    - Show the match on a simple but clear board where a whole solo match can be played.
    - Write the final description, in the manifest and in `lang/sv/games.php`, since the first one says that the game cannot be played yet.
    - Plain buttons to play an event, wait, go on, discard down to 7 and answer a question.
    - Cities, links, disease counts, pawns, research stations, tracks, decks and all open hands, drawn simply with the shared table primitives. No illustrations yet.
    - Try 14 px where the table design has words at 12 px, and ask the owner for an exception only where that fails.
    - Look at small laptops, such as 1366 x 650, where the whole map shows no city names.
    - Every move works with mouse, touch and keyboard, and each change is read out for screen readers.
    - Done when: a person plays a whole solo match on a computer and at 375 px, and it was looked at in both.
- [x] **T56 Turn checklist and role cards** [#117](https://github.com/bjorkgard/destination/issues/117)
      Blocked by: T55.
    - Show which actions are open on your turn, tick each one off when it is done, and let everyone read every role.
    - The checklist shows the actions left, those that can be used now, and why the others cannot. A finished action is ticked with what it was.
    - The finished look of the question for consent, of "Wait" and of discarding.
    - Every player's role is always in view. Pressing a role card shows its actions and abilities, on anyone's turn.
    - Done when: a tester who has not read the rules can say what they may do now and what each role does.
    - Decided: a player may take back actions, yes, until the draw; an event card closes what came before it (the owner, 2026-12-29).
- [x] **T57 Rooms: play together, with bots** [#118](https://github.com/bjorkgard/destination/issues/118)
      Blocked by: T56.
    - Let guests and players open a room, share the link, play live and add bots.
    - Create, join with a code or a link, seats, roles, difficulty, start, leave and come back, a turn limit, and a bot that takes over when time runs out.
    - Who the match waits for, and what happens when that player is gone (R13.5 and R13.6). A bot that takes over a seat keeps what was there (R12.8). Tests: the receiver of an eighth card loses the connection, a late answer, and a turn that goes on exactly once.
    - The host adds and removes bots in the room. During a match a bot can take the seat of someone who left, and the person can take it back.
    - Bot level and match difficulty are two separate choices, and the room labels each so they are not mixed up.
    - `Game::botLevels()` gives a person's seat the level normal when a bot holds it, but Four Fevers gets its normal bot only in T58. Its takeover must use a level that it has by then, and a test must show it.
    - In a co-op game the bots are on the team, so "Against bots" in the profile and the lobby is wrong for it. The wording must be settled in this task.
    - Done when: feature tests cover two browsers in one match, a guest, a lost connection, a missed turn and a bot that is added during the match. **This ends the playable core.**
    - **Changes Game Room**: "Against bots" is now "Bots only" (Swedish: "Bara datorn") for every game, since the bots can be on the team (the owner's yes, 2026-12-30).
    - Decided: the room pages are a copy of the pattern of Destination Göteborg. The shared parts can move to the platform in a task of their own, now that both games show what is the same (the owner, 2026-12-30).
    - Decided: taking back also undoes another person's yes, and a card that they discarded because of it, as R13.7 says (the owner, 2026-12-30).
    - Decided: no bot joins as an extra player in a match that has begun. A bot takes over a seat at any time (the owner, 2026-12-30).
    - Decided: whoever leaves can come back with the same link until the match ends. If a bot has the seat at the end, the match does not count as a win for them (the owner, 2026-12-30).
    - Decided: 3 minutes for a turn, 60 seconds to answer, discard or order a Forecast, 30 seconds after "Wait" and 20 seconds to press it on a bot's turn (the owner, 2026-12-30).

## Phase 9: Four Fevers, better bots

- [x] **T58 Normal bot** [#119](https://github.com/bjorkgard/destination/issues/119)
      Blocked by: T57.
    - Add a bot that plans with the team and is a good partner.
    - It weighs threats, cures and its role, and says in a few words why it did what it did.
    - Bots in one match share the result, so whole teams are compared: normal against easy, on the same shuffles, roles and difficulty.
    - Done when: over 1,000 simulated matches a normal team wins clearly more often than an easy one, and a turn takes under a second.
    - Decided: after a no, or no answer in time, a bot asks that player nothing more until its next turn, easy bots too (decided while building, 2026-12-31).
- [x] **T59 A hard bot level in the platform** [#120](https://github.com/bjorkgard/destination/issues/120)
    - Add hard next to easy and normal, for the games that offer it.
    - A third case in `App\Enums\BotLevel` with its texts. Each game says which levels it offers.
    - Done when: Destination Göteborg still offers and accepts only easy and normal, and a test proves it.
    - **Changes Game Room**, approved by the owner 2026-12-26. The platform has only easy and normal, and this game needs hard.
    - Decided: hard means a more skilled bot in every game, so in a co-op game a stronger partner. How hard the match is stays a separate choice, and the start screen labels the two so they are not mixed up.
- [x] **T60 Hard bot** [#121](https://github.com/bjorkgard/destination/issues/121)
      Blocked by: T58, T59.
    - Add a bot that looks several moves ahead and uses its role to the full.
    - It uses only what players may know: the cards seen so far, never the order of a deck.
    - Done when: over 1,000 simulated matches a hard team wins more often than a normal one on the same shuffles, roles and difficulty, and it never slows a match down.
    - A hard team won 34, 22 and 12% of 1,000 matches at 4, 5 and 6 Epidemic cards, against 28, 16 and 9% for a normal one. Its longest turn took 0.77 s of processor time. With four seats no gain is proven.
    - Decided: the match remembers what an epidemic or a Forecast put on top of the infection deck. A bot that takes over a seat still plays at normal.
    - Not done: a bot that plans with the whole team over several turns.

## Phase 10: Four Fevers, look and feel

- [x] **T61 Illustrated world map** [#122](https://github.com/bjorkgard/destination/issues/122)
      Blocked by: T55.
    - Replace the plain board with an original illustrated map.
    - Our own drawing of land, sea, regions and shipping lanes, made from the network's data, with sources in `resources/art/`.
    - AVIF and WebP in two sizes, with the plain board as the fallback. Not public while the game is beta if a file would announce it.
    - Done when: every city, link and kind of link can be read at 375, 768 and 1440 px, and contrast is checked.
- [x] **T62 Disease pieces in 3D** [#123](https://github.com/bjorkgard/destination/issues/123)
      Blocked by: T45, T55.
    - Draw the disease pieces as dangerous, poisoned objects in 3D, and the pawns and research stations on the map in the same way.
    - Four diseases with their own colour and shape: thorny coal, sharp crystals, a rotting growth and a broken ring, with light that stays inside and no glow. Nothing moves while a piece waits, because up to 96 lie on the map. Three in one city stand on broken or overgrown ground, as a warning.
    - Every object stands on the map with its shadow. In the whole map on a phone, and in a full city, each disease is one object with its number.
    - A piece drops, settles and dissolves when it is treated. Cured and eradicated diseases look different.
    - Done when: the counts in every city can be named from a greyscale picture, and a full board runs smoothly on a mid-range phone.
    - Decided 2026-12-29: the pawns and stations on the map moved here from T63.
    - Left for the owner before the release: a real phone. The speed was measured on a computer with its processor slowed four times. From grey pictures of the page the counts in 40 of 40 full cities were named right, but not which disease is cured. The words outside the map say that.
- [x] **T63 Cards, pawns and one table** [#124](https://github.com/bjorkgard/destination/issues/124)
      Blocked by: T56, T61, T62, T79.
    - Draw the cards and role cards, and lay everything on one table. The pawns and stations on the map are done in T62.
    - Original art for the city cards, the event and epidemic cards, both backs, and one portrait and one symbol for each of the seven roles. The symbol also marks the role's pawn.
    - The pawns and stations outside the map: in seats, hands, lists and sheets.
    - The whole match is one scene under the lamp, without dashboard panels, as `table-design.md` says. T79 gives the board, the card places and the layout.
    - Done when: the owner has approved it at 375, 768 and 1440 px, by day and in the evening.
    - Approved by the owner 2027-01-01 at those sizes, by day and in the evening.
    - Decided: city cards show the painted map, not a drawing of each city. A pawn on the map shows its role's symbol only where 14 px are free. Cards that move are not built.
    - Left for the owner before the release: Safari and a real phone.
- [x] **T64 Plane, boat and helicopter** [#125](https://github.com/bjorkgard/destination/issues/125)
      Blocked by: T63.
    - Show how a pawn travels: a plane for the direct, charter and shuttle flight and the Operations Expert's own, a boat on a sea link, and a helicopter for Airlift and when the Dispatcher moves a pawn to another pawn.
    - The vehicles are 3D objects, made as the objects of T62.
    - The vehicle follows from the event of the engine, never from a guess in the page. A land move is a plain step.
    - Short enough never to hold up play, can be skipped, and with reduced motion the pawn is simply there.
    - Done when: each kind of move shows the right vehicle for every player in the match, also after a lost connection.
    - Decided: pawns travel at the same time, and each shows its last two trips at most, so that one answer never takes more than 1.2 seconds. The pieces change when the pawns have arrived. The position that comes right after a lost connection just shows, and the next move travels.
    - Left for the owner before the release: Safari and a real phone.
- [x] **T65 Outbreaks and other big moments** [#126](https://github.com/bjorkgard/destination/issues/126)
      Blocked by: T63.
    - Make outbreaks, epidemics, cures, eradication, the win and the loss felt on the board.
    - An outbreak spreads from its city along the links, step by step in a chain, so everyone sees why the board changed.
    - Every effect has a version for reduced motion and a text for screen readers. No fast flashes.
    - Optional: slow light on the sea and along the routes, so that the board feels alive. It needs its own check of speed.
    - Done when: a tester can explain a chain of three outbreaks after seeing it once.
    - The owner's test of a chain of three passed 2027-01-01.
    - Decided: each outbreak takes 0.9 seconds and a chain at most 4.5. The number on a city is that of the outbreak track. The result of a win waits until the board has shown it. Any press ends it all.
    - Not built: the slow light on the sea, and cards that fly for a cure, a draw and a share.
    - Left for the owner before the release: Safari and a real phone.

## Phase 11: Sound and chat

- [x] **T66 Sound in the platform** [#127](https://github.com/bjorkgard/destination/issues/127)
    - Give Game Room one way to play sounds, with a volume and an off switch that every game shares.
    - Change "No sound for now" in section 10 of `docs/design/design-language.md` into rules for sound. The rule that no design may depend on sound stays.
    - One small player for sounds, with the choice saved in the browser. Sounds load after the first paint, and nothing plays before the visitor has pressed something.
    - Done when: the switch works by keyboard, the choice lasts, and a page without sounds loads nothing more than before.
    - **Changes Game Room**, approved by the owner 2026-12-26. The design language says "No sound for now", and there is no code for sound.
    - Decided: sound is on from the start at a low volume, and the switch is in view in every match of a game with sounds.
    - Decided 2026-12-27: only games that have sounds show the switch. Destination Göteborg has none, so there it would do nothing. The volume has three levels, in the game's menu.
    - Decided: sounds come from libraries first, and custom ones for the big moments may follow later. Each licence must allow the file to lie in a public repository, and each source goes in the credits.
- [ ] **T67 Sounds of the game** [#128](https://github.com/bjorkgard/destination/issues/128)
      Blocked by: T64, T65, T66.
    - Add sounds for moves, cards, treating, outbreaks, epidemics, cures, your turn, the win and the loss.
    - Every sound follows an event that is also seen. A chain of outbreaks builds up without getting loud.
    - Done when: the sources and licences are in the credits, and a whole match was played with sound on a computer and a phone.
- [x] **T68 Shared chat for matches** [#129](https://github.com/bjorkgard/destination/issues/129)
    - Build a chat that any game can switch on, for guests and signed-in players in the same match.
    - Messages belong to a match. Only people with a seat in it can read and write, and the server checks it every time.
    - An overlay with messages, typing dots, a mark for unread messages when it is closed, and keyboard and screen reader support.
    - Plain text with a limit on length and on speed. The privacy text says what is stored and for how long.
    - Done when: tests cover a guest, a user, a stranger, a person who left, the limits, and a public channel that carries no text.
    - **Changes Game Room**, approved by the owner 2026-12-26. There is no chat. The match channel carries only a version number, is public for a released game, and private channels do not know guests.
    - Decided: the channel of a match says only that there is news, and each browser fetches the messages over its own seat. The signal for typing dots holds no name and no text.
    - Decided: messages are deleted 24 hours after the match ends. Those of an abandoned match go when `game:clean` removes it.
    - Decided: a player can hide another player's messages. There is no reporting in the first version. It must be added before Game Room ever matches strangers with each other.
- [ ] **T69 Chat in the match** [#130](https://github.com/bjorkgard/destination/issues/130)
      Blocked by: T57, T63, T68.
    - Switch on the shared chat in this game and fit it to the table.
    - Open to all players during the whole match and on the result page. On a phone it never covers the turn checklist without a press.
    - Bots do not chat. Their short reasons stay in the match log.
    - Done when: two guests and one user chat through a whole match, with typing dots and the unread mark.

## Phase 12: Four Fevers, learning, profile, start page and release

- [x] **T70 How to play: a guided match** [#131](https://github.com/bjorkgard/destination/issues/131)
      Blocked by: T58, T63.
    - Teach the game with a short guided match that starts from "How to play".
    - A fixed match with bots where each step teaches one thing: move, treat, share, cure, outbreak and roles. It can be left and started again at any time.
    - The page `/games/four-fevers/how-to-play` also has the short rules as text. Reachable from the front page and from a match, for guests too.
    - Done when: a test plays the guide to its end, and three people who do not know the game finish it without help.
    - Built 2027-01-02 in Four Fevers 1.21.0, plan in `docs/designs/t70-how-to-play.md`. Tested by three players; the owner confirmed on 2027-01-02 that the guide works.
- [x] **T71 Split and isolate each game's profile part** [#132](https://github.com/bjorkgard/destination/issues/132)
    - Load a game's part of the profile only when it is needed, and keep a broken one from breaking the page.
    - Today every visitor to a profile downloads every game's `profile.tsx`, and one that fails breaks the page (`resources/js/components/players/game-parts.ts`).
    - Done when: a profile loads only the parts of the games it shows, a part that throws leaves the rest of the page standing, a part that comes late does not make the page jump, tests cover a failing part and a profile without games, and the profile of Destination Göteborg looks as before.
    - **Changes Game Room**, approved by the owner 2026-12-26. `docs/adding-a-game.md` asks for this before a second game has a part of its own.
- [x] **T72 Results and statistics on the profile** [#133](https://github.com/bjorkgard/destination/issues/133)
      Blocked by: T54, T71.
    - Show this game on the profile of everyone who has played it.
    - Matches, wins and win rate come from the platform. The game adds cures, eradicated diseases, outbreaks, the difficulty and the roles played.
    - It is counted from the finished matches themselves, which hold all of it. So there is no table, and matches from before count too (decided by the owner 2027-01-02). The page is public: no names of others and no IDs.
    - Done when: tests cover a win, a loss, a match that was left early, a guest who later makes an account, and a player who never played it.
- [x] **T73 Front page, lid picture and avatars** [#134](https://github.com/bjorkgard/destination/issues/134)
      Blocked by: T57, T63.
    - Give the game its own front page, the picture on its box in the lobby and at most two avatars.
    - The front page has everything under "Before release" in `docs/adding-a-game.md`: play with bots, open a room, join with a code, how to play, version and Open Graph picture. Guests can start from it.
    - The lid pictures and avatars are made and approved here, and added by T77, since built files are public.
    - Done when: the page passes the checklist at 375, 768 and 1440 px, and the sizes in the guide are met.
- [ ] **T74 Landing page table** [#135](https://github.com/bjorkgard/destination/issues/135)
      Blocked by: T63.
    - Make this game's table for the start page, with the same feel as Destination Göteborg's.
    - A photoreal table in the evening under one lamp with this game's own objects: pawns, a piece of the map, disease pieces, a boat, a plane and a helicopter. Some answer the visitor, and the light leans.
    - The files, sizes and limits are under "Landing page" in `docs/adding-a-game.md`, and the method is in `resources/art/landing/`. The server then shows it at random (T42), with no change to the start page.
    - Looked at on `/dev/landing?game=four-fevers`. The files are kept out of the repository until T77, since they would announce a beta game.
    - Done when: the owner has approved the wide and the tall picture, `LandingArtTest` passes with the files in place, and the phone limits of T18 are met.
    - Open question: The disease pieces on the first page: clearly in view, or only hinted at? They are the most striking objects, and also the least pleasant for a first visit.
- [ ] **T75 The guide to building any game** [#136](https://github.com/bjorkgard/destination/issues/136)
      Blocked by: T57, T60, T67, T69, T70, T72, T74.
    - Update the guide so the next game can be built from it without repeating these requirements.
    - `docs/adding-a-game.md` gets what is missing: a list of what every game needs (start page table, front page, how to play, easy, normal and hard bots, guests, rooms, results and profile, chat, sound, reduced motion, its document), and a section for each of bots, how to play, chat, sound and co-op results.
    - A list of tasks in order that can be copied into `TODOS.md` for a new game, with their blockers.
    - Covers the rules for boards from T78: the printed board as the reference, everything on it in 3D, and shared cards on it.
    - Uses the notes from T46. Update `.ai/rules/game-modules.md` where a rule changed.
    - Note from T46: the lobby says "Play" for a game that has a front page but cannot be played.
    - Done when: someone who has not seen this game can list every step for a third one from the guide alone, and `AddingAGameGuideTest` passes.
    - Open question: Must every game have hard bots, chat and sound, or are they recommended? Destination Göteborg has none of them. Proposal: how to play, bots, the start page and the profile are required, chat and sound are recommended.
- [x] **T76 A document for each game** [#137](https://github.com/bjorkgard/destination/issues/137)
      Blocked by: T70.
    - Give each game a document of its own, linked from the README, with a "Go back" link to it.
    - `docs/games/destination-goteborg.md` takes the long text about that game from the README, which keeps a short presentation and the link.
    - This game's document is written in its module's `docs/` folder and moves to `docs/games/` in T77. The README may not name a game before its release (rule 2 of `.ai/rules/documentation.md`).
    - Every game document starts with "Go back" to the README, and has what the game is, how to play, the bots, pictures and its changelog.
    - Done when: every link works on GitHub, and `.ai/rules/documentation.md` says where a game's document lives.
- [ ] **T77 Release Four Fevers** [#138](https://github.com/bjorkgard/destination/issues/138)
      Blocked by: T67, T69, T72, T73, T74, T75, T76, T80.
    - Turn off beta and publish the game with everything that had to wait for it.
    - In one pull request: `stage()` set to `GameStage::Released`, the version and changelog, the landing files, lid pictures, avatars, `public/robots.txt`, the game's document, and the README with one real picture of a match.
    - From T73: move the four lid files from `resources/games/four-fevers/release/` to `resources/js/games/four-fevers/`, and the avatars from `release/avatars/` to `resources/js/games/four-fevers/avatars/`. No test fails for a game without a lid, so look at the box in the lobby.
    - From T73: declare the avatars in the manifest, `four-fevers/vial` ("Medicine vial") and `four-fevers/helicopter` ("Helicopter"), with "Medicinflaska" and "Helikopter" in `lang/sv/avatars.php`.
    - From T73: add `Allow: /games/four-fevers$` and `Allow: /games/four-fevers/map/front-wide-1280.webp` to `public/robots.txt`, so that the other pictures stay closed. `PublicPagesTest` then needs both lines in its list, and its check that each address exists must match a real GET request: it compares text, and cannot see that `map/{file}` covers the picture.
    - From T76: move `app/Games/FourFevers/docs/four-fevers.md` to `docs/games/four-fevers.md`, and the pictures in `app/Games/FourFevers/docs/images/` to `docs/images/` under names that say the game, such as `four-fevers-match.webp`. Correct every link in the document, "Go back" too, take out the lines that say it is in beta, and link to it and to its changelog from the README. `GameDocumentsTest` fails until it is right.
    - Checked first: a whole match with four people, a guest, bots at each level, keyboard only, a screen reader, reduced motion, and 375, 768 and 1440 px. The full test suite passes.
    - Done when: a visitor who is not signed in can find it on `/`, start it and finish a match, and it is on the profile of a player who finished one.
    - Open question: Release before or after Destination Göteborg leaves closed beta (T35)? The first published game gives `/` its link preview.

## Phase 13: Boards like the printed games

Plan, approved by the owner 2026-12-30: `docs/designs/t78-boards-like-the-printed-games.md`. T79 and T80 come before the rest of Phase 10, and T81 to T85 before the release of Destination Göteborg (T35).

- [x] **T78 Boards follow the printed game** [#165](https://github.com/bjorkgard/destination/issues/165)
    - Write the rules for every board, current and coming, in `.ai/rules/design-quality.md` and the design manual.
    - The printed board of a game is the reference for its layout, colours and feel, in our own drawing. Everything that lies on it is 3D. Shared cards lie on it when a card is at least 64 px wide there.
    - Done when: the rules, the design manual and the guide for new games agree, and every task that follows from them has an issue.
- [x] **T79 Four Fevers: a board like the printed one, with cards on it** [#166](https://github.com/bjorkgard/destination/issues/166)
      Blocked by: T78.
    - Redraw the board: blue land on a deep blue sea with a fine grid, and a disc for each city in the colour and with the symbol of its fever. Our own coasts, cities, routes and lettering stay.
    - Printed places on the board for both decks, their used cards, the outbreaks, the infection rate and the four fevers. The board is 1350 x 900 units.
    - `CardPile` in `resources/js/components/table/`: a pile that shows how thick it is, for every game. The number of cards stays as text.
    - The seats move to the right column, so that the map gets larger. Windows under about 1143 x 710 px, and phones, keep the piles beside the map. Close view keeps the row of numbers in sight.
    - Step 1 is a picture of the whole board that the owner approves before any page code.
    - Done when: the map is at least at scale 0.79 at 1440 x 900 and 0.64 at 1366 x 768, every place, city and edge name can be pressed, contrast is checked, and the page was looked at from 375 to 1920 px, by day and in the evening.
- [x] **T80 Four Fevers: 3D markers and cure vials** [#167](https://github.com/bjorkgard/destination/issues/167)
      Blocked by: T79.
    - Model the outbreak marker, the infection rate marker and four vials, empty and filled, in the style of T62.
    - Until they are here, flat shapes stand in for them.
    - Done when: nothing that lies on the board is flat, and a cured and an eradicated fever can be told apart from its place on the board in a greyscale picture.
- [x] **T81 Destination Göteborg: plan the new board** [#168](https://github.com/bjorkgard/destination/issues/168)
      Blocked by: T78, and a photo of the printed board from the owner.
    - Plan the board and the table from the printed board: layout, colours, places for cards, the score track and what is 3D.
    - Finds out if the shared cards fit on the board, and where the room for a larger board comes from. If they do not fit, the plan says why.
    - The photo is not added to the repository.
    - Plan and pictures, approved by the owner 2026-12-30: `docs/designs/t81-destination-board-plan.md` and `docs/designs/t81-board/`. The cards fit, and lie on the board from 1359 x 814 px.
    - Done when: the owner has approved the plan and a picture of the whole table at 375, 768 and 1440 px.
- [x] **T82 Destination Göteborg: draw the new board** [#169](https://github.com/bjorkgard/destination/issues/169)
      Blocked by: T81.
    - Redraw the board after the plan with `resources/art/destination-goteborg/board.py`. Routes, lengths, trips and rules do not change.
    - Sand-coloured land, pale blue sea and brown ink. Routes keep their colours on a dark bed. A frame of tram rail holds all 100 numbers of the score track, from 1435 px wide until T83 adds the wider board. The colours are in the plan.
    - The few sepia drawings include a crane, which the trial picture does not have.
    - The profile's map and the shared flight page look the same as before.
    - Done when: every route, station and name can be read at 375, 768 and 1440 px, contrast is checked, and the README picture of a match shows the new board.
- [x] **T83 Destination Göteborg: cards on the board, in 3D piles** [#170](https://github.com/bjorkgard/destination/issues/170)
      Blocked by: T79, T82.
    - Move the decks and the open cards onto the board where they fit, with `CardPile` from T79, and give the room to the board. Small windows keep the row of piles.
    - From 1359 x 814 px the cards lie on the board, which is then 1331 x 856 units with 75 units of land added on the right. The decks lie on their side, one above the other, and show at least five edges when full. The places are in the plan.
    - The seats move to a right column of 296 px, from 1024 x 720 px.
    - Drawing, the guide, the flying cards and the keyboard work as today.
    - Done when: the map is at least at scale 0.81 at 1440 x 900 (0.757 before), at least 90% of its height shows at 1366 x 768 at scale 0.826 (78% before), and a player can see which pile is thick and which is thin.
- [ ] **T84 Destination Göteborg: everything on the board in 3D** [#171](https://github.com/bjorkgard/destination/issues/171)
      Blocked by: T82.
    - Turn the placed pieces, the stations, the owner markers, the score markers and the trip pins into 3D objects with a side and a shadow.
    - Keeps the owner's decisions from 2026-12-26: free routes are the loudest, your own second, and those of others last.
    - Placed trams are drawn by the page, so that the light stays top left at every angle. Stations, score markers and pins can be made in Blender.
    - Five score markers on 0 do not hide the numbers beside it, and on a phone the pins and markers hide as few short routes as possible.
    - Done when: nothing that lies on the board is flat, every route and its owner can be named from a greyscale picture of a full game, and a full board runs smoothly with the processor slowed four times.
- [ ] **T85 Destination Göteborg: new pictures of the board on the start page** [#172](https://github.com/bjorkgard/destination/issues/172)
      Blocked by: T82, T84.
    - The start page shows a piece of the old board. Make the still pictures and the moving layer again with the new board and pieces.
    - The files and limits are under "Landing page" in `docs/adding-a-game.md`, and the method is in `resources/art/landing/`.
    - Done when: the owner has approved the wide and the tall picture, and `LandingArtTest` passes.
