<?php

use App\Enums\GameStatus;
use App\Models\Game;
use Tests\Fixtures\Games\CounterGame;

it('stores the state of another game as the game wrote it', function () {
    $game = CounterGame::createMatch(GameStatus::Playing, ['state' => ['count' => 7]]);

    expect(Game::query()->find($game->id))->state->toBe(['count' => 7])
        ->and(json_decode($game->getRawOriginal('state'), true))->toBe(['count' => 7]);
});

it('reads the state of a room that has not started as null, without its game registered', function () {
    $room = CounterGame::createMatch(GameStatus::Lobby);

    expect(Game::query()->find($room->id))->state->toBeNull();
});
