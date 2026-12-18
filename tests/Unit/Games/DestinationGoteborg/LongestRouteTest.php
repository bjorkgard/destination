<?php

use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Scoring\LongestRoute;

it('finds the longest continuous path', function (array $routes, int $length, array $routeIds) {
    $routes = array_map(fn (array $route) => new Route(...$route, type: null, parallel: null, retired: false), $routes);

    $longest = LongestRoute::for($routes);

    expect($longest->length)->toBe($length)
        ->and($longest->routeIds)->toBe($routeIds);
})->with([
    'no routes' => [[], 0, []],
    'line' => [[['a', 'A', 'B', 2], ['b', 'C', 'B', 3]], 5, ['a', 'b']],
    'loop' => [[['a', 'A', 'B', 1], ['b', 'B', 'C', 2], ['c', 'C', 'A', 3]], 6, ['a', 'b', 'c']],
    'branch' => [[['a', 'X', 'A', 4], ['b', 'X', 'B', 2], ['c', 'X', 'C', 3]], 7, ['a', 'c']],
    'loop with a tail' => [
        [['a', 'A', 'B', 2], ['b', 'B', 'C', 2], ['c', 'C', 'A', 2], ['d', 'C', 'D', 5]],
        11,
        ['b', 'a', 'c', 'd'],
    ],
    'figure of eight through one station' => [
        [['a', 'X', 'A', 1], ['b', 'A', 'B', 2], ['c', 'B', 'X', 3], ['d', 'X', 'C', 1], ['e', 'C', 'D', 2], ['f', 'D', 'X', 3]],
        12,
        ['a', 'b', 'c', 'd', 'e', 'f'],
    ],
    'two separate groups' => [[['a', 'A', 'B', 2], ['b', 'B', 'C', 2], ['c', 'D', 'E', 5]], 5, ['c']],
    'equal paths in unsorted input' => [[['c', 'X', 'C', 2], ['b', 'X', 'B', 2], ['a', 'X', 'A', 2]], 4, ['a', 'b']],
]);
