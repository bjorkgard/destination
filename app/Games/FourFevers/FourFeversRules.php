<?php

namespace App\Games\FourFevers;

use App\Games\Contracts\MatchRules;
use App\Models\Game;

/**
 * The match rules of Four Fevers. It has no matches yet, so there is nothing to do.
 */
class FourFeversRules implements MatchRules
{
    public function recordResults(Game $game): void {}

    public function playOverdue(Game $game): void {}

    public function resumeAfterSeatTakeover(Game $game): void {}
}
