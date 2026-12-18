<?php

namespace App\Games\DestinationGoteborg\Simulation;

use App\Games\DestinationGoteborg\Bots\Bot;
use App\Games\DestinationGoteborg\Scoring\SeatResult;

final readonly class SimulatedGame
{
    /**
     * @param  list<class-string<Bot>>  $bots  By seat.
     * @param  list<int>  $turnOrder
     * @param  list<int>  $turns  Number of turns by seat.
     * @param  list<SeatResult>  $results  By seat.
     */
    public function __construct(
        public string $seed,
        public array $bots,
        public array $turnOrder,
        public array $turns,
        public array $results,
        public bool $endedByPassing,
    ) {}

    /**
     * Get the seat's share of the win. Seats that tie for first place share it equally.
     */
    public function winShare(int $seat): float
    {
        $winners = array_keys(array_column($this->results, 'placement'), 1, true);

        return in_array($seat, $winners, true) ? 1 / count($winners) : 0.0;
    }
}
