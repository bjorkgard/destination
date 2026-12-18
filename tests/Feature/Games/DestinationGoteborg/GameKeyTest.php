<?php

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\Game;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\Fixtures\Games\CounterGame;

/**
 * A match of another game, with Anna as its host in seat 0.
 */
function otherGameMatch(string $key, GameStatus $status, string $guestHash): Game
{
    $game = CounterGame::createMatch($status, ['board_game_key' => $key]);
    $game->seats()->where('seat', 0)->update(['guest_hash' => $guestHash, 'is_host' => true]);

    return $game;
}

beforeEach(function () {
    config(['games.manifests' => [DestinationGoteborg::class, ConfigurableGame::class, CounterGame::class]]);
    app()->instance(ConfigurableGame::class, new ConfigurableGame(isBeta: true));
});

it('answers 404 on its room routes for a room of any other game, even to its host', function (string $method, string $path) {
    foreach (['configurable-game', 'counter-game', 'gone-game'] as $key) {
        $room = otherGameMatch($key, GameStatus::Lobby, $this->guestHash('Anna'));

        $response = $this->actAsGuest('Anna')->{strtolower($method)}(str_replace('CODE', $room->code, $path));

        $response->assertNotFound();
        expect($response->inertiaProps('status'))->toBe('unknown', "{$key} {$method} {$path}");
    }
})->with([
    'the page' => ['GET', '/spel/rum/CODE'],
    'joining' => ['POST', '/spel/rum/CODE/platser'],
    'leaving' => ['DELETE', '/spel/rum/CODE/platser/0'],
    'starting' => ['POST', '/spel/rum/CODE/start'],
]);

it('shows a room of another game exactly like a wrong code', function () {
    $room = otherGameMatch('counter-game', GameStatus::Lobby, $this->guestHash('Anna'));

    $other = $this->actAsGuest('Anna')->get("/spel/rum/{$room->code}");
    $wrong = $this->actAsGuest('Anna')->get('/spel/rum/ZZZZZZ');

    expect($other->inertiaProps('code'))->toBe($room->code)
        ->and($wrong->inertiaProps('code'))->toBe('ZZZZZZ')
        ->and(json_encode($other->inertiaProps()))->not->toContain($room->id)->not->toContain('board_game_key');
});

it('answers 404 on its match routes for a match of any other game, even to a seat in it', function (string $method, string $path) {
    foreach (['configurable-game', 'counter-game', 'gone-game'] as $key) {
        $game = otherGameMatch($key, GameStatus::Playing, $this->guestHash('Anna'));

        $this->actAsGuest('Anna')->{strtolower($method)}(str_replace('ID', (string) $game->id, $path))
            ->assertNotFound();
    }
})->with([
    'the page' => ['GET', '/spel/ID'],
    'the state' => ['GET', '/spel/ID/lage'],
    'an action' => ['POST', '/spel/ID/actions'],
    'taking a seat' => ['POST', '/spel/ID/plats'],
    'leaving' => ['DELETE', '/spel/ID/plats'],
    'sharing the flight' => ['POST', '/spel/ID/flyg'],
    'registering the flight' => ['GET', '/spel/ID/flyg/registrera'],
]);
