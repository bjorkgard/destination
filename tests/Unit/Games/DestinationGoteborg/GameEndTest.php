<?php

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\Pass;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\VehicleType;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

it('gives every seat exactly one more turn after a seat falls below 3 cars', function () {
    $engine = GameFixture::engine();
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('ferry'), carsLeft: 3),
        GameFixture::seat(cards: GameFixture::cards('1', '1'), carsLeft: 4),
        GameFixture::seat(),
    ], turnOrder: [2, 0, 1], deck: array_fill(0, 20, VehicleType::Bike));

    $state = $engine->apply($state, 0, new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0))->state;
    $turns = [$state->activeSeat];
    $state = $engine->apply($state, 1, new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0))->state;

    while ($state->phase !== Phase::Finished) {
        $turns[] = $state->activeSeat;
        $state = $engine->apply($state, $state->activeSeat, new DrawBlind)->state;
        $state = $engine->apply($state, $state->activeSeat, new DrawBlind)->state;
    }

    expect($turns)->toBe([1, 2, 0])
        ->and($state->seats[1]->carsLeft)->toBe(2)
        ->and($state->activeSeat)->toBeNull()
        ->and($engine->legalActions($state, 0))->toBe([]);
});

it('does not start the last round with 3 cars left', function () {
    $state = GameFixture::state([GameFixture::seat(cards: GameFixture::cards('ferry'), carsLeft: 4), GameFixture::seat()]);

    $next = GameFixture::engine()->apply($state, 0, new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0))->state;

    expect($next->seats[0]->carsLeft)->toBe(3)
        ->and($next->turnsLeft)->toBeNull();
});

it('ends the game when every seat passes in succession', function () {
    $engine = GameFixture::engine();
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], deck: [], faceUp: []);

    $first = $engine->apply($state, 0, new Pass)->state;
    $second = $engine->apply($first, 1, new Pass)->state;

    expect($first->phase)->toBe(Phase::ChooseAction)
        ->and($first->activeSeat)->toBe(1)
        ->and($second->phase)->toBe(Phase::Finished);
});

it('starts counting passes again after another action', function () {
    $engine = GameFixture::engine();
    $state = GameFixture::state([
        GameFixture::seat(),
        GameFixture::seat(cards: GameFixture::cards('ferry')),
        GameFixture::seat(),
    ], deck: [], faceUp: []);

    $state = $engine->apply($state, 0, new Pass)->state;
    $state = $engine->apply($state, 1, new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0))->state;
    $state = $state->with(faceUp: []);
    $state = $engine->apply($state, 2, new Pass)->state;
    $afterTwoPasses = $engine->apply($state, 0, new Pass)->state;
    $afterThreePasses = $engine->apply($afterTwoPasses, 1, new Pass)->state;

    expect($afterTwoPasses->phase)->toBe(Phase::ChooseAction)
        ->and($afterThreePasses->phase)->toBe(Phase::Finished);
});
