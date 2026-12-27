<?php

namespace App\Games\FourFevers\Map;

final readonly class Link
{
    /**
     * @param  array{int|float, int|float}|null  $curve  Control point of a curved line.
     * @param  array{array{int, int}, array{int, int}}|null  $edges  Points at the edge of the board, for `from` and then `to`.
     */
    public function __construct(
        public string $from,
        public string $to,
        public LinkKind $kind,
        public ?array $curve,
        public ?array $edges,
    ) {}

    public function otherEnd(string $cityId): string
    {
        return $cityId === $this->from ? $this->to : $this->from;
    }
}
