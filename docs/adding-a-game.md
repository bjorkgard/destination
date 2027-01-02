# Adding a game

This guide takes a new game from an empty folder to a synced, routed module with its front page. It also covers
how to change and release a game. The rules behind it are in `.ai/rules/game-modules.md` and `.ai/rules/avatars.md`.

## Checklist

1. Work on a branch. An unfinished game may be merged to main before it is released (see
   [What works today](#what-works-today)).
2. Pick the key and the slug: lowercase kebab-case, permanent once synced. `general` is reserved. The Folder is the
   StudlyCase name, for example `tic-tac-toe` and `TicTacToe`.
3. Write the manifest, `app/Games/<Folder>/<Folder>.php`, with version `1.0.0` and a `stage()`: `GameStage::Beta`, or
   `GameStage::ClosedBeta` when only admins may see it yet. See [Beta access](#beta-access).
4. Write the match rules, `app/Games/<Folder>/<Folder>Rules.php`.
5. Write `app/Games/<Folder>/CHANGELOG.md` with `## [1.0.0]` and notes.
6. Add the Swedish description to `lang/sv/games.php`, by game key, and the Swedish label of each [avatar](#avatars) to
   `lang/sv/avatars.php`.
7. Register the manifest in `config/games.php`.
8. Before you design the board, get a photo of the printed one from the owner. Never commit it. A game without a printed
   edition starts from a sketch of its own. Rules 9 to 11 in `.ai/rules/design-quality.md` say what the board follows,
   what is 3D and where cards lie.
9. Write the routes file, the controller and the [front page](#front-page), `<slug>.show` at `/games/<slug>`. The
   quickstart's page is enough to route and sync.
10. Write the tests: a guest and a user without beta access get 404, and a user with beta access gets the front page. For a
    game in closed beta, a user with beta access gets 404 too, and an admin gets the front page.
11. Commit everything, then run `games:sync`, `games:sync --check`, `games:check-versions` and the tests.
12. Run `npm run dev` and open the front page, `/games/<slug>`.
13. [See it in the lobby](#see-it-in-the-lobby).
14. When you release it, go through the list [Before release](#before-release) and add the
    [lid picture](#lid-picture), the pictures of its [avatars](#avatars) and the [landing page](#landing-page).
    Move its document to `docs/games/` and link to it from `README.md`, see [Beta access](#beta-access).

For the table, cards, pieces and buttons on that page, see "Building with the table primitives" in `.ai/rules/design-quality.md` and the preview at `/dev/table`.

**Gotchas**

- The description never goes in `lang/sv.json`: that file is sent to every visitor who reads Swedish, so it would
  announce a beta game. `tests/Feature/TranslationsTest.php` fails when a description is there, or has no Swedish text in
  `lang/sv/games.php`. Every `t()` key on your pages needs Swedish text in `lang/sv.json`, and that file may not keep a
  key that nothing asks for.
- Pass `Inertia::render()` a plain string that starts with `<slug>/pages/`, and create the page file.
  `tests/Feature/InertiaPagesTest.php` checks every render in `app/` and `routes/`.
- A test that opens a page fails with "Unable to locate file in Vite manifest" when the build is older than the page.
  Keep `npm run dev` running, or run `npm run build`.
- `games:sync` rejects a manifest whose routes file does not exist, and a slug that another key holds, even a retired one.
- Command names are app-wide: a module's command may not reuse a name another command has.
- `games:check-versions` refuses to run while game files or `config/games.php` have uncommitted changes. Commit first.

<a id="what-works-today"></a>

## What works today and what does not

- The stage is enforced on the server. A registered beta game answers 404 to everyone without beta access, and a game in
  closed beta to everyone but admins, so you may merge an unfinished game to main. Those it is open to can play it as soon
  as it is deployed. See [Beta access](#beta-access).
- An admin gives a user beta access, or takes it away, on `/admin/users`. The first admin is made on the server with
  `php artisan users:make-admin <email>`.
- The player profile counts every game, and a game can add its own part. See [Player profile](#player-profile).
- The lobby, `/lobby`, lists every game that the visitor may see. It takes the name, the description, the version and the
  stage from your manifest, so there is no page to change. See [See it in the lobby](#see-it-in-the-lobby).
- A module that is not registered fails `games:check-versions` with `[module.orphan]`, on purpose. So the registration
  line is part of the module from its first commit.

## Quickstart: a minimal module

The quickstart builds Tic-Tac-Toe, slug `tic-tac-toe`, Folder `TicTacToe`. Replace the names with your game's.
Destination Göteborg (`app/Games/DestinationGoteborg/`) is the reference module. `tests/Fixtures/Games/ExampleGame.php`
is a reference for the manifest only.

**`app/Games/TicTacToe/TicTacToe.php`**, the manifest:

```php
<?php

namespace App\Games\TicTacToe;

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\Contracts\MatchRules;

/**
 * The manifest of Tic-Tac-Toe.
 */
class TicTacToe implements GameManifest
{
    public function key(): string
    {
        return 'tic-tac-toe';
    }

    public function slug(): string
    {
        return 'tic-tac-toe';
    }

    public function name(): string
    {
        return 'Tic-Tac-Toe';
    }

    public function description(): string
    {
        return 'Get three marks in a row before your friend does.';
    }

    public function version(): string
    {
        return '1.0.0';
    }

    public function stage(): GameStage
    {
        return GameStage::Beta;
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 2;
    }

    public function avatars(): array
    {
        return [];
    }

    public function versionedPaths(): array
    {
        return [];
    }

    public function routesFile(): ?string
    {
        return __DIR__.'/routes.php';
    }

    public function rules(): MatchRules
    {
        return app(TicTacToeRules::class);
    }
}
```

**`app/Games/TicTacToe/TicTacToeRules.php`**, the match rules. The platform calls these methods for the game's matches
(see "Match rules" in `.ai/rules/game-modules.md`). A game with no matches yet has nothing to do:

```php
<?php

namespace App\Games\TicTacToe;

use App\Games\Contracts\MatchRules;
use App\Models\Game;

/**
 * The match rules of Tic-Tac-Toe.
 */
class TicTacToeRules implements MatchRules
{
    public function recordResults(Game $game): void {}

    public function playOverdue(Game $game): void {}

    public function resumeAfterSeatTakeover(Game $game): void {}
}
```

**`app/Games/TicTacToe/CHANGELOG.md`**:

```markdown
# Changelog

All notable changes to Tic-Tac-Toe are listed here. Versions use SemVer `X.Y.Z` (see `.ai/rules/game-modules.md`).

## [1.0.0] - 2027-01-15

### Added

- The front page.
```

**`lang/sv/games.php`**, the Swedish description, by game key:

```php
'tic-tac-toe' => 'Få tre i rad före din vän.',
```

**`config/games.php`**, the `use` line at the top of the file and the registration line:

```php
use App\Games\TicTacToe\TicTacToe;

'manifests' => [
    DestinationGoteborg::class,
    FourFevers::class,
    TicTacToe::class,
],
```

**`app/Games/TicTacToe/routes.php`**. It owns the `games/<slug>` prefix and the `<slug>.` name prefix, and uses
controller-array actions only, so `route:cache` works. Every registered game has a front page, `<slug>.show` at
`games/<slug>`:

```php
<?php

use App\Games\TicTacToe\Http\Controllers\PlayController;
use Illuminate\Support\Facades\Route;

// Loaded by GameRegistry::registerRoutes(), inside the web middleware group. Controller actions only, for route:cache.
Route::prefix('games/tic-tac-toe')->name('tic-tac-toe.')->group(function () {
    Route::get('/', [PlayController::class, 'show'])->name('show');
});
```

**`app/Games/TicTacToe/Http/Controllers/PlayController.php`**:

```php
<?php

namespace App\Games\TicTacToe\Http\Controllers;

use App\Http\Controllers\Controller;
use Inertia\Inertia;
use Inertia\Response;

class PlayController extends Controller
{
    /**
     * Show the front page of the game.
     */
    public function show(): Response
    {
        return Inertia::render('tic-tac-toe/pages/play');
    }
}
```

**`resources/js/games/tic-tac-toe/pages/play.tsx`**, the front page. It gets no platform layout, so it offers its own
way back. This page is enough to route and sync; see [Front page](#front-page) for what it needs before release:

```tsx
import { Head, Link } from '@inertiajs/react';
import { t } from '@/lib/i18n';
import { home } from '@/routes';

export default function Play() {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6">
            <Head title="Tic-Tac-Toe" />
            <h1 className="text-2xl font-semibold">Tic-Tac-Toe</h1>
            <Link href={home()} className="underline">
                {t('Back')}
            </Link>
        </main>
    );
}
```

**`tests/Feature/Games/TicTacToe/PlayTest.php`**. Rule 4 of `.ai/rules/game-modules.md` asks every game for the first two
tests:

```php
<?php

use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

it('answers a guest with 404', function () {
    $this->get(route('tic-tac-toe.show'))->assertNotFound();
});

it('answers a user without beta access with 404', function () {
    $this->actingAs(User::factory()->create())->get(route('tic-tac-toe.show'))->assertNotFound();
});

it('shows the front page to a user with beta access', function () {
    $this->actingAs(User::factory()->betaTester()->create())->get(route('tic-tac-toe.show'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('tic-tac-toe/pages/play'));
});
```

Before you run the commands, **commit everything**. `games:check-versions` refuses a dirty tree with `[git.dirty]`.

```bash
php artisan games:sync && php artisan games:sync --check && php artisan games:check-versions && php artisan test --compact --filter=TicTacToe
```

The filtered run does not include `ManifestVersionTest`. Run it on its own:

```bash
php artisan test --compact tests/Feature/Games/ManifestVersionTest.php
```

`tests/Feature/Games/AddingAGameGuideTest.php` keeps this quickstart honest: it syncs and routes the same module from
`tests/Fixtures/Games/TicTacToe/`.

## Sync

`php artisan games:sync` creates or updates the `board_games` row of every registered manifest. It checks every
manifest first and writes all of them or nothing. For the quickstart it prints a line per game, then a summary:

```text
destination-goteborg: unchanged
four-fevers: unchanged
tic-tac-toe: created
Synced 3 manifests: 1 created, 0 updated, 2 unchanged, 0 retired, 0 restored.
```

A line for a game you already had says `updated` instead when your database held an older version of it. A failure prints a
line like `[<field>.<rule>] <class>: ... Fix: ...` and `No changes written.`, and exits 1.

`php artisan games:sync --check` writes nothing. It exits 1 and names every difference between the manifests and the active
rows, or prints what `games:sync` would reject. It also runs every hour and logs an error when it fails.

Run `games:sync` after every pull too. The lobby shows the name and the version of the row, so without it
your database keeps the old ones, and a new game is not there.

<a id="see-it-in-the-lobby"></a>

## See it in the lobby

1. Run `php artisan games:sync`.
2. Register an account, and make it an admin: `php artisan users:make-admin <email>`.
3. Open `/admin/users` and give your account beta access. A beta game is not in the lobby without it. A game in
   closed beta needs only step 2.
4. Open `/lobby`. The game's box leads to its front page.

**My game is not in the lobby**

| Cause                              | How you see it                                                   | What to do                                                         |
| ---------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| It is not synced                   | `php artisan games:sync --check` names it                        | Run `php artisan games:sync`                                       |
| It is beta, and you have no access | Another user with beta access sees it                            | Log in, and turn on beta access for your account on `/admin/users` |
| It is in closed beta               | An admin sees it                                                 | Make your account an admin: `php artisan users:make-admin <email>` |
| Its manifest cannot be read        | The log has a warning with the class, such as `[manifest.error]` | Fix what the warning says                                          |

A box that says "Cannot be opened right now" has no front page. The log says why, with `[routes.show]`.

<a id="deploy"></a>

## Deploy

The deploy script runs these commands in this order, and stops at the first one that fails:

1. `php artisan config:cache`. An old config cache holds the old list of games, and every later step would agree on it.
2. `php artisan migrate --force`, before the new code serves traffic.
3. `php artisan games:sync`
4. `php artisan games:sync --check`
5. `php artisan route:cache`. An old route cache serves routes without the check of the stage.
6. `php artisan queue:restart`, once the new release is active. Old workers keep sending on the old channel.

When a migration writes values that the old code cannot read, use maintenance mode for that deploy, as for v0.5.14.0: run
`php artisan down` before step 2 and `php artisan up` once the new release is active. If a later step fails, undo the
migration with `php artisan migrate:rollback --step=1` from the new release before the old one serves again.

When the check fails, read its message, fix the manifest and run `games:sync` again. An hourly check that runs in the
middle of a deploy can log one error; it is over when the next check logs none.

The app does not start with `BROADCAST_CONNECTION=reverb` and no `REVERB_APP_KEY`, `REVERB_APP_SECRET` or `REVERB_APP_ID`:
`routes/channels.php` asks for them on every request and command. Set them before the deploy. The app
does start when a key is present but empty, so a successful start does not prove that the keys are set.

<a id="beta-access"></a>

## Beta access

The manifest's `stage()` decides who may see and play the game, never the stored row. For everyone else it does not exist.

| `stage()`               | Who sees and plays it                                       |
| ----------------------- | ----------------------------------------------------------- |
| `GameStage::ClosedBeta` | Admins only. Beta access does not open it                   |
| `GameStage::Beta`       | Users with beta access. An admin without it does not see it |
| `GameStage::Released`   | Everyone                                                    |

A manifest that cannot be read hides its game from everyone. What this guide says of a beta game's files, pictures and
texts holds for a game in closed beta too.

- **Routes.** `GameRegistry::registerRoutes()` puts the check on every route of the module, before anything else can answer.
  You add nothing.
- **Live updates.** Send the page the channel of the match, `GameChanged::channel($game->id, $game->board_game_key)->name`,
  and give it to `useUpdates()`. It is private until the game is released. When the server refuses the channel, the page asks
  for news every few seconds.
- **Files.** Never write a public file, such as a preview picture, for a beta game: the web server gives it to anyone. Ask
  `GameRegistry::isVisibleTo($key, null)` first, as `DrawFlightPreview` does.
- **Release.** Let `stage()` return `GameStage::Released`, with a version bump, add the [lid picture](#lid-picture) and the pictures of its [avatars](#avatars), move its document and the pictures in it to `docs/games/` and `docs/images/`, and present the game in `README.md` with a link to the document. Before the release, the README does not mention it. [documentation.md](../.ai/rules/documentation.md) has the form of the document. A released game does not go back to beta or closed beta. The one exception is the owner's, in rule 4 of [game-modules.md](../.ai/rules/game-modules.md).

The goal is no access and no announcement, not a secret source. The built JavaScript and the `t()` texts of your pages are
public, so someone who reads them can learn that the game exists.

**Accepted limits.** Some of these can tell a determined visitor that a hidden address exists. None gives access.

- A wrong method on a hidden address answers 405, and OPTIONS answers 200.
- A hidden 404 sets session cookies, and an unknown address does not. With the site password on, a hidden address leads to
  the password page.
- When a public game turns beta or closed beta, its routes close at once. Preview pictures already made stay
  public, and open pages keep the old channel, which carries version numbers only. A guest seat from before can still be
  attached to an account.
- When a game in beta or closed beta is released, pages open at that moment must be reloaded to get live updates again.
- A tester who is logged out gets 404 on an invitation link and must log in first.
- A host who loses beta access, or the admin role for a game in closed beta, leaves a lobby that nobody can start. It expires after 2 hours.
- Beta access is one switch per user, for all beta games. It never opens a game in closed beta.
- A tester who loses access, also because the game moves to closed beta, or who leaves a match gets version
  numbers on an open connection until it closes. Pages and actions close at once.
- A manifest that cannot be read logs a warning when a game address, broadcast or channel asks for it, once in a request
  for the same problem.

<a id="front-page"></a>

## Front page

- The game opens at its front page. The address is fixed: GET `/games/<slug>`, named `<slug>.show`, without
  parameters. `tests/Feature/Games/GameRegistryTest.php` fails for a registered game that has none.
- A match and a room have fixed names too, each a GET route under `/games/<slug>/` with exactly one parameter:
  `<slug>.matches.show`, for example `/games/tic-tac-toe/matches/{game}`, and `<slug>.rooms.show`, for example
  `/games/tic-tac-toe/rooms/{room:code}`. Leave out the one your game does not have.
- The lobby links to `matches.show` for a match that the visitor has not finished, and to `rooms.show` for a room that has
  not started. Without the route it leaves that row out, and the log says why, with `[routes.matches.show]` or
  `[routes.rooms.show]`.
- A solo match where the person can act in the turn of a bot must stop there. Destination Göteborg plays all bot moves in
  one go. `app/Games/FourFevers/Actions/RunBots.php` lets the bots take one step at a time and stops when the person has
  something to do.
- A game's pages are named `<slug>/pages/...` and live in `resources/js/games/<slug>/pages/`. Rule 1 of
  `.ai/rules/game-modules.md` reserves that form for games; no platform page may use it.
- Game pages get no platform layout (`resources/js/app.tsx`). They own the full screen and must offer a way back. A
  page may set its own `layout` to opt in to one.
- Prove the page by running `npm run dev` and opening `/games/<slug>`, here `/games/tic-tac-toe`. The
  fixture test proves the routing and the page name only, not that the page renders.

Destination Göteborg's page is the one to copy from:
[`FrontPageController.php`](../app/Games/DestinationGoteborg/Http/Controllers/FrontPageController.php) and
[`front.tsx`](../resources/js/games/destination-goteborg/pages/front.tsx). The city, the light phases and `map:stills`
are Destination Göteborg's own. So is the default picture of `PublicPage::og()`: a second game passes its own as the third
argument, with its address, width and height. Four Fevers does so in its
[`FrontPageController.php`](../app/Games/FourFevers/Http/Controllers/FrontPageController.php). Its picture is not in
`public/` while the game is beta: a route of the game sends it, behind the check that the visitor may see the game.

<a id="before-release"></a>

### Before release

The front page has:

- the game's name as its `h1`;
- the description and the version;
- the main action, the way to start;
- a guide to how to play;
- a way back to the platform;
- Open Graph data;
- no guest cookie;
- its line in `public/robots.txt`, `Allow: /games/<slug>$`. Add it only in the pull request that releases the game,
  never while it is beta, because the file is public. `tests/Feature/PublicPagesTest.php` lists the exact lines.

<a id="landing-page"></a>

## Landing page

Every new game brings its own version of the start page, `/`: a table with the game's objects, some of which move when the
visitor touches them. Every page load shows one published game's table at random. Rule 7 in `.ai/rules/game-modules.md`
says what it must have. The start page finds the files by their names, so there is no page to change.

In `resources/games/<slug>/landing/`:

| File                             | What it holds                                                                                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stills.json`                    | The version of the stills, and for each window shape its media condition, still, widths and `sizes`. Copy the media conditions and the order. The `sizes` follow `landing.css` and the places                                                     |
| `crops.json`                     | Where the objects and the text are in the `wide` and the `tall` still: left, top, right and bottom, as shares of the picture                                                                                                                      |
| `layer.json`                     | The pieces of the moving layer in the order they are laid, with their places in each size. One with a `roll` rolls when it is pressed, and one with only an `outline` lifts. `measure` names the piece that tells how large the objects are drawn |
| `credits.en.md`, `credits.sv.md` | A section for `/credits`, headed "The picture of <game>'s table"                                                                                                                                                                                  |

In `public/landing/<slug>/`:

| File                                                  | Size                 | At most, AVIF                              | At most, WebP |
| ----------------------------------------------------- | -------------------- | ------------------------------------------ | ------------- |
| `table-wide-1280.avif` and `.webp`                    | 1280 x 720 px        | 130,000 bytes                              | 162,500 bytes |
| `table-wide-2560.avif` and `.webp`                    | 2560 x 1440 px       | 260,000 bytes                              | 325,000 bytes |
| `table-tall-720.avif` and `.webp`                     | 720 x 1280 px        | 90,000 bytes                               | 112,500 bytes |
| `table-tall-1080.avif` and `.webp`                    | 1080 x 1920 px       | 160,000 bytes                              | 200,000 bytes |
| `layer/<size>-<piece>.avif`, all of one size together | as `layer.json` says | 400,000 bytes, and 550,000 for `wide-2560` | none          |

- **Not while the game is beta.** The pictures and the built `layer.json` are public, so they would announce the game. Add
  the files in the pull request that releases it.
- **Leave out `isFallback`.** One scene has it, the one that `/` shows while no game is published.
- **How the first one is made:** `resources/art/landing/` has the scene, the scripts and the sources. `encode.py` and
  `layer.py` write the pictures, the versions and `layer.json`; the slug is `GAME` in `encode.py`.
- **Look at it** at `/dev/landing?game=<slug>` (local and testing only), also while the game is beta. Without `game` it
  shows the first one of the start page.

`tests/Feature/LandingArtTest.php` checks the files, the sizes, the bytes, the versions, the contrast of the text and that
no beta game has them. `resources/js/components/landing/stills.test.ts` compares every `stills.json` with `landing.css`.

<a id="lid-picture"></a>

## Lid picture

The game's box in the lobby has a picture on its lid when `resources/js/games/<slug>/` has all four files. Without them
the lid is plain, with the name. The lobby finds them by their names, so there is no page to change.

| File           | Size         | At most       |
| -------------- | ------------ | ------------- |
| `lid-448.avif` | 448 x 448 px | 30,000 bytes  |
| `lid-896.avif` | 896 x 896 px | 100,000 bytes |
| `lid-448.webp` | 448 x 448 px | 37,500 bytes  |
| `lid-896.webp` | 896 x 896 px | 125,000 bytes |

- **The art** fades to card stock, `#fcfcfa`, at every edge, so that it looks printed on the lid. Crop it tight to the
  subject. The lobby prints the name above it, so leave no room for the name and put no text in the picture.
- **Not while the game is beta.** Built files are public, so the picture would announce the game. Until then the files wait
  in `resources/games/<slug>/release/`, which is neither built nor served. Move them in the pull request that releases it.
- **How to make them:** the commands are in `resources/art/landing/SOURCES.md`, under "The lid picture of Destination
  Göteborg". They remove EXIF and XMP. Take the highest quality within the limit, look at each file, and write down where
  the art comes from.

`tests/Feature/Games/LidPictureTest.php` checks the files, the sizes and the bytes, also in `release/`, and that no beta
game has them where they are built.

## Avatars

From `.ai/rules/avatars.md`:

- A game contributes at most 2 avatars, declared in the manifest's `avatars()`: the English label by key. None is fine.
- Their keys are namespaced `<game-slug>/<name>`, in lowercase kebab-case, and permanent.
- Their art lives in the game's module folder, one SVG file for each avatar.

```php
public function avatars(): array
{
    return ['tic-tac-toe/red-cross' => 'Red cross'];
}
```

The Swedish label goes in `lang/sv/avatars.php`, by the same key: `'tic-tac-toe/red-cross' => 'Rött kryss',`. It never goes
in `lang/sv.json`, which every visitor gets. `tests/Feature/TranslationsTest.php` fails when a label is missing, left over
or in the wrong file.

`App\Avatars\Avatars` offers the avatars to everyone who may see the game, after the 12 general ones. A page that shows
another player's avatar sends `shownTo($player->avatar, $request->user())`, never the stored key: the key names the game,
so it would announce a beta game. When you retire an avatar, its players keep the key and are shown with their first letter.

The picture of `<slug>/<name>` is `resources/js/games/<slug>/avatars/<name>.svg`. `PlayerAvatar` finds it by the key, so
there is no page to change. Without a file, the first letter of the player's handle shows.

- **The drawing** is a painted wooden piece, front on, clear at 24 px, as section 10 of
  `docs/design/design-language.md` says. The 12 general ones in `resources/js/components/players/avatars/` are the examples.
- **The file** has `viewBox="0 0 64 64"` and starts with a disc that fills it, `#fcfcfa`, which covers the letter. It holds
  shapes only: no script, style, text, image or link. At most 4,096 bytes and 6 colours, the disc's included, each written
  as `#rrggbb`.
- **Not while the game is beta.** Built files are public, so the picture would announce the game. Its testers see the
  letter. Until then the files wait in `resources/games/<slug>/release/avatars/`. Move them in the pull request that
  releases it.

`tests/Feature/AvatarArtTest.php` checks the files and their names, and that no beta game has them where they are built. It
checks the drawings in `release/avatars/` too.

`games:sync` checks the avatars and writes nothing when one is wrong:

| Code                 | Meaning                                                          | Fix                                           |
| -------------------- | ---------------------------------------------------------------- | --------------------------------------------- |
| `[avatars.max]`      | The manifest has more than 2 avatars.                            | Contribute at most 2.                         |
| `[avatars.format]`   | A key is not `<own slug>/<name>` in kebab-case, or has no label. | Write `'<slug>/<name>' => '<English label>'`. |
| `[avatars.empty]`    | A label is empty.                                                | Write the English label.                      |
| `[avatars.encoding]` | A label is not valid UTF-8.                                      | Save the text as UTF-8.                       |
| `[avatars.length]`   | A key is longer than 255 characters.                             | Shorten the key.                              |

## Match lifecycle

A match is a row in the `games` table. Two columns tie it to its game:

| Moment        | `board_game_key`              | `board_game_version`           | Where                                                         |
| ------------- | ----------------------------- | ------------------------------ | ------------------------------------------------------------- |
| Room created  | set to the manifest's `key()` | null                           | `app/Games/DestinationGoteborg/Actions/CreateRoom.php:33`     |
| Match started | unchanged                     | the manifest's `version()`     | `app/Games/DestinationGoteborg/Actions/StartGame.php:26`      |
| Solo game     | set                           | set, because it starts at once | `app/Games/DestinationGoteborg/Actions/CreateSoloGame.php:38` |

The `board_game_key` column defaults to `destination-goteborg`, so a new game must always set its key.
`tests/Feature/Games/DestinationGoteborg/BoardGameColumnsTest.php` covers these moments, and
`tests/Feature/Games/DestinationGoteborg/GameKeyTest.php` shows how a game's routes answer 404 for a match of
another game.

## Bot levels

`App\Enums\BotLevel` holds the levels that Game Room knows: easy, normal and hard. A game offers only those it has a
bot for, and lists them in its own module, as `app/Games/DestinationGoteborg/Bots/LevelBots.php` does. Every request
that takes a level must accept only that list, with `Rule::enum(BotLevel::class)->only(LevelBots::levels())`. The plain
enum rule would also accept a level that the game has no bot for. The pages name a level with
`resources/js/lib/bot-level.ts`.

**A bot that takes over a seat** must play at a level that the game has. `Game::botLevels()` gives the seat of a person
the level normal while a bot holds it, so a game without a normal bot cannot use it as it is. A game names the level
of its takeover in one place of its own, as `LevelBots::TAKEOVER` in `app/Games/FourFevers/Bots/LevelBots.php` does,
and has a test that a bot takes over at that level. When the level changes, only that line changes.

<a id="chat"></a>

## Chat

People in a match can write to each other in every game that switches the chat on. The platform has the storage, the
routes, the limits and the parts of the page. A game does three things:

1. **The manifest** also implements `App\Games\Contracts\HasChat`, an empty marker.
2. **The page data of the match** holds `App\Http\Resources\ChatResource::for($game)`. It is `{gameId, channel}`, or null
   when the person has no chat: then draw nothing. Call it on a route behind `IdentifyGuest`, as it asks for the visitor's
   own seat.
3. **The table** places the button and the panel from `resources/js/components/chat/`, which
   `resources/js/hooks/use-chat.ts` feeds.

**Who may.** `GamePolicy::chat()` decides, on every request: a person with a seat, who has not left, in a started match
with a room code, of a game that has a chat and that they may see. Everyone else gets 404. The chat closes 24 hours
after the match ends (`Game::CHAT_HOURS`), counted from the match's `updated_at`. So a game never writes the row of a
finished match: that would keep the chat open longer.

**The live channel carries no text.** `ChatChanged` and `ChatTyping` are empty and go to `games.{id}.chat`, which is public
for a released game. Each page then fetches the messages over its own seat, by seat number and never with a name.

**Limits.** 300 characters on one line, and 20 messages a minute for each person. `chat:clean` deletes the messages when
the chat has closed. Those of a match that is deleted, or of an account, go with it.

There is no word filter and no way to report. Both must be looked at before a game ever matches strangers with each other.

<a id="sound"></a>

## Sound

Every game plays its sounds through the same player, so one switch and one volume count for all of them. There is nothing
to do on the server. A game does three things:

1. **Its files** are short MP3 files among its own pages and components. Import each with `?url&no-inline`. Without it a
   file under 4 KB ends up inside the script, and everyone downloads it.
2. **The table** calls `useSounds()` from `resources/js/hooks/use-sounds.ts` once, and plays a sound when its event is
   shown:

    ```tsx
    import moveUrl from './move.mp3?url&no-inline';

    const play = useSounds({ move: moveUrl });

    play('move');
    ```

3. **The switch and the volume** are in `resources/js/components/sound/`. `SoundButton` is always in view in a match, and
   `SoundVolume` is in the game's menu.

**When nothing is heard.** The browser starts no sound before the visitor has pressed something, so the files are fetched
at the first press if sound is on, and otherwise when it is turned on. `play()` leaves a sound out when sound is off, its
file has not arrived or the browser has paused the audio. It never waits and never throws, so a move can never depend on
it.

The rules are under "Sound" in section 10 of `docs/design/design-language.md`. Each licence must allow the file in a
public repository, and each source goes in the credits. To hear it, open `/dev/table`.

## Boundaries and discovery

The platform finds a game's parts in three ways:

- **Manifests**, listed in `config/games.php`, for the catalog (`games:sync`) and the routes
  (`GameRegistry::registerRoutes()`, called by `routes/web.php`, loads each manifest's `routesFile()` behind the check of the stage).
- **`app/Games/*/Console`**, for commands. `bootstrap/app.php` registers every command class in those folders.
- **The page-name convention**, `<slug>/pages/...`, for the layout. `resources/js/app.tsx` and
  `resources/views/app.blade.php` use the same pattern.

Command names are app-wide and must be unique. A module whose code remains keeps its commands registered, even when it
is not in `config/games.php`.

`tests/Feature/Games/ModuleBoundaryTest.php` checks only the `App\Games\DestinationGoteborg` namespace: platform files
under `app`, `bootstrap`, `config`, `routes` and `database` may not name it unless allowlisted. That check
does not look for imports of any other module. The test also checks that `resources/js/pages/players/` and the lobby import nothing from a
game's folder or routes, and that no file of the start page names a game's slug.

<a id="player-profile"></a>

## Player profile

The profile (`/profile` and `/players/{handle}`) counts the finished games of every game that the viewer may see. A
hidden game is left out as if it did not exist, and a retired game leaves the profile.

**Results.** The platform reads them from `game_seats`. A game writes them when a match finishes, and `recordResults()`
fills in any that are missing:

| Column        | Value                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------- |
| `placement`   | for every seat, bots too, from 1. 1 means won, and winners share it                         |
| `finished_at` | when the match finished. A seat without it does not count                                   |
| `left_early`  | true when a bot held the seat of the person at the end. It counts as played, never as a win |
| `score`       | the points, or null for a game without points                                               |

**A co-op game**, where the whole team wins or loses, has a manifest that also implements
`App\Games\Contracts\SharesResult`. It gives every seat, bots too, `placement` 1 on a win and 2 on a loss, and leaves
`score` null. The page that attaches guest games to an account then says won or lost instead of a place, or only finished
to someone who left early.

Anything else that a game wants to show comes from its own saved matches (`games.state`) when they hold it, or else from
the game's own tables, found by `game_id`. Do not add columns for it to `game_seats`. The trip, route and vehicle columns
there belong to Destination Göteborg, and are older than this rule.

A game has two ways to add its own part. Both are optional:

1. **The manifest** also implements `App\Games\Contracts\ShowsProfileDetails`. `profileDetails()` gets the player's
   finished seats of the game, oldest first, and returns what the page needs. The result goes to a public page: plain
   arrays only (no closures, models or Inertia props), and never names of others, email addresses, game IDs or seat IDs.
   When it throws, the profile is shown without it and offers to try again.
2. **`resources/js/games/<slug>/profile.tsx`** has up to four named exports, typed by `GameParts` in
   `resources/js/types/profile.ts`: `Mark` (on the game's lid), `Actions` (in the header, for the owner), `Showpiece`
   (under the game's name) and `Details` (under the points). All but `Mark` are drawn only when the game gives details.

The page finds that file by a glob, so no platform page imports it. A visitor downloads the `profile.tsx` of the game
that is shown, or of every game in the list, and the page waits for it for at most 5 seconds. When a file cannot be
fetched or comes too late, the page stands, the lid shows the first letter of the name and the header offers "Play".
When the game also gives details, or when `Details` crashes, the page says "Statistics could not be loaded" in its place,
with a button that loads the page anew. `Actions` that crashes gives way to "Play", `Mark` to the first letter of the
name, and `Showpiece` to nothing (see `resources/js/components/players/game-parts.ts` and `part-boundary.tsx`).

<a id="changing-a-game"></a>

## Changing and releasing a game

Every pull request that changes a game bumps its version (rule 3 of `.ai/rules/game-modules.md`):

| Part      | When                                                                                |
| --------- | ----------------------------------------------------------------------------------- |
| `X` major | the rules change, saved games or stats are no longer comparable, or a full redesign |
| `Y` minor | a new feature or a visible design change that keeps the rules                       |
| `Z` patch | a bug fix, a balance tweak, a copy fix                                              |

**What counts as a change to the game.** A changed file in one of its folders, or in one of its declared paths:

- `app/Games/<Folder>/`, `tests/Feature/Games/<Folder>/` and `tests/Unit/Games/<Folder>/`;
- `resources/js/games/<slug>/` and `resources/games/<slug>/`;
- each path the manifest's `versionedPaths()` returns. For Destination Göteborg that is `resources/maps/goteborg.json`.
  The other map files and the tile builders are platform and not versioned.

Loose files in those roots, such as `app/Games/GameRegistry.php`, and `app/Games/Contracts/` are platform. A change to
only the game's own `CHANGELOG.md` needs no bump, but its released headings are still checked.

**Test-only changes count.** A pull request that changes only a module's tests still needs a patch bump.

**CHANGELOG format** (`app/Games/<Folder>/CHANGELOG.md`):

- The top heading is `## [X.Y.Z]`, with an optional date after it: `## [1.2.0] - 2027-01-15`.
- The new section has notes.
- Every released heading stays, in its order. You may correct the notes inside a released section.
- Each pull request ships its own version. There is no `[Unreleased]` section.

**The manifest matches the changelog.** `version()` must equal the top heading. `tests/Feature/Games/ManifestVersionTest.php`
enforces it.

**Check locally** with `php artisan games:check-versions`. It compares your branch with `origin/main` by default; pass
`--base=<ref>` for another base. Commit first, because it refuses a dirty tree.

**Renaming a module folder** keeps its version line: the renamed module must bump, like any change. Rename one module per
pull request.

**A revert** ships as a new, higher version.

**Recovery**

| Situation                                                               | What to do                                                                                                                                                                                               |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| You switched to a branch with a lower version than your database synced | `php artisan games:sync --allow-downgrade`                                                                                                                                                               |
| An intentional rollback deploy runs an older version                    | `php artisan games:sync --allow-downgrade` on that deploy. To undo a change in code, ship a revert as a new, higher version instead.                                                                     |
| A game is retired                                                       | Delete all its folders and its `config/games.php` line in one pull request. The next `games:sync` marks its row retired; its matches keep their `board_game_key`. Registering it again restores the row. |
| You want a new slug or key                                              | You cannot. A slug never changes once synced and is never reused. A key never changes; a rename needs its own migration of matches, stats and avatar references (rule 5).                                |
| Two pull requests pick the same version                                 | The second one to merge rebases and bumps again.                                                                                                                                                         |

<a id="ci-troubleshooting"></a>

## CI troubleshooting

CI runs `php artisan games:check-versions --base=HEAD^1` on every pull request, in the "Check game versions" step of
the `ci` job. Every failure message ends with a link here. Exit 1 is a problem in the release content; exit 2 is a git,
configuration, dirty-tree or unexpected problem, and stops at the first error. For the version rules, see
[Changing and releasing a game](#changing-a-game).

| Code                   | Exit | Meaning                                                                                                                                              | Fix                                                                                                                                                                                                                                                                                   |
| ---------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version.not-bumped`   | 1    | The top version is not greater than the base.                                                                                                        | Add at least `## [<next>] - YYYY-MM-DD` with notes, choosing major, minor or patch per rule 3. Set `version()` in the manifest to match.                                                                                                                                              |
| `heading.malformed`    | 1    | The top heading is not `## [X.Y.Z]` (on your branch: file and line; on the base: the ref).                                                           | Put a `## [X.Y.Z]` heading on top.                                                                                                                                                                                                                                                    |
| `heading.history-lost` | 1    | A released `## [X.Y.Z]` heading on the base is gone or out of order.                                                                                 | Restore the named headings, in their order, below the new heading.                                                                                                                                                                                                                    |
| `body.empty`           | 1    | The new top section has no notes.                                                                                                                    | Add release notes.                                                                                                                                                                                                                                                                    |
| `module.orphan`        | 1    | A game folder that no registered manifest owns, or a missing `CHANGELOG.md` while module files remain.                                               | Register the manifest, restore the `CHANGELOG.md`, or delete the whole module.                                                                                                                                                                                                        |
| `module.unmapped`      | 2    | The manifest class is not in a `\Games\<Folder>\` namespace.                                                                                         | Move the manifest into `app/Games/<Folder>/`.                                                                                                                                                                                                                                         |
| `module.bad-path`      | 2    | A `versionedPaths()` entry is not a valid repo-relative path that exists.                                                                            | Fix the entry in the manifest. Deleting or renaming a declared file means updating `versionedPaths()` in the same pull request, plus its runtime readers (for `goteborg.json`: `app/Providers/AppServiceProvider.php` and `app/Games/DestinationGoteborg/Console/SimulateGames.php`). |
| `module.ambiguous`     | 2    | Two games share a Folder or slug, a path has two owners, declared paths overlap, or deleted and new modules in one diff are not exactly one of each. | Give each game its own Folder, slug and paths. Split a multi-module rename into separate pull requests.                                                                                                                                                                               |
| `git.dirty`            | 2    | Uncommitted changes under game paths or in `config/games.php`.                                                                                       | Commit them, then rerun.                                                                                                                                                                                                                                                              |
| `git.base-unresolved`  | 2    | `--base` is not a commit.                                                                                                                            | `git fetch origin main`, or pass `--base=<ref>`.                                                                                                                                                                                                                                      |
| `git.shallow`          | 2    | A git call failed because the clone is shallow.                                                                                                      | Locally, `git fetch --unshallow`. In CI, the checkout needs `fetch-depth: 2`.                                                                                                                                                                                                         |
| `git.no-merge-base`    | 2    | The base shares no history with your branch.                                                                                                         | Pass a `--base=<ref>` that shares history.                                                                                                                                                                                                                                            |
| `git.show-failed`      | 2    | Reading a base file failed.                                                                                                                          | Fix the named path or ref, then rerun.                                                                                                                                                                                                                                                |
| `git.failed`           | 2    | Another git call failed; the message names it.                                                                                                       | Fix the repository state, then rerun.                                                                                                                                                                                                                                                 |
| `guard.crash`          | 2    | An unexpected error.                                                                                                                                 | Rerun with `-v` for the trace. Report it if it persists.                                                                                                                                                                                                                              |

The guard only reads the repository, so it is always safe to rerun.

- **A broken manifest** fails earlier, in the "Setup Application" step, because `composer setup` runs `games:sync`.
  Those failures have `games:sync` codes like `[version.semver]` and end with `No changes written.`
- **Pull requests only.** Direct pushes to main are blocked, so the guard runs on pull requests only.
- **Up to date with main.** The committed ruleset, `.github/rulesets/protect-main.json`, sets
  `strict_required_status_checks_policy: true` and requires the `ci` check. So a pull request must be up to date with
  main before it merges, and CI runs the guard again against the current main. A version that another pull request took
  on main meanwhile fails `[version.not-bumped]` there. The repository cannot check that the live GitHub setting matches
  this file.

## Command reference

Naming: `game:*` commands act on matches, `chat:*` on their messages, `games:*` on the catalog, and
`map:*` build map assets. The names stay as they are.

| Command                | Owner                | Scope                                                                                | Example                                               |
| ---------------------- | -------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `games:sync`           | platform             | the `board_games` catalog, from `config/games.php`; deploy runs it                   | `php artisan games:sync`                              |
| `games:sync --check`   | platform             | whether the catalog matches the manifests; read-only; deploy runs it, and every hour | `php artisan games:sync --check`                      |
| `games:check-versions` | platform             | the version and changelog of every changed game                                      | `php artisan games:check-versions --base=origin/main` |
| `game:clean`           | platform             | abandoned rooms and games, and missing results of every game; runs hourly            | `php artisan game:clean`                              |
| `chat:clean`           | platform             | the messages of matches that ended more than 24 hours ago; runs every minute         | `php artisan chat:clean`                              |
| `game:play-overdue`    | platform             | the turns of rooms whose job was lost, in every game; runs every minute              | `php artisan game:play-overdue`                       |
| `map:terrain`          | platform             | the terrain tiles of Göteborg                                                        | `php artisan map:terrain --force`                     |
| `map:vector`           | platform             | the vector tiles of Göteborg                                                         | `php artisan map:vector --build=20261216`             |
| `game:simulate`        | Destination Göteborg | bot-only games and the balance table                                                 | `php artisan game:simulate --games=1000 --seed=1`     |
| `four-fevers:simulate` | Four Fevers          | matches with bots only, checked after every move, and their results                  | `php artisan four-fevers:simulate --level=hard`       |
| `map:routes`           | Destination Göteborg | the route geometry of the Göteborg map                                               | `php artisan map:routes --fresh`                      |
| `map:stills`           | Destination Göteborg | the stills of its front page, and the flight-preview base                            | `php artisan map:stills --preview`                    |
