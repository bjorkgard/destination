<?php

namespace App\Games\FourFevers;

final readonly class GameEvent
{
    /**
     * @param  array<string, mixed>  $data  Open to every seat, so never the seed or the order of a deck, except the top cards that a Forecast shows.
     */
    public function __construct(
        public string $type,
        public array $data,
    ) {}
}
