<?php

namespace App\Actions\Games;

use App\Enums\BotLevel;
use App\Game\Engine;
use App\Game\Map\GameMap;
use App\Game\SeatView;
use App\Game\Transition;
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
        // Never derived from the seed of the game, because the bots could then predict the deck.
        $random = new Randomizer;

        do {
            $hasActed = false;

            foreach ($levels as $seat => $level) {
                $state = $transition->state;
                $legalActions = $this->engine->legalActions($state, $seat);

                if ($legalActions === []) {
                    continue;
                }

                $action = $level->bot()->choose(SeatView::for($this->map, $state, $seat), $legalActions, $random);
                $next = $this->engine->apply($state, $seat, $action);
                $transition = $transition->then($next->state, ...$next->events);
                $hasActed = true;
            }
        } while ($hasActed);

        return $transition;
    }
}
