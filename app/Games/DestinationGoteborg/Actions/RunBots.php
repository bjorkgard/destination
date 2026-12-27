<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Bots\LevelBots;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\Transition;
use LogicException;
use Random\Randomizer;

final readonly class RunBots
{
    public function __construct(
        private Engine $engine,
        private GameMap $map,
    ) {}

    /**
     * Let the bots act until none of them may, which is when a person is to act or the game is finished.
     *
     * @param  array<int, BotLevel>  $levels  By seat.
     */
    public function handle(Transition $transition, array $levels): Transition
    {
        do {
            $hasActed = false;

            foreach ($levels as $seat => $level) {
                if ($this->engine->legalActions($transition->state, $seat) !== []) {
                    $transition = $this->act($transition, $seat, $level);
                    $hasActed = true;
                }
            }
        } while ($hasActed);

        return $transition;
    }

    /**
     * Let a bot play until the turn of the seat is over.
     */
    public function finishTurn(Transition $transition, int $seat, BotLevel $level): Transition
    {
        while ($transition->state->activeSeat === $seat) {
            $transition = $this->act($transition, $seat, $level);
        }

        return $transition;
    }

    /**
     * Let a bot make one action for a seat that has one to make.
     */
    public function act(Transition $transition, int $seat, BotLevel $level): Transition
    {
        $state = $transition->state;
        $legalActions = $this->engine->legalActions($state, $seat);

        if ($legalActions === []) {
            throw new LogicException("Seat {$seat} has no action to make.");
        }

        $action = LevelBots::for($level)->choose(
            SeatView::for($this->map, $state, $seat),
            $legalActions,
            // Never derived from the seed of the game, because the bots could then predict the deck.
            new Randomizer,
        );
        $next = $this->engine->apply($state, $seat, $action);

        return $transition->then($next->state, ...$next->events);
    }
}
