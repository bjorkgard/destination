<?php

use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\FourFevers\FourFevers;

return [

    /*
    |--------------------------------------------------------------------------
    | Game Manifests
    |--------------------------------------------------------------------------
    |
    | The class of every game's manifest, which implements the contract
    | App\Games\Contracts\GameManifest. Destination Göteborg is the
    | reference implementation of a game module. After adding or changing
    | one, run `php artisan games:sync` to update the board_games table.
    |
    | Platform files may still import Destination Göteborg only through
    | the provisional allowlist in tests/Feature/Games/ModuleBoundaryTest.php.
    | To add or change a game, follow docs/adding-a-game.md.
    |
    */

    'manifests' => [
        DestinationGoteborg::class,
        FourFevers::class,
    ],

    /*
    |--------------------------------------------------------------------------
    | Repository Path
    |--------------------------------------------------------------------------
    |
    | The git repository that `php artisan games:check-versions` reads. It is
    | the application itself; tests point it at a temporary repository.
    |
    */

    'repository_path' => base_path(),

];
