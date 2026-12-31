<?php

use App\Enums\GameStage;
use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\Game;
use App\Models\SharedFlight;
use App\Models\User;
use Illuminate\Support\Str;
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
    app()->instance(ConfigurableGame::class, new ConfigurableGame(stage: GameStage::Beta));
});

it('answers 404 on its room routes for a room of any other game, even to its host', function (string $method, string $path) {
    foreach (['configurable-game', 'counter-game', 'gone-game'] as $key) {
        $room = otherGameMatch($key, GameStatus::Lobby, $this->guestHash('Anna'));

        $response = $this->actAsGuest('Anna')->{strtolower($method)}(str_replace('CODE', $room->code, $path));

        $response->assertNotFound();
        expect($response->inertiaProps('status'))->toBe('unknown', "{$key} {$method} {$path}");
    }
})->with([
    'the page' => ['GET', '/games/destination-goteborg/rooms/CODE'],
    'joining' => ['POST', '/games/destination-goteborg/rooms/CODE/seats'],
    'leaving' => ['DELETE', '/games/destination-goteborg/rooms/CODE/seats/0'],
    'starting' => ['POST', '/games/destination-goteborg/rooms/CODE/start'],
]);

it('shows a room of another game exactly like a wrong code', function () {
    $room = otherGameMatch('counter-game', GameStatus::Lobby, $this->guestHash('Anna'));

    $other = $this->actAsGuest('Anna')->get("/games/destination-goteborg/rooms/{$room->code}");
    $wrong = $this->actAsGuest('Anna')->get('/games/destination-goteborg/rooms/ZZZZZZ');

    expect($other->inertiaProps('code'))->toBe($room->code)
        ->and($wrong->inertiaProps('code'))->toBe('ZZZZZZ')
        ->and(json_encode($other->inertiaProps()))->not->toContain($room->id)->not->toContain('board_game_key');
});

it('answers a room of another game in the language of the visitor, like a wrong code', function () {
    $room = otherGameMatch('counter-game', GameStatus::Lobby, $this->guestHash('Anna'));

    $this->withHeader('Accept-Language', 'sv')->get("/games/destination-goteborg/rooms/{$room->code}")
        ->assertNotFound()
        ->assertSee('<html lang="sv"', false);
});

it('answers 404 on its match routes for a match of any other game, even to a seat in it', function (string $method, string $path) {
    foreach (['configurable-game', 'counter-game', 'gone-game'] as $key) {
        $game = otherGameMatch($key, GameStatus::Playing, $this->guestHash('Anna'));

        $this->actAsGuest('Anna')->{strtolower($method)}(str_replace('ID', (string) $game->id, $path))
            ->assertNotFound();
    }
})->with([
    'the page' => ['GET', '/games/destination-goteborg/matches/ID'],
    'the state' => ['GET', '/games/destination-goteborg/matches/ID/state'],
    'an action' => ['POST', '/games/destination-goteborg/matches/ID/actions'],
    'taking a seat' => ['POST', '/games/destination-goteborg/matches/ID/seat'],
    'leaving' => ['DELETE', '/games/destination-goteborg/matches/ID/seat'],
    'sharing the flight' => ['POST', '/games/destination-goteborg/matches/ID/flight'],
    'registering the flight' => ['GET', '/games/destination-goteborg/matches/ID/flight/register'],
]);

it('answers a flight or match of another game exactly like an unknown one, even to its player', function (string $method, string $path, string $accept) {
    config(['app.debug' => false]);
    $player = User::factory()->create();
    $game = otherGameMatch('counter-game', GameStatus::Playing, $this->guestHash('Anna'));
    $game->seats[0]->update(['user_id' => $player->id]);
    $flight = SharedFlight::factory()->for($game->seats[0], 'seat')->create();
    $address = fn (string $token, string $id) => strtr($path, ['TOKEN' => $token, 'ID' => $id]);
    [$unknownToken, $unknownId] = [str_repeat('a', 22), Str::uuid7()->toString()];
    $ask = fn (string $uri) => $this->actingAs($player)
        ->{strtolower($method)}($uri, headers: ['Accept' => $accept, 'Accept-Language' => 'sv'])->assertNotFound();

    // The unknown one first: the language that a request chooses stays for the next one in a test.
    $unknown = $ask($address($unknownToken, $unknownId));
    $other = $ask($address($flight->token, $game->id));

    expect(str_replace([$flight->token, $game->id], [$unknownToken, $unknownId], $other->getContent()))->toBe($unknown->getContent())
        ->and($other->headers->all('vary'))->toBe($unknown->headers->all('vary'));
    $this->assertModelExists($flight);
})->with([
    'viewing a flight' => ['GET', '/games/destination-goteborg/flights/TOKEN'],
    'deleting a flight' => ['DELETE', '/games/destination-goteborg/flights/TOKEN'],
    'a match' => ['GET', '/games/destination-goteborg/matches/ID'],
])->with(['HTML' => 'text/html', 'JSON' => 'application/json']);
