<?php

use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\IllegalAction;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\State\SeatState;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

it('gives an identical state for the same seed and a different one for another seed', function () {
    $engine = GameFixture::engine();

    $state = $engine->start(3, 'alpha')->state;

    expect($engine->start(3, 'alpha')->state)->toEqual($state)
        ->and($engine->start(3, 'beta')->state)->not->toEqual($state);
});

it('deals every seat four cards and three trips beside five face-up cards', function (int $seats) {
    $state = GameFixture::engine()->start($seats, 'alpha')->state;

    expect($state->phase)->toBe(Phase::StartingTrips)
        ->and($state->activeSeat)->toBeNull()
        ->and($state->seats)->toHaveCount($seats)
        ->and(array_map(fn (SeatState $seat) => count($seat->cards), $state->seats))->each->toBe(4)
        ->and(array_map(fn (SeatState $seat) => count($seat->offeredTrips), $state->seats))->each->toBe(3)
        ->and($state->faceUp)->toHaveCount(5)
        ->and($state->tripDeck)->toHaveCount(15 - 3 * $seats);
})->with([2, 5]);

it('draws the seat order from the seed', function () {
    $firstSeats = array_map(
        fn (int $seed) => GameFixture::engine()->start(3, "seed-{$seed}")->state->turnOrder[0],
        range(1, 30),
    );

    expect(array_unique($firstSeats))->toHaveCount(3);
});

it('rejects a game without 2 to 5 seats', function (int $seats) {
    GameFixture::engine()->start($seats, 'alpha');
})->with([1, 6])->throws(InvalidArgumentException::class, '2 to 5 seats');

it('rejects a map with too few trips for the seats', function () {
    $data = GameFixture::miniMapData();
    $data['trips'] = array_slice($data['trips'], 0, 8);

    (new Engine(GameMap::fromArray($data)))->start(3, 'alpha');
})->throws(InvalidArgumentException::class, 'trips');

it('starts play after the last seat has chosen trips, in any order', function (array $order) {
    $engine = GameFixture::engine();
    $state = $engine->start(3, 'alpha')->state;

    foreach ($order as $position => $seat) {
        expect($state->phase)->toBe(Phase::StartingTrips);

        $kept = array_slice($state->seats[$seat]->offeredTrips, 0, 2);
        $state = $engine->apply($state, $seat, new KeepTrips($kept))->state;

        expect($state->seats[$seat]->trips)->toEqualCanonicalizing($kept)
            ->and($engine->legalActions($state, $seat) === [])->toBe($position < 2 || $state->turnOrder[0] !== $seat);
    }

    expect($state->phase)->toBe(Phase::ChooseAction)
        ->and($state->activeSeat)->toBe($state->turnOrder[0])
        ->and($state->tripDeck)->toHaveCount(6 + 3);
})->with(['in seat order' => [[0, 1, 2]], 'in another order' => [[2, 0, 1]]]);

it('accepts the kept trips in any order', function () {
    $engine = GameFixture::engine();
    $state = $engine->start(2, 'alpha')->state;
    $kept = array_reverse($state->seats[0]->offeredTrips);

    $state = $engine->apply($state, 0, new KeepTrips($kept))->state;

    expect($state->seats[0]->trips)->toEqualCanonicalizing($kept);
});

it('rejects keeping fewer than two starting trips', function (int $count) {
    $engine = GameFixture::engine();
    $state = $engine->start(2, 'alpha')->state;

    $engine->apply($state, 0, new KeepTrips(array_slice($state->seats[0]->offeredTrips, 0, $count)));
})->with([0, 1])->throws(IllegalAction::class);

it('rejects keeping a trip twice or a trip offered to another seat', function (Closure $choose) {
    $engine = GameFixture::engine();
    $state = $engine->start(2, 'alpha')->state;

    expect(fn () => $engine->apply($state, 0, new KeepTrips($choose($state->seats))))->toThrow(IllegalAction::class);
})->with([
    'same trip twice' => [fn (array $seats) => [$seats[0]->offeredTrips[0], $seats[0]->offeredTrips[0]]],
    'trip of another seat' => [fn (array $seats) => [$seats[0]->offeredTrips[0], $seats[1]->offeredTrips[0]]],
]);
