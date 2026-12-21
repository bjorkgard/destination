<?php

use App\Games\Contracts\GameManifest;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\GameRegistry;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\Finder\SplFileInfo;

/**
 * Platform files that may still import the Destination Göteborg module, each with the reason and, where one is planned,
 * the task that removes it. Removing an entry is always allowed; adding one needs a reason and reviewer acceptance.
 */
const MODULE_IMPORT_ALLOWLIST = [
    'app/Policies/GamePolicy.php' => 'asks PlanFlight whether a finished match has a flight to share',
    'app/Enums/BotLevel.php' => 'maps each level to the bot class of the game',
    'app/Actions/Players/SummarizeGames.php' => 'counts the vehicle types of claimed routes for the player profile, until per-game stats (T22)',
    'app/Http/Controllers/Players/PlayerController.php' => 'draws the flights on the player profile with PlanFlight and GameMap, until per-game stats (T22)',
    'app/Jobs/LetBotAct.php' => 'legacy class names for queued jobs, removed next release',
    'app/Jobs/EndTurnAtDeadline.php' => 'legacy class names for queued jobs, removed next release',
    'app/Providers/AppServiceProvider.php' => 'binds the GameMap singleton',
    'config/games.php' => 'registers the manifest',
    'database/migrations/2026_12_15_141003_fill_in_game_seat_results.php' => 'historical migration, predates board_game_key',
    'database/factories/GameFactory.php' => 'builds started Destination matches for tests with the engine, the map and the manifest',
];

/**
 * The PHP files outside the module, under app, bootstrap, config, routes and database, that name the module namespace,
 * plainly or escaped.
 *
 * @return list<string>
 */
function moduleImporters(): array
{
    return collect(['app', 'bootstrap', 'config', 'routes', 'database'])
        ->flatMap(fn (string $folder) => File::allFiles(base_path($folder)))
        ->filter(fn (SplFileInfo $file) => $file->getExtension() === 'php')
        ->map(fn (SplFileInfo $file) => str_replace(base_path().'/', '', $file->getPathname()))
        ->reject(fn (string $path) => str_starts_with($path, 'app/Games/DestinationGoteborg/') || str_starts_with($path, 'bootstrap/cache/'))
        ->filter(fn (string $path) => Str::contains(File::get(base_path($path)), ['App\Games\DestinationGoteborg', 'App\\\\Games\\\\DestinationGoteborg']))
        ->sort()
        ->values()
        ->all();
}

it('lets only allowlisted platform files import the module', function () {
    $violations = array_map(
        fn (string $path) => "{$path} imports App\Games\DestinationGoteborg. Move it into the module, depend on GameRegistry or the contract, or add an allowlist entry with a one-line reason.",
        array_values(array_diff(moduleImporters(), array_keys(MODULE_IMPORT_ALLOWLIST))),
    );

    expect($violations)->toBe([]);
});

it('allowlists only platform files that still import the module', function () {
    $stale = array_map(
        fn (string $path) => "{$path} no longer imports App\Games\DestinationGoteborg. Remove its allowlist entry.",
        array_values(array_diff(array_keys(MODULE_IMPORT_ALLOWLIST), moduleImporters())),
    );

    expect($stale)->toBe([]);
});

it('registers at most one game that is not beta', function () {
    $public = array_map(
        fn (GameManifest $manifest) => $manifest::class,
        array_values(array_filter(app(GameRegistry::class)->manifests(), fn (GameManifest $manifest) => ! $manifest->isBeta())),
    );

    expect(count($public))->toBeLessThanOrEqual(1, 'config/games.php registers more than one game that is not beta ('.implode(', ', $public)
        .'). Routes belong to Destination Göteborg until T09, beta is checked on the server from T12 and stats count per game from T22; all three must land first.');
});

it('registers only Destination Göteborg in production config until T12', function () {
    // Read from the file, so a test that sets games.manifests at runtime cannot hide a change to it.
    expect((require base_path('config/games.php'))['manifests'])->toBe([DestinationGoteborg::class], 'config/games.php registers a game besides '
        .'Destination Göteborg. Until beta is checked on the server (T12), a new game stays on its own unmerged branch. '
        .'See docs/adding-a-game.md#before-t12.');
});
