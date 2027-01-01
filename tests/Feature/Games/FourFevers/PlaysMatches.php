<?php

namespace Tests\Feature\Games\FourFevers;

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\AddBot;
use App\Games\FourFevers\Actions\CreateRoom;
use App\Games\FourFevers\Actions\JoinRoom;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\SaveMatch;
use App\Games\FourFevers\Actions\StartRoom;
use App\Games\FourFevers\Bots\Bot;
use App\Games\FourFevers\Bots\EasyBot;
use App\Games\FourFevers\Bots\NormalBot;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\FourFevers;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Testing\TestResponse;
use Random\Randomizer;
use Symfony\Component\HttpFoundation\Response;
use Tests\Fixtures\Games\FourFevers\PublicFourFevers;
use Tests\Unit\Games\FourFevers\MatchFixture;

/**
 * Four Fevers is beta, so a test that plays as a guest calls playAsGuest() first.
 */
trait PlaysMatches
{
    /**
     * Called by Laravel before each test. The tests read props, so the pages need not be built. Jobs wait in the database
     * until runDueJobs, because the sync queue would run them without their delay.
     */
    protected function setUpPlaysMatches(): void
    {
        $this->withoutVite();
        config(['queue.default' => 'database']);
    }

    /**
     * Release the game, and send the next requests from the browser of this guest.
     */
    protected function playAsGuest(string $guest = 'me'): static
    {
        $this->app->bind(FourFevers::class, PublicFourFevers::class);

        return $this->withCookie('guest', hash('sha256', $guest))->withCredentials();
    }

    protected function guestHash(string $guest): string
    {
        return hash('sha256', hash('sha256', $guest));
    }

    /**
     * Start a match through the form, as the person who then sits in seat 0.
     */
    protected function startMatch(int $bots = 1, string $difficulty = 'introductory', BotLevel $level = BotLevel::Easy): Game
    {
        $response = $this->post(route('four-fevers.play.store'), ['bots' => array_fill(0, $bots, $level->value), 'difficulty' => $difficulty])
            ->assertSessionHasNoErrors();

        return Game::query()->findOrFail(basename($response->headers->get('Location')));
    }

    /**
     * Start a match and put it in a position that was set up by hand. The bots play when the person has moved.
     *
     * @param  list<array{Role, string, list<string>}>  $seats  The role, the city and the cards of each. The person has the first.
     */
    protected function matchAt(array $seats, mixed ...$changes): Game
    {
        $game = $this->startMatch(count($seats) - 1);
        $game->events()->delete(); // They are of the match that chance dealt, where a bot may have begun.
        $this->putPosition($game, MatchFixture::position($seats, ...$changes));

        return $game;
    }

    protected function putPosition(Game $game, GameState $position): void
    {
        new MatchState($position)->put($game);
        // The bots may have lost the match that chance dealt before the person could move.
        $game->status = GameStatus::Playing;
        $game->save();
        $game->seats()->update(['placement' => null, 'left_early' => false, 'finished_at' => null]);
    }

    /**
     * Send the place of an action in the list.
     *
     * @param  array<string, mixed>  $extra
     * @return TestResponse<Response>
     */
    protected function sendAction(Game $game, int $version, mixed $action, array $extra = []): TestResponse
    {
        return $this->postJson(route('four-fevers.matches.actions.store', $game), ['version' => $version, 'action' => $action, ...$extra]);
    }

    /**
     * Press "Wait" or "Do not play".
     *
     * @return TestResponse<Response>
     */
    protected function sendPause(Game $game, int $version, mixed $wait): TestResponse
    {
        return $this->postJson(route('four-fevers.matches.pause.store', $game), ['version' => $version, 'wait' => $wait]);
    }

    /**
     * Send the order that a Forecast has while it is being laid.
     *
     * @return TestResponse<Response>
     */
    protected function sendForecast(Game $game, int $version, mixed $cards): TestResponse
    {
        return $this->putJson(route('four-fevers.matches.forecast.update', $game), ['version' => $version, 'cards' => $cards]);
    }

    /**
     * Choose the first action with these values, from the list that the page gets now.
     *
     * @param  array<string, mixed>  $values
     * @param  array<string, mixed>  $extra
     * @return TestResponse<Response>
     */
    protected function choose(Game $game, array $values, array $extra = []): TestResponse
    {
        $now = $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk();
        $place = array_find_key($now->json('legalActions'), fn (array $action) => array_intersect_key($action, $values) === $values);
        expect($place)->not->toBeNull('The page has no action with '.json_encode($values).'.');

        return $this->sendAction($game, $now->json('version'), $place, $extra);
    }

    /**
     * Ask for the page and the position of a match, and send a move to it. For the visitor there is none.
     */
    protected function assertHasNoMatch(Game $game): void
    {
        $this->get(route('four-fevers.matches.show', $game))->assertNotFound();
        $this->getJson(route('four-fevers.matches.state.show', $game))->assertNotFound();
        $this->sendAction($game, 1, 0)->assertNotFound();
        $this->sendPause($game, 1, true)->assertNotFound();
        $this->sendForecast($game, 1, [])->assertNotFound();
        $this->postJson(route('four-fevers.matches.seat.store', $game))->assertNotFound();
        $this->delete(route('four-fevers.matches.seat.destroy', $game))->assertNotFound();
    }

