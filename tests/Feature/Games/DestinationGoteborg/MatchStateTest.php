<?php

use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\MatchState;
use App\Models\Game;

it('refuses a game state object as the stored state of a match', function () {
    $game = Game::factory()->create();

    expect(fn () => $game->state = MatchState::of($game))->toThrow(TypeError::class);
});

it('stores the state of a match as it was put', function () {
    $game = Game::factory()->create();
    $state = app(Engine::class)->start(3, 'match-state')->state;

    MatchState::put($game, $state);
    $game->save();

    expect(MatchState::of($game->refresh())->toArray())->toBe($state->toArray())
        ->and($game->state)->toEqual($state->toArray());
});

it('has no state in a room that has not started', function () {
    $room = $this->createRoom();

    expect($room->state)->toBeNull()
        ->and(MatchState::of($room))->toBeNull();
});
