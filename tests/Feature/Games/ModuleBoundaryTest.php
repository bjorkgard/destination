<?php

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

/**
 * What the platform page files import from a game's folder, routes or actions, by file.
 *
 * @param  iterable<SplFileInfo>  $files
 * @return list<string>
 */
function gameImports(iterable $files): array
{
    $games = implode('|', array_map(basename(...), File::directories(resource_path('js/games'))));

    return collect($files)
        ->flatMap(fn (SplFileInfo $file) => Str::of($file->getContents())
            ->matchAll('#(?:\bfrom|\bimport\s*\(?)\s*[\'"]([^\'"]+)[\'"]#')
            ->filter(fn (string $import) => Str::isMatch("#(^|/)(games/|routes/({$games})(/|$)|actions/App(/Games|$))#", $import))
            ->map(fn (string $import) => "{$file->getFilename()} imports {$import}."))
        ->values()
        ->all();
}

it('lets the profile page reach a game only through the glob', function () {
    expect(gameImports(File::allFiles(resource_path('js/pages/players'))))
        ->toBe([], "Put it in the game's profile.tsx, which components/players/game-parts.ts finds.");
});

it('lets the lobby, its preview and its boxes load no code of a game', function () {
    $files = [
        ...File::allFiles(resource_path('js/components/lobby')),
        ...array_map(fn (string $page) => new SplFileInfo(resource_path("js/pages/{$page}.tsx"), '', "{$page}.tsx"), ['lobby', 'dev/lobby']),
    ];

    // gameParts() and GameLid load the profile.tsx of every game.
    $loaders = array_filter($files, fn (SplFileInfo $file) => Str::contains($file->getContents(), ['GameLid', 'gameParts', 'game-lid', 'game-parts']));

    expect(gameImports($files))->toBe([])
        ->and(array_map(fn (SplFileInfo $file) => $file->getFilename(), array_values($loaders)))->toBe([]);
});

it('lets no file of the start page name a game', function () {
    $files = [
        app_path('Http/LandingScenes.php'),
        app_path('Http/Controllers/LandingController.php'),
        resource_path('views/landing.blade.php'),
        resource_path('js/pages/landing.tsx'),
        resource_path('js/pages/dev/landing.tsx'),
        ...array_filter(File::files(resource_path('js/components/landing')), fn (SplFileInfo $file) => ! str_ends_with($file->getFilename(), '.test.ts')),
    ];
    $slugs = array_map(basename(...), [...File::directories(resource_path('js/games')), ...File::directories(resource_path('games'))]);

    expect($slugs)->not->toBeEmpty();
    foreach ($files as $file) {
        expect(Str::contains(File::get($file), $slugs))->toBeFalse("{$file} names a game. Put what belongs to the game in resources/games/<slug>/landing/.");
    }
});
