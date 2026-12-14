<?php

namespace Tests\Feature\Games;

use App\Models\Game;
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
     * Called by Laravel before each test. The tests read props, so the pages need not be built.
     */
    protected function setUpPlaysGames(): void
    {
        $this->withoutVite();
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
        $this->post(route('games.store'), ['bots' => $bots])->assertSessionHasNoErrors();

        return Game::query()->sole();
    }

    /**
     * @return TestResponse<Response>
     */
    protected function sendAction(Game $game, int $version, int $action): TestResponse
    {
        return $this->postJson(route('games.actions.store', $game), ['version' => $version, 'action' => $action]);
    }

    /**
     * Send random legal actions until the game is finished. MOVES_SEED in the environment sets the seed for the choices.
     *
     * @param  callable(TestResponse<Response>): void|null  $afterEach
     * @return TestResponse<Response> The last response.
     */
    protected function playToTheEnd(Game $game, ?callable $afterEach = null): TestResponse
    {
        $actionCount = count($this->get(route('games.show', $game))->inertiaProps('game.legalActions'));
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
