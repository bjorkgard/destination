<?php

namespace App\Games\FourFevers\Map;

final readonly class City
{
    /**
     * @param  array{side: string, push: float}  $label  Where the name stands, at every scale and in both languages.
     */
    public function __construct(
        public string $id,
        public string $name,
        public Region $region,
        public int $population,
        public int $x,
        public int $y,
        public array $label,
    ) {}
}
