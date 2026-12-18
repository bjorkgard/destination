<?php

namespace App\Games\DestinationGoteborg\Map;

final readonly class Trip
{
    public function __construct(
        public string $id,
        public string $from,
        public string $to,
        public int $points,
    ) {}
}
