<?php

namespace App\Games\Contracts;

use App\Models\Game;

/**
 * What the platform asks of a game about one of its matches. The platform never reads or writes the state of a match;
 * only the game does. A method that has nothing to do for a game may do nothing.
 */
interface MatchRules
{
    /**
     * Store the final result of every seat of a finished match that has none yet.
     */
    public function recordResults(Game $game): void;

    /**
     * Play a turn in a room whose job was lost: a bot's whole turn when there is no deadline, else end the turn at the
     * deadline. The match is partial, with only `id`, `version`, `deadline_at` and `board_game_key`, and may be outdated:
     * reload it under lock and check it again before acting.
     */
    public function playOverdue(Game $game): void;

    /**
     * Go on with a playing match after a guest seat was given to an account, so the others see the change. It gets the
     * match locked inside the transaction of the change.
     */
    public function resumeAfterSeatTakeover(Game $game): void;
}
