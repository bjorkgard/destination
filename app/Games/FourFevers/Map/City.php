<?php

namespace App\Games\FourFevers\Map;

final readonly class City
{
    /**
     * @param  array<string, array{side: string, push: float, twoLines?: bool, free?: bool}>  $labels  Where the name stands, by scale.
     * @param  array<string, array{side: string, push: float}>  $swedishLabels  Only the scales that differ in Swedish.
     */
    public function __construct(
        public string $id,
        public string $name,
        public Region $region,
        public int $population,
        public int $x,
        public int $y,
        public array $labels,
        public array $swedishLabels,
    ) {}
}
