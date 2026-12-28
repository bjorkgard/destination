<?php

namespace App\Games\FourFevers\Simulation;

use App\Games\FourFevers\Loss;
use App\Games\FourFevers\Role;

/**
 * Measures of finished matches. Rates are percentages, and every measure is 0 when there is nothing to measure.
 */
final readonly class SimulationReport
{
    /**
     * @param  list<SimulatedMatch>  $matches  Finished matches.
     * @param  array<string, string>  $failures  Why a match failed, by its seed. It counts in no measure.
     */
    public function __construct(
        public array $matches,
        public array $failures = [],
    ) {}

    /**
     * Get the measures of the matches with so many seats only.
     */
    public function withSeats(int $seats): self
    {
        return new self(array_values(array_filter($this->matches, fn (SimulatedMatch $match) => count($match->roles) === $seats)));
    }

    /**
     * Get the measures of the matches where a seat had the role only.
     */
    public function withRole(Role $role): self
    {
        return new self(array_values(array_filter($this->matches, fn (SimulatedMatch $match) => in_array($role, $match->roles, true))));
    }

    public function winRate(): float
    {
        return $this->rateOf(null);
    }

    public function lossRate(Loss $loss): float
    {
        return $this->rateOf($loss);
    }

    public function turnsPerMatch(): float
    {
        return $this->average(array_column($this->matches, 'turns'));
    }

    public function curesPerMatch(): float
    {
        return $this->average(array_column($this->matches, 'cures'));
    }

    private function rateOf(?Loss $loss): float
    {
        return 100 * $this->average(array_map(fn (SimulatedMatch $match) => (int) ($match->loss === $loss), $this->matches));
    }

    /**
     * @param  list<int>  $values
     */
    private function average(array $values): float
    {
        return array_sum($values) / max(1, count($values));
    }
}
