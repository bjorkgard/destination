<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\MatchState;
use App\Models\Game;

final readonly class RecordResults
{
    /**
     * Store the result of the team for every seat, as finished when the match was last saved. A person whose seat a bot
     * holds at the end left early.
     */
    public function handle(Game $game): void
    {
        $placement = MatchState::of($game)->position->isWon() ? 1 : 2;

        foreach ($game->seats as $seat) {
            $seat->update([
                'score' => null,
                'placement' => $placement,
                'left_early' => $seat->held_by_bot,
                'finished_at' => $game->updated_at,
            ]);
        }
    }
}
