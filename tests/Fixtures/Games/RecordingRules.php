<?php

namespace Tests\Fixtures\Games;

use App\Games\Contracts\MatchRules;
use App\Models\Game;

/**
 * Rules that only remember what the platform called. Bind an instance in the container to read the calls.
 */
class RecordingRules implements MatchRules
{
    /** @var list<array{string, string}> The method and the match id of every call. */
    public array $calls = [];

    public function recordResults(Game $game): void
    {
        $this->calls[] = ['recordResults', $game->id];
    }

    public function playOverdue(Game $game): void
    {
        $this->calls[] = ['playOverdue', $game->id];
    }

    public function resumeAfterSeatTakeover(Game $game): void
    {
        $this->calls[] = ['resumeAfterSeatTakeover', $game->id];
    }
}
