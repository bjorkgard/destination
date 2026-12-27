<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\State\GameState;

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

    /**
     * @param  array<string, mixed>  $details  What decided it, open to every seat.
     */
    public function lose(Loss $loss, array $details): self
    {
        return $this->then($this->state->with(loss: $loss), new GameEvent('match_lost', ['reason' => $loss->value, ...$details]));
    }
}
