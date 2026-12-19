<?php

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Bots\Bot;
use App\Games\DestinationGoteborg\Bots\NormalBot;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\SeatView;
use App\Models\Game;
use App\Models\GameEvent;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Random\Randomizer;

/**
 * @return array<string, mixed> Everything that is stored about a game.
 */
function storedGame(Game $game): array
{
    return [$game->fresh()->getAttributes(), $game->events()->orderBy('sequence')->get()->toArray()];
}

it('plays a legal action and the bots until the person acts again', function () {
    $game = $this->startGame('easy', 'normal');
    $eventsBefore = $game->events()->count();
    $keptTrips = MatchState::of($game)->seats[0]->offeredTrips;
    sort($keptTrips);
    $keepAll = array_find_key(
        $this->get(route('destination-goteborg.matches.show', $game))->inertiaProps('game.legalActions'),
        fn (array $action) => count($action['tripIds']) === 3,
    );

    $response = $this->sendAction($game, 1, $keepAll)
        ->assertOk()
        ->assertJsonPath('version', 2)
        ->assertJsonPath('view.phase', 'choose_action')
        ->assertJsonPath('view.activeSeat', 0)
        ->assertJsonPath('view.trips', $keptTrips)
        ->assertJsonPath('events.0', [
            'sequence' => $eventsBefore + 1,
            'type' => 'trips_kept',
            'data' => ['seat' => 0, 'count' => 3, 'tripIds' => $keptTrips],
        ]);

    $events = $game->events()->orderBy('sequence')->get();

    expect($game->refresh())
        ->version->toBe(2)
        ->and(MatchState::of($game)->seats[0]->trips)->toBe($keptTrips)
        ->and($events->pluck('sequence')->all())->toBe(range(1, $events->count()))
        ->and($events->where('version', 2)->pluck('sequence')->all())->toBe(array_column($response->json('events'), 'sequence'));
});

it('returns 409 with the current view for another version and changes nothing', function (int $version) {
    $game = $this->startGame('easy');
    $this->sendAction($game, 1, 0)->assertOk();
    $before = storedGame($game);

    $this->sendAction($game, $version, 0)
        ->assertConflict()
        ->assertJsonPath('version', 2)
        ->assertJsonPath('view.activeSeat', 0)
        ->assertJsonPath('legalActions.0.kind', 'draw_face_up');

    expect(storedGame($game))->toBe($before);
})->with(['outdated' => 1, 'not reached' => 3]);

it('returns 422 for an action outside the list and changes nothing', function (mixed $action) {
    $game = $this->startGame('easy');
    $before = storedGame($game);

    $this->postJson(route('destination-goteborg.matches.actions.store', $game), ['version' => 1, 'action' => $action])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('action');

    expect(storedGame($game))->toBe($before);
})->with(['the first number after the list' => 4, 'a negative number' => -1, 'text' => 'pass', 'nothing' => null]);

it('keeps the stored game when a bot fails', function () {
    Exceptions::fake();
    $this->app->bind(NormalBot::class, fn () => new class implements Bot
    {
        public function choose(SeatView $view, array $legalActions, Randomizer $random): Action
        {
            throw new RuntimeException('The bot failed.');
        }
    });

    // The bots have not chosen starting trips yet, so Easy plays first and then Normal fails.
    $game = Game::factory()->withBots(BotLevel::Easy, BotLevel::Normal)->create();
    $game->seats[0]->update(['guest_hash' => $this->guestHash('me')]);
    $before = storedGame($game);

    $this->sendAction($game, 1, 0)->assertInternalServerError();

    Exceptions::assertReported(fn (RuntimeException $exception) => $exception->getMessage() === 'The bot failed.');
    expect(storedGame($game))->toBe($before);
});

it('keeps the stored game when its events cannot be stored', function () {
    Exceptions::fake();
    $game = $this->startGame('easy');
    $before = storedGame($game);
    GameEvent::creating(fn () => throw new RuntimeException('The events could not be stored.'));

    $this->sendAction($game, 1, 0)->assertInternalServerError();

    Exceptions::assertReported(fn (RuntimeException $exception) => $exception->getMessage() === 'The events could not be stored.');
    expect(storedGame($game))->toBe($before);
});

it('lets no other connection write to SQLite from the start of a transaction', function () {
    $path = tempnam(sys_get_temp_dir(), 'game');
    config(['database.connections.locking' => ['url' => null, 'database' => $path] + config('database.connections.sqlite')]);
    $other = new PDO("sqlite:{$path}", options: [PDO::ATTR_TIMEOUT => 0]);

    try {
        DB::connection('locking')->beginTransaction();

        expect(fn () => $other->exec('BEGIN IMMEDIATE'))->toThrow(PDOException::class, 'database is locked');
    } finally {
        DB::purge('locking');
        unlink($path);
    }
});
