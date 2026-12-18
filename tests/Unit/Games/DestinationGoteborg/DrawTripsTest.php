<?php

use App\Games\DestinationGoteborg\Actions\DrawTrips;
use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\Phase;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

it('offers three trips and puts the returned ones under the trip deck', function () {
    $engine = GameFixture::engine();
    $state = GameFixture::state(
        [GameFixture::seat(trips: ['t09']), GameFixture::seat()],
        tripDeck: ['t01', 't02', 't03', 't04', 't05'],
    );

    $offered = $engine->apply($state, 0, new DrawTrips)->state;
    $kept = $engine->apply($offered, 0, new KeepTrips(['t02']))->state;

    expect($offered->phase)->toBe(Phase::ChooseTrips)
        ->and($offered->activeSeat)->toBe(0)
        ->and($offered->seats[0]->offeredTrips)->toBe(['t01', 't02', 't03'])
        ->and($kept->tripDeck)->toBe(['t04', 't05', 't01', 't03'])
        ->and($kept->seats[0]->trips)->toBe(['t09', 't02'])
        ->and($kept->seats[0]->offeredTrips)->toBe([])
        ->and($kept->phase)->toBe(Phase::ChooseAction)
        ->and($kept->activeSeat)->toBe(1);
});

it('offers every remaining trip when fewer than three are left and requires keeping one', function (array $tripDeck, array $choices) {
    $engine = GameFixture::engine();
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], tripDeck: $tripDeck);

    $offered = $engine->apply($state, 0, new DrawTrips)->state;

    expect($offered->seats[0]->offeredTrips)->toBe($tripDeck)
        ->and($offered->tripDeck)->toBe([])
        ->and($engine->legalActions($offered, 0))->toEqualCanonicalizing($choices);
})->with([
    'two left' => [['t01', 't02'], [new KeepTrips(['t01']), new KeepTrips(['t02']), new KeepTrips(['t01', 't02'])]],
    'one left' => [['t01'], [new KeepTrips(['t01'])]],
]);

it('does not allow drawing trips from an empty trip deck', function () {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], tripDeck: []);

    expect(GameFixture::engine()->legalActions($state, 0))->not->toContainEqual(new DrawTrips);
});
