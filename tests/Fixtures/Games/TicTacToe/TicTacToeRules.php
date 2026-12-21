<?php

namespace Tests\Fixtures\Games\TicTacToe;

use App\Games\Contracts\MatchRules;
use App\Models\Game;

/**
 * The match rules of the quickstart module. It has no matches yet, so there is nothing to do.
 */
class TicTacToeRules implements MatchRules
{
    public function recordResults(Game $game): void {}

    public function playOverdue(Game $game): void {}

    public function resumeAfterSeatTakeover(Game $game): void {}
}
