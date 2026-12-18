<?php

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\Scoring\FinalScore;
use App\Games\DestinationGoteborg\Scoring\SeatResult;
use App\Games\DestinationGoteborg\State\SeatState;
use App\Games\DestinationGoteborg\VehicleType;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

/**
 * @param  list<SeatState>  $seats
 * @return list<SeatResult>
 */
function finalScores(array $seats): array
{
    return FinalScore::for(GameFixture::miniMap(), GameFixture::state($seats, phase: Phase::Finished, activeSeat: null));
}

it('adds completed trips, subtracts missed trips and gives the longest route 10 points', function () {
    [$first, $second] = finalScores([
        GameFixture::seat(score: 3, trips: ['t08', 't05'], claims: [
            new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0),
            new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 1),
        ]),
        GameFixture::seat(score: 10, claims: [new ClaimRoute('korsvagen-angered', VehicleType::Bike, 2)]),
    ]);

    expect($first)
        ->seat->toBe(0)
        ->score->toBe(3 + 10 - 7)
        ->placement->toBe(2)
        ->completedTripIds->toBe(['t08'])
        ->missedTripIds->toBe(['t05'])
        ->longestRoute->length->toBe(3)
        ->routeIds->toBe(['jarntorget-lindholmen', 'jarntorget-linneplatsen-a'])
        ->and($second)
        ->score->toBe(10 + 10)
        ->placement->toBe(1)
        ->longestRoute->length->toBe(5);
});

it('counts cars by the cards spent, with taxis as taxis', function () {
    [$seat] = finalScores([
        GameFixture::seat(claims: [
            new ClaimRoute('korsvagen-angered', VehicleType::Bike, 2),
            new ClaimRoute('jarntorget-brunnsparken', null, 3),
            new ClaimRoute('brunnsparken-lindholmen', VehicleType::Bike, 0),
        ]),
        GameFixture::seat(),
    ]);

    expect($seat->carsByType)->toEqual(['bike' => 7, 'taxi' => 5]);
});

it('gives 10 points to every seat that ties for the longest route', function () {
    $scores = array_map(fn (SeatResult $result) => $result->score, finalScores([
        GameFixture::seat(claims: [new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0)]),
        GameFixture::seat(claims: [new ClaimRoute('brunnsparken-korsvagen-a', VehicleType::Line1, 0)]),
        GameFixture::seat(claims: [new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0)]),
    ]));

    expect($scores)->toBe([10, 10, 0]);
});

it('gives no longest-route points when nobody has claimed a route', function () {
    $scores = array_map(fn (SeatResult $result) => $result->score, finalScores([GameFixture::seat(), GameFixture::seat()]));

    expect($scores)->toBe([0, 0]);
});

it('breaks ties by completed trips, then longest route, then shares the placement', function (array $seats, array $placements) {
    $results = finalScores($seats);

    expect(array_map(fn (SeatResult $result) => $result->placement, $results))->toBe($placements);
})->with([
    'completed trips before the longest route' => [[
        GameFixture::seat(score: 0, claims: [new ClaimRoute('brunnsparken-korsvagen-a', VehicleType::Line1, 0)]),
        GameFixture::seat(score: 4, trips: ['t04'], claims: [new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0)]),
    ], [2, 1]],
    'longest route' => [[
        GameFixture::seat(score: 10, claims: [new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0)]),
        GameFixture::seat(score: 0, claims: [new ClaimRoute('brunnsparken-korsvagen-a', VehicleType::Line1, 0)]),
    ], [2, 1]],
    'shared placement' => [[
        GameFixture::seat(score: 3),
        GameFixture::seat(score: 5),
        GameFixture::seat(score: 5),
    ], [3, 1, 1]],
]);
