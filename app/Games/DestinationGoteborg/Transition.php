<?php

namespace App\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\State\GameState;

final readonly class Transition
{
    /**
     * @param  list<GameEvent>  $events
     */
    public function __construct(
        public GameState $state,
        public array $events = [],
    ) {}

    public function then(GameState $state, GameEvent ...$events): self
    {
        return new self($state, [...$this->events, ...array_values($events)]);
    }
}
