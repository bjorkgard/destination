<?php

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Scoring\FinalScore;
use App\Games\DestinationGoteborg\Scoring\SeatResult;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;

/**
 * @return list<array<string, mixed>> The results stored for each seat, in seat order.
 */
function storedResults(Game $game): array
{
    return $game->seats()->get()->map(fn (GameSeat $seat) => $seat->only([
        'score', 'placement', 'trips_completed', 'trips_missed', 'longest_route', 'cars_by_type', 'claimed_routes', 'left_early',
    ]))->all();
}

/**
 * @param  list<bool>  $leftEarly  By seat.
 * @return list<array<string, mixed>> The results that the engine gives for the finished state, in seat order.
 */
function engineResults(Game $game, array $leftEarly): array
{
    return array_map(fn (SeatResult $result) => [
        'score' => $result->score,
        'placement' => $result->placement,
        'trips_completed' => count($result->completedTripIds),
        'trips_missed' => count($result->missedTripIds),
        'longest_route' => $result->longestRoute->length,
        'cars_by_type' => $result->carsByType,
        'claimed_routes' => $result->routeIds,
        'left_early' => $leftEarly[$result->seat],
    ], FinalScore::for(app(GameMap::class), MatchState::of($game->refresh())));
}

it('stores the results of people and bots in the request that finishes the game, and none before', function () {
    $game = $this->startGame('normal', 'easy');

    $this->playToTheEnd($game, function ($response) use ($game) {
        if ($response->json('results') === null) {
            expect($game->seats()->whereNotNull('finished_at')->exists())->toBeFalse();
        }
    });

    expect(storedResults($game))->toEqual(engineResults($game, [false, false, false]))
        ->and($game->seats()->pluck('finished_at')->map->toIso8601String()->unique()->all())->toBe([$game->updated_at->toIso8601String()]);
});

it('stores the result of a person who left as left early, with score and placement', function () {
    $game = $this->startRoom(['Anna', 'Bo'], ['easy']);
    $this->actAsGuest('Anna')->delete(route('destination-goteborg.matches.seat.destroy', $game));
    $this->actAsGuest('Bo')->delete(route('destination-goteborg.matches.seat.destroy', $game));

    $this->letBotsPlay($game);

    expect(storedResults($game))->toEqual(engineResults($game, [true, false, true]))
        ->and($game->seats()->whereNull('finished_at')->exists())->toBeFalse();
});

it('fills in the results of games that finished before results were stored', function () {
    $game = $this->startGame('normal');
    $this->playToTheEnd($game);
    $playing = Game::factory()->withBots(BotLevel::Easy)->create();
    GameSeat::query()->update([
        'score' => null, 'placement' => null, 'trips_completed' => null, 'trips_missed' => null, 'longest_route' => null,
        'cars_by_type' => null, 'claimed_routes' => null, 'finished_at' => null,
    ]);

    (require database_path('migrations/2026_12_15_141003_fill_in_game_seat_results.php'))->up();

    expect(storedResults($game))->toEqual(engineResults($game, [false, false]))
        ->and($game->seats()->whereNull('finished_at')->exists())->toBeFalse()
        ->and($playing->seats()->whereNotNull('finished_at')->exists())->toBeFalse();
});

it('keeps the results and unlinks the seat when the user is deleted', function () {
    $game = $this->startGame('normal');
    $this->playToTheEnd($game);
    $user = User::factory()->create();
    $seat = $game->seats[0];
    $seat->update(['user_id' => $user->id]);
    $before = $seat->fresh()->only(['score', 'placement', 'claimed_routes', 'finished_at']);

    $user->delete();

    expect($seat->fresh())
        ->user_id->toBeNull()
        ->only(['score', 'placement', 'claimed_routes', 'finished_at'])->toEqual($before);
});
