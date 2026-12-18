<?php

namespace App\Games\DestinationGoteborg;

final readonly class GameEvent
{
    /**
     * @param  array<string, mixed>  $public  What every seat may know.
     * @param  array<int, array<string, mixed>>  $private  What only one seat may know, by seat.
     */
    public function __construct(
        public string $type,
        public array $public = [],
        public array $private = [],
    ) {}
}
