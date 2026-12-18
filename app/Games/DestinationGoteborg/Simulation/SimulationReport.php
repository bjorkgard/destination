<?php

namespace App\Games\DestinationGoteborg\Simulation;

use App\Games\DestinationGoteborg\Bots\Bot;

/**
 * Measures of finished games. Rates are percentages, and 0 when there is nothing to measure.
 */
final readonly class SimulationReport
{
    /**
     * @param  list<SimulatedGame>  $games  Finished games.
     * @param  array<string, string>  $failures  Why a game did not finish, by its seed.
     */
    public function __construct(
        public array $games,
        public array $failures = [],
    ) {}

    /**
     * @param  int  $position  Place in the turn order, from 0.
     */
    public function winRateAtPosition(int $position): float
    {
        return 100 * $this->average(array_map(
            fn (SimulatedGame $game) => $game->winShare($game->turnOrder[$position]),
            $this->games,
        ));
    }

    /**
     * @param  class-string<Bot>  $bot  A bot that plays one seat in each game.
     */
    public function winRateOf(string $bot): float
    {
        return 100 * $this->average(array_map(
            fn (SimulatedGame $game) => $game->winShare((int) array_search($bot, $game->bots, true)),
            $this->games,
        ));
    }

    /**
     * @param  list<string>  $tripIds
     */
    public function tripCompletionRate(array $tripIds): float
    {
        $outcomes = [];

        foreach ($this->games as $game) {
            foreach ($game->results as $result) {
                $completed = count(array_intersect($result->completedTripIds, $tripIds));
                $missed = count(array_intersect($result->missedTripIds, $tripIds));

                array_push($outcomes, ...array_fill(0, $completed, 1), ...array_fill(0, $missed, 0));
            }
        }

        return 100 * $this->average($outcomes);
    }

    public function turnsPerSeat(): float
    {
        return $this->average(array_merge(...array_column($this->games, 'turns')));
    }

    public function averageScore(): float
    {
        return $this->average(array_column(array_merge(...array_column($this->games, 'results')), 'score'));
    }

    public function passedRate(): float
    {
        return 100 * $this->average(array_map(fn (SimulatedGame $game) => (int) $game->endedByPassing, $this->games));
    }

    /**
     * @param  list<int|float>  $values
     */
    private function average(array $values): float
    {
        return array_sum($values) / max(1, count($values));
    }
}
