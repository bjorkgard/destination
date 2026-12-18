<?php

namespace App\Games\DestinationGoteborg\Map;

final readonly class Station
{
    public function __construct(
        public string $id,
        public string $name,
        public float $lat,
        public float $lon,
        public int $x,
        public int $y,
    ) {}
}
