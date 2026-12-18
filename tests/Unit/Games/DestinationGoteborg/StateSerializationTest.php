<?php

use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\State\GameState;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

it('restores an equal state from JSON in every phase', function () {
    $phases = [];

    foreach (GameFixture::randomGame(3, 'serialize') as $transition) {
        $state = $transition->state;
        $phases[$state->phase->name] = true;

        $restored = GameState::fromArray(json_decode(json_encode($state->toArray(), JSON_THROW_ON_ERROR), true));

        expect($restored->toArray())->toBe($state->toArray());
    }

    foreach (Phase::cases() as $phase) {
        expect($phases)->toHaveKey($phase->name);
    }
});
