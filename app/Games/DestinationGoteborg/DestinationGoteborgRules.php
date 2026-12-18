<?php

namespace App\Games\DestinationGoteborg;

use App\Games\Contracts\MatchRules;
use App\Games\DestinationGoteborg\Actions\AdvanceMatch;
use App\Games\DestinationGoteborg\Actions\PlayBotTurn;
use App\Games\DestinationGoteborg\Actions\PlayOverdueTurn;
use App\Games\DestinationGoteborg\Actions\RecordResults;
use App\Models\Game;

/**
 * What the platform calls on matches of Destination Göteborg, handed to the game's actions.
 */
final readonly class DestinationGoteborgRules implements MatchRules
{
    public function __construct(
        private AdvanceMatch $advanceMatch,
        private PlayBotTurn $playBotTurn,
        private PlayOverdueTurn $playOverdueTurn,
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
            $this->playBotTurn->wholeTurn($game->id, $game->version);
        } else {
            $this->playOverdueTurn->handle($game->id, $game->deadline_at);
        }
    }

    public function resumeAfterSeatTakeover(Game $game): void
    {
        $this->advanceMatch->handle($game, new Transition(MatchState::of($game)));
    }
}
