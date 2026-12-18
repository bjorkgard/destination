<?php

use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\VehicleType;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

it('finds a station, route and trip by ID', function () {
    $map = GameFixture::miniMap();

    expect($map->version)->toBe(1)
        ->and($map->station('jarntorget')->name)->toBe('Järntorget')
        ->and($map->route('jarntorget-lindholmen')->type)->toBe(VehicleType::Ferry)
        ->and($map->route('brunnsparken-lindholmen')->type)->toBeNull()
        ->and($map->trip('t01')->to)->toBe('linneplatsen');
});

it('rejects an ID that is not on the map', function (string $method) {
    GameFixture::miniMap()->{$method}('missing');
})->with(['station', 'route', 'trip'])->throws(InvalidArgumentException::class, '"missing"');

it('rejects an invalid map', function (array $change, string $message) {
    $data = array_replace_recursive(GameFixture::miniMapData(), $change);

    expect(fn () => GameMap::fromArray($data))->toThrow(InvalidArgumentException::class, $message);
})->with([
    'duplicate station ID' => [
        ['stations' => [1 => ['id' => 'jarntorget']]],
        'Duplicate ID "jarntorget" in stations.',
    ],
    'duplicate route ID' => [
        ['routes' => [3 => ['id' => 'jarntorget-brunnsparken']]],
        'Duplicate ID "jarntorget-brunnsparken" in routes.',
    ],
    'duplicate trip ID' => [
        ['trips' => [1 => ['id' => 't01']]],
        'Duplicate ID "t01" in trips.',
    ],
    'route to an unknown station' => [
        ['routes' => [2 => ['to' => 'atlantis']]],
        '"jarntorget-brunnsparken" has the unknown station "atlantis".',
    ],
    'trip to an unknown station' => [
        ['trips' => [0 => ['from' => 'atlantis']]],
        '"t01" has the unknown station "atlantis".',
    ],
    'length of 0' => [
        ['routes' => [2 => ['length' => 0]]],
        'Route "jarntorget-brunnsparken" must have a length from 1 to 6.',
    ],
    'length of 7' => [
        ['routes' => [2 => ['length' => 7]]],
        'Route "jarntorget-brunnsparken" must have a length from 1 to 6.',
    ],
    'taxi route' => [
        ['routes' => [2 => ['type' => 'taxi']]],
        'Route "jarntorget-brunnsparken" has the invalid type "taxi".',
    ],
    'unknown route type' => [
        ['routes' => [2 => ['type' => '7']]],
        'Route "jarntorget-brunnsparken" has the invalid type "7".',
    ],
    'one-sided parallel partner' => [
        ['routes' => [1 => ['parallel' => null]]],
        'Route "jarntorget-linneplatsen-a" has a one-sided parallel partner.',
    ],
    'route that is its own parallel partner' => [
        ['routes' => [2 => ['parallel' => 'jarntorget-brunnsparken']]],
        'Route "jarntorget-brunnsparken" has a one-sided parallel partner.',
    ],
    'parallel partners with different end stations' => [
        ['routes' => [1 => ['to' => 'korsvagen']]],
        'Route "jarntorget-linneplatsen-a" and its parallel partner have different end stations.',
    ],
    'station that only a retired route reaches' => [
        ['routes' => [8 => ['retired' => true], 9 => ['retired' => true]]],
        'Station "angered" cannot be reached.',
    ],
    'station ID that looks like a number' => [
        ['stations' => [1 => ['id' => '1e1']]],
        'The ID "1e1" in stations is invalid.',
    ],
    'route ID with a capital' => [
        ['routes' => [2 => ['id' => 'Route']]],
        'The ID "Route" in routes is invalid.',
    ],
    'trip ID that looks like a number' => [
        ['trips' => [1 => ['id' => '10']]],
        'The ID "10" in trips is invalid.',
    ],
    'missing field' => [
        ['stations' => [6 => ['id' => 'saltholmen']]],
        'Record 6 in stations has no "name".',
    ],
]);

it('rejects a file that is missing or is not JSON', function (string $path) {
    expect(fn () => GameMap::fromFile($path))->toThrow(InvalidArgumentException::class, $path);
})->with(['missing' => __DIR__.'/missing.json', 'not JSON' => __FILE__]);

it('finds a retired route by ID but does not list it as playable', function () {
    $map = GameFixture::miniMap();

    $playableIds = array_map(fn (Route $route) => $route->id, $map->playableRoutes());

    expect($map->route('jarntorget-korsvagen')->retired)->toBeTrue()
        ->and($playableIds)->toHaveCount(11)->not->toContain('jarntorget-korsvagen');
});
