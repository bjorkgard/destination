<?php

namespace Tests\Unit\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\State\SeatState;
use App\Games\DestinationGoteborg\Transition;
use App\Games\DestinationGoteborg\VehicleType;
use Generator;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;
use RuntimeException;

final class GameFixture
{
    public const string MINI_MAP = __DIR__.'/../../../Fixtures/maps/mini.json';

    /**
     * @return array<string, mixed>
     */
    public static function miniMapData(): array
    {
        return json_decode((string) file_get_contents(self::MINI_MAP), true, flags: JSON_THROW_ON_ERROR);
    }

    public static function miniMap(): GameMap
    {
        return GameMap::fromFile(self::MINI_MAP);
    }

    public static function engine(): Engine
    {
        return new Engine(self::miniMap());
    }

    /**
     * @return list<VehicleType>
     */
    public static function cards(string ...$values): array
    {
        return array_map(VehicleType::from(...), array_values($values));
    }

    public static function seat(mixed ...$overrides): SeatState
    {
        return new SeatState(...['cards' => [], 'offeredTrips' => [], ...$overrides]);
    }

    /**
     * Build a state where seat 0 is about to choose an action, followed by the other seats in order.
     *
     * @param  list<SeatState>  $seats
     */
    public static function state(array $seats, mixed ...$overrides): GameState
    {
        return new GameState(...[
            'seed' => 'fixture',
            'shuffleCount' => 3,
            'phase' => Phase::ChooseAction,
            'activeSeat' => 0,
            'turnOrder' => array_keys($seats),
            'seats' => $seats,
            'deck' => self::cards('bike', 'bike', 'bike', 'bike'),
            'discard' => [],
            'faceUp' => self::cards('1', '2', '3', '4', '5'),
            'tripDeck' => [],
            'consecutivePasses' => 0,
            'turnsLeft' => null,
            ...$overrides,
        ]);
    }

    /**
     * Get the legal payments for one route.
     *
     * @return list<ClaimRoute>
     */
    public static function claims(GameState $state, int $seat, string $routeId): array
    {
        return array_values(array_filter(
            self::engine()->legalActions($state, $seat),
            fn (Action $action) => $action instanceof ClaimRoute && $action->routeId === $routeId,
        ));
    }

    /**
     * Play one game on the mini map with random legal actions, yielding every transition.
     *
     * @return Generator<int, Transition>
     */
    public static function randomGame(int $seats, string $seed): Generator
    {
        $engine = self::engine();
        $random = new Randomizer(new Xoshiro256StarStar(hash('sha256', $seed, true)));

        yield $transition = $engine->start($seats, $seed);

        while ($transition->state->phase !== Phase::Finished) {
            $choices = [];

            foreach (array_keys($transition->state->seats) as $seat) {
                foreach ($engine->legalActions($transition->state, $seat) as $action) {
                    $choices[] = [$seat, $action];
                }
            }

            if ($choices === []) {
                throw new RuntimeException("Game {$seed} is stuck.");
            }

            [$seat, $action] = $choices[$random->getInt(0, count($choices) - 1)];

            yield $transition = $engine->apply($transition->state, $seat, $action);
        }
    }
}
