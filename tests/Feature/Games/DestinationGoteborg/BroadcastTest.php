<?php

use App\Enums\GameStage;
use App\Events\GameChanged;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\DestinationGoteborg\Http\Resources\GameResource;
use App\Games\DestinationGoteborg\Http\Resources\RoomResource;
use App\Games\DestinationGoteborg\Jobs\EndTurnAtDeadline;
use App\Games\DestinationGoteborg\Jobs\LetBotAct;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\GameEvent;
use Illuminate\Broadcasting\BroadcastException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Queue;
use Tests\Fixtures\Games\ConfigurableGame;

/**
 * @param  iterable<array{payload: array<string, mixed>}>  $broadcasts
 * @return list<int>
 */
function broadcastVersions(iterable $broadcasts): array
{
    return array_column(array_column([...$broadcasts], 'payload'), 'version');
}

it('broadcasts only the new version when a lobby changes', function () {
    $room = $this->createRoom(['Anna']);
    $broadcasts = $this->recordBroadcasts();

    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'easy']);
    $this->joinRoom($room, 'Bo');
    $this->actAsGuest('Anna')->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats()->firstWhere('name', 'Bo')->id]));
    $this->post(route('destination-goteborg.rooms.start', $room));

    expect($broadcasts->getArrayCopy())->toBe(array_map(fn (int $version) => [
        'channels' => ["games.{$room->id}"],
        'event' => GameChanged::class,
        'payload' => ['version' => $version],
    ], [2, 3, 4, 5]));
});

it('broadcasts on the channel that the page data names', function (Closure $changeManifest, string $prefix) {
    $game = $this->startRoom(['Anna', 'Bo']);
    $changeManifest();
    $broadcasts = $this->recordBroadcasts();
    request()->attributes->set(IdentifyGuest::class, $this->guestHash('Anna'));

    $game->update(['version' => $game->version + 1]);

    $channel = "{$prefix}games.{$game->id}";
    expect(array_column([...$broadcasts], 'channels'))->toBe([[$channel]])
        ->and(GameResource::make($game)->resolve(request())['channel'])->toBe($channel)
        ->and(RoomResource::make($game)->resolve(request())['channel'])->toBe($channel);
})->with([
    'a public game' => [fn () => null, ''],
    'a beta game' => [fn () => app()->instance(DestinationGoteborg::class, new ConfigurableGame(key: 'destination-goteborg', stage: GameStage::Beta)), 'private-'],
    'a game whose manifest cannot be read' => [fn () => config(['games.manifests' => ['Tests\Fixtures\Games\MissingGame']]), 'private-'],
]);

it('broadcasts every change of a running game', function () {
    $people = ['Anna', 'Bo'];
    $game = $this->startRoom($people);
    $broadcasts = $this->recordBroadcasts();
    $started = $game->version;

    $this->keepStartingTrips($game, $people);
    $this->letTimeRunOut($game);
    $this->actAsGuest('Anna')->delete(route('destination-goteborg.matches.seat.destroy', $game));

    expect(broadcastVersions($broadcasts))->toBe(range($started + 1, $game->refresh()->version));
});

it('broadcasts nothing about a rejected move or a game against bots only', function () {
    $game = $this->startRoom(['Anna', 'Bo']);
    Event::fake([GameChanged::class]);

    $this->actAsGuest('Anna')->sendAction($game, $game->version, 99)->assertUnprocessable();
    $this->post(route('destination-goteborg.play.store'), ['bots' => ['easy']]);
    $solo = Game::query()->whereNull('code')->sole();
    $this->sendAction($solo, $solo->version, 0)->assertOk();

    Event::assertNotDispatched(GameChanged::class);
});

it('broadcasts nothing and queues nothing when the move is not stored', function () {
    Exceptions::fake();
    $game = $this->startRoom(['Anna', 'Bo']);
    $this->actAsGuest('Anna')->sendAction($game, $game->version, 0)->assertOk();
    $broadcasts = $this->recordBroadcasts();
    $jobCount = DB::table('jobs')->count();
    GameEvent::creating(fn () => throw new RuntimeException('The events could not be stored.'));

    $this->actAsGuest('Bo')->sendAction($game, $game->version, 0)->assertInternalServerError();

    expect($broadcasts)->toHaveCount(0);
    $this->assertDatabaseCount('jobs', $jobCount);
});

it('queues jobs only after the change is stored, whatever the queue', function () {
    Queue::fake();
    $game = $this->startRoom(['Anna'], ['easy']);
    $this->keepStartingTrips($game, ['Anna']);
    $this->delete(route('destination-goteborg.matches.seat.destroy', $game));

    Queue::assertPushed(EndTurnAtDeadline::class, fn (EndTurnAtDeadline $job) => $job->afterCommit === true);
    Queue::assertPushed(LetBotAct::class, fn (LetBotAct $job) => $job->afterCommit === true);
});

it('accepts a move within 3 seconds when Reverb does not answer', function (bool $isListening) {
    Exceptions::fake();
    $game = $this->startRoom(['Anna', 'Bo']);
    $server = stream_socket_server('tcp://127.0.0.1:0');
    [$host, $port] = explode(':', stream_socket_get_name($server, false));

    if (! $isListening) {
        fclose($server);
    }

    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'key',
        'broadcasting.connections.reverb.secret' => 'secret',
        'broadcasting.connections.reverb.app_id' => 'app',
        'broadcasting.connections.reverb.options.host' => $host,
        'broadcasting.connections.reverb.options.port' => $port,
        'broadcasting.connections.reverb.options.scheme' => 'http',
        'broadcasting.connections.reverb.options.useTLS' => false,
    ]);
    $start = hrtime(true);

    $this->actAsGuest('Anna')->sendAction($game, $game->version, 0)->assertOk()->assertJsonPath('version', $game->version + 1);

    expect((hrtime(true) - $start) / 1e9)->toBeLessThan(3);
    Exceptions::assertReported(BroadcastException::class);
})->with(['down' => false, 'hanging' => true]);

it('has Reverb accept no events from clients', function () {
    expect(config('reverb.apps.apps.0.accept_client_events_from'))->toBe('none');
});