    /**
     * Send legal actions until the match is over: a random kind each time, and then one of that kind. One of all actions
     * would nearly always be a flight.
     *
     * @param  callable(TestResponse<Response>): void  $afterEach
     */
    protected function playToTheEnd(Game $game, callable $afterEach): void
    {
        $match = $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk()->json();

        for ($step = 0; $step < 1000 && $match['status'] === 'playing'; $step++) {
            $kinds = array_unique(array_column($match['legalActions'], 'kind'));
            $kind = $kinds[array_rand($kinds)];
            $places = array_keys(array_column($match['legalActions'], 'kind'), $kind, true);
            $cards = $match['forecast'] ?? [];
            shuffle($cards);

            $response = $this->sendAction($game, $match['version'], $places[array_rand($places)], $kind === 'order_forecast' ? ['cards' => $cards] : [])->assertOk();
            $afterEach($response);
            $match = $response->json();
        }

        expect($match['status'])->toBe('finished');
    }

    /**
     * Create a room. Each person is a guest with that name, and the first is the host. The easy bots sit after them.
     *
     * @param  list<string>  $people
     */
    protected function createRoom(array $people = ['Anna'], int $bots = 0): Game
    {
        $room = app(CreateRoom::class)->handle($people[0], $this->guestHash($people[0]), null);

        foreach (array_slice($people, 1) as $person) {
            app(JoinRoom::class)->handle($room, $person, $this->guestHash($person), null);
        }

        for ($bot = 0; $bot < $bots; $bot++) {
            app(AddBot::class)->handle($room, BotLevel::Easy);
        }

        return $room->refresh();
    }

    /**
     * @param  list<string>  $people
     */
    protected function startRoom(array $people, int $bots = 0): Game
    {
        $room = $this->createRoom($people, $bots);
        app(StartRoom::class)->handle($room);

        return $room->refresh();
    }

    /**
     * Start a room and save it in a position that was set up by hand, as the next version with its clock and its job.
     *
     * @param  list<string>  $people
     * @param  list<array{Role, string, list<string>}>  $seats  The role, the city and the cards of each. Bots have those after the people.
     */
    protected function roomAt(array $people, array $seats, mixed ...$changes): Game
    {
        $room = $this->startRoom($people, count($seats) - count($people));
        $room->events()->delete();
        DB::table('jobs')->delete();
        // Without it the same clock would go on, whose job is gone.
        $room->forceFill(['deadline_at' => null])->save();
        DB::transaction(fn () => app(SaveMatch::class)->handle($room, new MatchState(MatchFixture::position($seats, ...$changes))));

        return $room->refresh();
    }

    /**
     * Send the next requests from the browser of the person who has the seat in a room.
     */
    protected function playAs(Game $game, int $seat): static
    {
        return $this->playAsGuest($game->seats[$seat]->name);
    }

    /**
     * Get the match as the person in the seat gets it now.
     *
     * @param  array<string, int>  $query
     * @return array<string, mixed>
     */
    protected function seenBy(Game $game, int $seat, array $query = []): array
    {
        return $this->playAs($game, $seat)->getJson(route('four-fevers.matches.state.show', [$game, ...$query]))->assertOk()->json();
    }

    /**
     * Let a person send an action that is in their list now, from their own browser.
     *
     * @param  list<string>|null  $cards
     * @param  int|null  $version  The version that they saw. Null is the current one.
     * @return Game|null Null when the answer is that the position is outdated.
     */
    protected function act(Game $game, int $seat, Action $action, ?array $cards = null, ?int $version = null): ?Game
    {
        $place = array_find_key($this->choicesOf($game, $seat), fn (Action $choice) => $choice instanceof OrderForecast
            ? $action instanceof OrderForecast
            : Engine::isSame($choice, $action));
        expect($place)->not->toBeNull('The person cannot choose '.$action::class.'.');

        $response = $this->playAs($game, $seat)->sendAction($game, $version ?? $game->version, $place, $cards === null ? [] : ['cards' => $cards]);
        $isOutdated = $response->status() === Response::HTTP_CONFLICT;

        if (! $isOutdated) {
            $response->assertOk();
        }

        $response->assertJsonPath('version', $game->refresh()->version);

        return $isOutdated ? null : $game;
    }

    /**
     * Get what a person in a room can choose now.
     *
     * @return list<Action>
     */
    protected function choicesOf(Game $game, int $seat): array
    {
        $match = MatchState::of($game->refresh());

        return $match->personActions(MatchFixture::engine(), $seat, $match->botLevels($game));
    }

    /**
     * Get whom a room waits for, and in how many seconds the time is up.
     *
     * @return array{WaitingKind, int|null, int|null}
     */
    protected function waitingOf(Game $game): array
    {
        $clock = MatchState::of($game->refresh())->clock;

        return [$clock->waiting->kind, $clock->waiting->seat, $clock->endsAt === null ? null : (int) now()->diffInSeconds($clock->endsAt)];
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
     * Let the jobs of a room play until the match waits for a person or is over.
     */
    protected function letBotsPlay(Game $game): void
    {
        while ($this->waitingOf($game)[0] === WaitingKind::Bot) {
            // The longest pause of a bot: after a long chain of outbreaks.
            $this->travel(6)->seconds();
            expect($this->runDueJobs())->toBeGreaterThan(0);
        }
    }

    /**
     * Let the time of whoever the room waits for run out.
     */
    protected function letTimeRunOut(Game $game): void
    {
        $this->travelTo($game->refresh()->deadline_at->addSecond());
        $this->runDueJobs();
        $game->refresh();
    }

    /**
     * Have the bots only discard, stop and go on, so that chance does not decide what they do. A normal bot takes over a seat.
     */
    protected function useCautiousBots(): void
    {
        $bot = new class implements Bot
        {
            public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
            {
                return array_last($legalActions);
            }
        };
        $this->app->bind(EasyBot::class, fn () => $bot);
        $this->app->bind(NormalBot::class, fn () => $bot);
    }
}
