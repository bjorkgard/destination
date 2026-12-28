<?php

namespace App\Games\FourFevers;

use App\Games\Contracts\MatchRules;
use App\Games\FourFevers\Actions\RecordResults;
use App\Models\Game;

/**
 * What the platform calls on matches of Four Fevers. A solo match has no deadline, so nothing is ever overdue, and a new
 * owner of a seat changes nothing in a match that waits for that seat.
 */
final readonly class FourFeversRules implements MatchRules
{
    public function __construct(private RecordResults $recordResults) {}

    public function recordResults(Game $game): void
    {
        $this->recordResults->handle($game);
    }

    public function playOverdue(Game $game): void {}

    public function resumeAfterSeatTakeover(Game $game): void {}
}
