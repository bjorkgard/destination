<?php

namespace Tests\Feature\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\MatchState;
use App\Models\Game;
use ArrayObject;
use Illuminate\Broadcasting\Broadcasters\NullBroadcaster;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Queue;
use Illuminate\Testing\TestResponse;
use Random\Engine\Mt19937;
use Random\Randomizer;
use ReflectionProperty;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

trait PlaysGames
{
    private ?int $movesSeed = null;

    /**
     * Called by Laravel before each test. The tests read props, so the pages need not be built. Jobs wait in the database
     * until runDueJobs, because the sync queue would run them without their delay.
     */
    protected function setUpPlaysGames(): void
    {
        $this->withoutVite();
        config(['queue.default' => 'database']);
        $this->actAsGuest('me');
    }

    /**
     * Send the next requests from the browser of this guest.
     */
    protected function actAsGuest(string $guest): static
    {
        return $this->withCookie('guest', $this->guestToken($guest))->withCredentials();
    }

    protected function guestToken(string $guest): string
    {
        return hash('sha256', $guest);
    }

    protected function guestHash(string $guest): string
    {
        return hash('sha256', $this->guestToken($guest));
    }

    /**
     * Create a room through the form. Each person is a guest with that name, and the first is the host.
     *
     * @param  list<string>  $people
     * @param  list<string>  $bots
     */
    protected function createRoom(array $people = ['Anna'], array $bots = []): Game
    {
        $response = $this->actAsGuest($people[0])->post(route('destination-goteborg.rooms.store'), ['name' => $people[0]])->assertSessionHasNoErrors();
        $room = Game::query()->where('code', basename($response->headers->get('Location')))->sole();

        foreach ($bots as $bot) {
            $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => $bot])->assertSessionHasNoErrors();
        }

        foreach (array_slice($people, 1) as $person) {
            $this->joinRoom($room, $person)->assertSessionHasNoErrors();
        }

        return $room->refresh();
    }

    /**
     * @return TestResponse<Response>
     */
    protected function joinRoom(Game $room, string $person): TestResponse
    {
        return $this->actAsGuest($person)->post(route('destination-goteborg.rooms.seats.store', $room), ['name' => $person]);
    }

    /**
     * @param  list<string>  $people
     * @param  list<string>  $bots
     */
    protected function startRoom(array $people, array $bots = []): Game
    {
        $room = $this->createRoom($people, $bots);
        $this->actAsGuest($people[0])->post(route('destination-goteborg.rooms.start', $room))->assertSessionHasNoErrors();

        return $room->refresh();
    }

    /**
     * Let everyone keep their first two trips, so that the first turn begins.
     *
     * @param  list<string>  $people
     */
    protected function keepStartingTrips(Game $game, array $people): void
    {
        foreach ($people as $person) {
            $this->actAsGuest($person)->sendAction($game, $game->version, 0)->assertOk();
        }

        $game->refresh();
    }

    /**
     * Do what the queue worker does: run every job whose time has come, also those that they queue.
     *
     * @return int How many jobs ran.
     */
    protected function runDueJobs(): int
    {
        for ($count = 0; $job = Queue::pop(); $count++) {
            $job->fire();
        }

        return $count;
    }

    /**
     * Let the jobs of a room play until a person is to act or the game is finished.
     */
    protected function letBotsPlay(Game $game): void
    {
        while (MatchState::isBotsTurn($game->refresh())) {
            $this->travel(2)->seconds();
            expect($this->runDueJobs())->toBeGreaterThan(0);
        }
    }

    /**
     * Let the time of the person who is to act run out.
     */
    protected function letTimeRunOut(Game $game): void
    {
        $this->travelTo($game->refresh()->deadline_at->addSecond());
        $this->runDueJobs();
        $game->refresh();
    }

    /**
     * Record what is broadcast from now on, as it would be sent to Reverb.
     *
     * @return ArrayObject<int, array{channels: list<string>, event: string, payload: array<string, mixed>}>
     */
    protected function recordBroadcasts(): ArrayObject
    {
        $sent = new ArrayObject;

        Broadcast::extend('recording', fn () => new class($sent) extends NullBroadcaster
        {
            public function __construct(private ArrayObject $sent) {}

            public function broadcast(array $channels, $event, array $payload = []): void
            {
                // The broadcaster for Reverb takes the socket out of the payload too.
                $this->sent[] = [
                    'channels' => array_map(strval(...), $channels),
                    'event' => $event,
                    'payload' => Arr::except($payload, 'socket'),
                ];
            }
        });
        config(['broadcasting.default' => 'recording', 'broadcasting.connections.recording' => ['driver' => 'recording']]);

        return $sent;
    }

    /**
     * Get the person who acts next. Let the bots play first, or it may be one of them.
     */
    protected function personToAct(Game $game): string
    {
        return $game->seats[MatchState::of($game)->seatToAct()]->name;
    }

    /**
     * Add the seed of the random moves to a failure, in place so that it keeps its line and its diff. The decks and the
     * bots have random numbers of their own, so the seed repeats the choices of the person and not the whole game.
     *
     * @param  array<mixed>  $testArguments
     */
    protected function invokeTestMethod(string $methodName, array $testArguments): mixed
    {
        try {
            return parent::invokeTestMethod($methodName, $testArguments);
        } catch (Throwable $failure) {
            if ($this->movesSeed !== null) {
                (new ReflectionProperty($failure, 'message'))
                    ->setValue($failure, "{$failure->getMessage()}\nThe random moves used MOVES_SEED={$this->movesSeed}.");
            }

            throw $failure;
        }
    }

    /**
     * Start a game through the form, as the person who owns it.
     */
    protected function startGame(string ...$bots): Game
    {
        $this->post(route('destination-goteborg.play.store'), ['bots' => $bots])->assertSessionHasNoErrors();

        return Game::query()->sole();
    }

    /**
     * @return TestResponse<Response>
     */
    protected function sendAction(Game $game, int $version, int $action): TestResponse
    {
        return $this->postJson(route('destination-goteborg.matches.actions.store', $game), ['version' => $version, 'action' => $action]);
    }

    /**
     * Send random legal actions until the game is finished. MOVES_SEED in the environment sets the seed for the choices.
     *
     * @param  callable(TestResponse<Response>): void|null  $afterEach
     * @return TestResponse<Response> The last response.
     */
    protected function playToTheEnd(Game $game, ?callable $afterEach = null): TestResponse
    {
        $actionCount = count($this->get(route('destination-goteborg.matches.show', $game))->inertiaProps('game.legalActions'));
        $version = $game->version;
        $this->movesSeed = (int) (getenv('MOVES_SEED') ?: random_int(0, 2 ** 31));
        $random = new Randomizer(new Mt19937($this->movesSeed));

        for ($step = 0; $step < 1000; $step++) {
            $response = $this->sendAction($game, $version, $random->getInt(0, $actionCount - 1))->assertOk();

            if ($afterEach !== null) {
                $afterEach($response);
            }

            if ($response->json('results') !== null) {
                return $response;
            }

            $response->assertJsonPath('version', $version + 1);
            $actionCount = count($response->json('legalActions'));
            $version++;
        }

        $this->fail('The game did not finish within 1,000 actions.');
    }
}
