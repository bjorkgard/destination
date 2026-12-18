<?php

use App\Games\Contracts\GameManifest;
use App\Games\GameRegistry;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\Finder\SplFileInfo;

/**
 * Platform files that may still import the Destination Göteborg module, each with the reason. The list is provisional:
 * T37 (#46) shrinks it. Removing an entry is always allowed; adding one needs a reason and reviewer acceptance.
 */
const MODULE_IMPORT_ALLOWLIST = [
    'app/Models/Game.php' => 'casts the state to the game state, applies transitions, scores results and dispatches the jobs (T37)',
    'app/Policies/GamePolicy.php' => 'asks PlanFlight whether a finished match has a flight to share',
    'app/Enums/BotLevel.php' => 'maps each level to the bot class of the game',
    'app/Actions/Players/SummarizeGames.php' => 'counts the vehicle types of claimed routes for the player profile',
    'app/Actions/Players/AttachGuestGames.php' => 'advances a running match after a guest seat is taken over on login',
    'app/Actions/Players/DeleteAccount.php' => 'removes the seats of a deleted account through RemoveSeat',
    'app/Http/Controllers/Players/PlayerController.php' => 'draws the flights on the player profile with PlanFlight and GameMap',
    'app/Console/Commands/PlayOverdueTurns.php' => 'plays the overdue turns of every room (T37)',
    'app/Console/Commands/RenderCityStills.php' => 'renders flight previews with DrawFlightPreview',
    'app/Jobs/LetBotAct.php' => 'keeps its class name so queued jobs survive the move; moves into the module later',
    'app/Jobs/EndTurnAtDeadline.php' => 'keeps its class name so queued jobs survive the move; moves into the module later',
    'app/Providers/AppServiceProvider.php' => 'binds the GameMap singleton',
    'bootstrap/app.php' => 'registers the module commands and renders a rate-limited room page with RoomController',
    'routes/web.php' => 'routes to the module controllers until the manifest loads the routes file (T09)',
    'config/games.php' => 'registers the manifest',
    'database/factories/GameFactory.php' => 'builds started matches with the engine, the map and the manifest',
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
        .'). T37 (#46, E2: decouple the platform from Destination Göteborg) must land before a second game.');
});
