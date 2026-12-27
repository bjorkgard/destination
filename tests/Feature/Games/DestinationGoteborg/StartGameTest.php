<?php

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\Rules;
use App\Models\Game;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

it('shows the start page', function () {
    $this->get(route('destination-goteborg.play.create'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('destination-goteborg/pages/games/create'));
});

it('creates a seat for the person and each bot, keeps the bots\' trips and redirects to the game', function () {
    $response = $this->post(route('destination-goteborg.play.store'), ['bots' => ['easy', 'normal', 'easy']]);

    $game = Game::query()->sole();
    $response->assertRedirect(route('destination-goteborg.matches.show', $game));

    expect($game)
        ->version->toBe(1)
        ->map_version->toBe(1)
        ->seed->toMatch('/^[0-9a-f]{64}$/')
        ->and($game->seats->pluck('bot_level', 'seat')->all())->toBe([
            0 => null,
            1 => BotLevel::Easy,
            2 => BotLevel::Normal,
            3 => BotLevel::Easy,
        ])
        ->and($game->seats->pluck('name')->unique())->toHaveCount(4)
        ->and(MatchState::of($game)->phase)->toBe(Phase::StartingTrips)
        ->and(MatchState::of($game)->seats[0]->offeredTrips)->toHaveCount(Rules::TRIPS_OFFERED);

    foreach ([1, 2, 3] as $bot) {
        expect(MatchState::of($game)->seats[$bot])
            ->offeredTrips->toBe([])
            ->and(count(MatchState::of($game)->seats[$bot]->trips))->toBeGreaterThanOrEqual(Rules::STARTING_TRIPS_KEPT);
    }
});

it('gives every game a seed of its own', function () {
    $this->post(route('destination-goteborg.play.store'), ['bots' => ['easy']]);
    $this->post(route('destination-goteborg.play.store'), ['bots' => ['easy']]);

    expect(Game::query()->pluck('seed')->unique())->toHaveCount(2);
});

it('sends the game, the map and the rules to the person who started it', function () {
    $game = $this->startGame('easy');

    $this->get(route('destination-goteborg.matches.show', $game))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('destination-goteborg/pages/games/show')
            ->where('game.id', $game->id)
            ->where('game.version', 1)
            ->where('game.status', 'playing')
            ->where('game.deadline', null)
            ->has('game.serverTime')
            ->where('game.view.phase', 'starting_trips')
            ->where('game.seats.0.botLevel', null)
            ->where('game.seats.1.botLevel', 'easy')
            ->has('game.legalActions', 4)
            ->where('game.legalActions.0.kind', 'keep_trips')
            ->where('game.events.0.type', 'game_started')
            ->where('game.results', null)
            ->has('map.stations.0.name')
            ->has('map.routes.0.length')
            ->has('map.trips.0.points')
            ->where('rules', [
                'routePoints' => Rules::ROUTE_POINTS,
                'closedParallelSeats' => Rules::CLOSED_PARALLEL_SEATS,
                'longestRouteBonus' => Rules::LONGEST_ROUTE_BONUS,
                'lastRoundCars' => Rules::LAST_ROUND_CARS,
            ]));
});

it('rejects an invalid choice of bots', function (array $input, string $field) {
    $this->post(route('destination-goteborg.play.store'), $input)->assertSessionHasErrors($field);

    $this->assertDatabaseEmpty('games');
})->with([
    'nothing' => [[], 'bots'],
    'no bots' => [['bots' => []], 'bots'],
    'five bots' => [['bots' => ['easy', 'easy', 'easy', 'easy', 'easy']], 'bots'],
    'named keys' => [['bots' => ['first' => 'easy']], 'bots'],
    'an unknown level' => [['bots' => ['easy', 'impossible']], 'bots.1'],
    'a level the game does not offer' => [['bots' => ['easy', 'hard']], 'bots.1'],
    'an empty level' => [['bots' => ['']], 'bots.0'],
]);

it('sends a person who leaves a game against bots to the page for new games', function () {
    $game = $this->startGame('easy');

    $this->delete(route('destination-goteborg.matches.seat.destroy', $game))->assertRedirectToRoute('destination-goteborg.play.create');
});

it('returns 404 to another guest', function () {
    $game = $this->startGame('easy');

    $this->actAsGuest('someone else');

    $this->get(route('destination-goteborg.matches.show', $game))->assertNotFound();
    $this->sendAction($game, 1, 0)->assertNotFound();
    $this->getJson(route('destination-goteborg.matches.state.show', $game))->assertNotFound();
    $this->delete(route('destination-goteborg.matches.seat.destroy', $game))->assertNotFound();
    $this->postJson(route('destination-goteborg.matches.actions.store', $game))->assertNotFound();

    expect($game->refresh()->version)->toBe(1);
});

it('answers the same for an unknown game as for the game of another person', function (string $method, string $route, array $headers) {
    config(['app.debug' => false]);
    $game = $this->startGame('easy');
    $this->actAsGuest('someone else');

    $answer = fn (string $id) => $this->call($method, route($route, $id), server: $this->transformHeadersToServerVars($headers))
        ->assertNotFound()
        ->getContent();

    expect($answer(Str::uuid7()->toString()))->toBe($answer($game->id))
        ->and($answer('not-an-id'))->toBe($answer($game->id));
})->with([
    'the page' => ['GET', 'destination-goteborg.matches.show'],
    'an action' => ['POST', 'destination-goteborg.matches.actions.store'],
    'the state' => ['GET', 'destination-goteborg.matches.state.show'],
    'leaving' => ['DELETE', 'destination-goteborg.matches.seat.destroy'],
])->with([
    'as HTML' => [[]],
    'as JSON' => [['Accept' => 'application/json']],
]);

it('returns 429 after 50 solo games in an hour from one network, not counting refused ones', function () {
    $this->freezeTime();

    $this->post(route('destination-goteborg.play.store'), ['bots' => []])->assertSessionHasErrors('bots');

    foreach (range(1, 50) as $number) {
        $this->actAsGuest("Guest {$number}")->post(route('destination-goteborg.play.store'), ['bots' => ['easy']])->assertRedirect();
    }

    $this->actAsGuest('Anna')->post(route('destination-goteborg.play.store'), ['bots' => ['easy']])->assertTooManyRequests();
    $this->assertDatabaseCount('games', 50);
    $this->travel(61)->minutes();
    $this->actAsGuest('Anna')->post(route('destination-goteborg.play.store'), ['bots' => ['easy']])->assertRedirect();
});
