<?php

namespace Tests\Feature\Games\FourFevers;

use App\Games\FourFevers\FourFevers;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Models\Game;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response;
use Tests\Fixtures\Games\FourFevers\PublicFourFevers;
use Tests\Unit\Games\FourFevers\MatchFixture;

/**
 * Four Fevers is beta, so a test that plays as a guest calls playAsGuest() first.
 */
trait PlaysMatches
{
    /**
     * Called by Laravel before each test. The tests read props, so the pages need not be built.
     */
    protected function setUpPlaysMatches(): void
    {
        $this->withoutVite();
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
    protected function startMatch(int $bots = 1, string $difficulty = 'introductory'): Game
    {
        $response = $this->post(route('four-fevers.play.store'), ['bots' => array_fill(0, $bots, 'easy'), 'difficulty' => $difficulty])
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
        $game->save();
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
}
