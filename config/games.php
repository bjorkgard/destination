<?php

use App\Games\DestinationGoteborg\DestinationGoteborg;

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
    | T37 (E2) must land before a second game that is not beta is added. The
    | adding-a-game guide lands in T10.
    |
    */

    'manifests' => [
        DestinationGoteborg::class,
    ],

];
