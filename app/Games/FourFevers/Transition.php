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
     * Go on with what happened after this.
     */
    public function and(self $next): self
    {
        return $this->then($next->state, ...$next->events);
    }

    /**
     * Tell that the fever is eradicated, if its last piece went or its cure was found without any (R5.10).
     */
    public function withEradication(Fever $fever): self
    {
        return $this->state->isEradicated($fever)
            ? $this->then($this->state, new GameEvent('fever_eradicated', ['fever' => $fever->value]))
            : $this;
    }

    /**
     * @param  array<string, mixed>  $details  What decided it, open to every seat.
     */
    public function lose(Loss $loss, array $details): self
    {
        return $this->then($this->state->with(loss: $loss), new GameEvent('match_lost', ['reason' => $loss->value, ...$details]));
    }
}
