<?php

namespace App\Games\DestinationGoteborg\Scoring;

final readonly class SeatResult
{
    /**
     * @param  int  $placement  From 1. Seats that tie on everything share it.
     * @param  list<string>  $completedTripIds
     * @param  list<string>  $missedTripIds
     * @param  array<int|string, int>  $carsByType  Cars by the value of the vehicle type that paid for them.
     * @param  list<string>  $routeIds
     */
    public function __construct(
        public int $seat,
        public int $score,
        public int $placement,
        public array $completedTripIds,
        public array $missedTripIds,
        public LongestRoute $longestRoute,
        public array $carsByType,
        public array $routeIds,
    ) {}
}
