<?php

namespace App\Games\FourFevers;

use App\Games\Contracts\MatchRules;
use App\Games\FourFevers\Actions\EndTime;
use App\Games\FourFevers\Actions\PlayBots;
use App\Games\FourFevers\Actions\RecordResults;
use App\Games\FourFevers\Actions\SaveMatch;
use App\Models\Game;

/**
 * What the platform calls on matches of Four Fevers, handed to the game's actions.
 */
final readonly class FourFeversRules implements MatchRules
{
    public function __construct(
        private EndTime $endTime,
        private PlayBots $playBots,
        private SaveMatch $saveMatch,
        private RecordResults $recordResults,
    ) {}

    public function recordResults(Game $game): void
    {
        $this->recordResults->handle($game);
    }

    /**
     * Both actions reload the match under lock by id and do nothing when it has moved on.
     */
    public function playOverdue(Game $game): void
    {
        if ($game->deadline_at === null) {
            $this->playBots->untilStop($game->id, $game->version);
        } else {
            $this->endTime->handle($game->id, $game->deadline_at);
        }
    }

    /**
     * A new owner of a seat changes nothing in a solo match. In a room the others see the new name.
     */
    public function resumeAfterSeatTakeover(Game $game): void
    {
        if ($game->isRoom()) {
            $this->saveMatch->handle($game, MatchState::of($game));
        }
    }
}
