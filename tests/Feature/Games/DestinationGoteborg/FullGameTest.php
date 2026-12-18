<?php

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\State\SeatState;
use App\Models\GameEvent;

it('reaches a result with every number of bots', function (string ...$bots) {
    $game = $this->startGame(...$bots);

    $response = $this->playToTheEnd($game);

    $response
        ->assertJsonCount(count($bots) + 1, 'results')
        ->assertJsonPath('view.phase', 'finished')
        ->assertJsonPath('legalActions', []);
    expect(MatchState::of($game->refresh())->phase)->toBe(Phase::Finished)
        ->and(array_column($response->json('results'), 'placement'))->toContain(1);
})->with([
    '1 bot' => ['normal'],
    '2 bots' => ['easy', 'normal'],
    '3 bots' => ['normal', 'easy', 'normal'],
    '4 bots' => ['normal', 'normal', 'normal', 'normal'],
]);

it('returns 422 for every action after the end', function () {
    $game = $this->startGame('normal');
    $version = $this->playToTheEnd($game)->json('version');

    $this->sendAction($game, $version, 0)->assertUnprocessable();
});

it('stores events that hold every claimed route in order', function () {
    $game = $this->startGame('normal', 'easy');
    $this->playToTheEnd($game);

    $events = $game->events()->orderBy('sequence')->get();
    $replayed = [[], [], []];

    foreach ($events->where('type', 'route_claimed') as $event) {
        ['seat' => $seat, 'routeId' => $routeId, 'type' => $type, 'taxis' => $taxis] = $event->public;
        $replayed[$seat][] = [$routeId, $type, $taxis];
    }

    $claimed = array_map(fn (SeatState $seat) => array_map(
        fn (ClaimRoute $claim) => [$claim->routeId, $claim->type?->value, $claim->taxis],
        $seat->claims,
    ), MatchState::of($game->refresh())->seats);

    expect($replayed)->toBe($claimed)
        ->and(array_merge(...$claimed))->not->toBeEmpty()
        ->and($events->pluck('sequence')->all())->toBe(range(1, $events->count()))
        ->and($events->first()->type)->toBe('game_started')
        ->and($events->last()->type)->toBe('game_finished')
        ->and($events->map(fn (GameEvent $event) => $event->version)->unique()->values()->all())->toBe(range(1, $game->version));
});
