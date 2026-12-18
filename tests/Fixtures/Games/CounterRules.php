<?php

namespace Tests\Fixtures\Games;

use App\Models\Game;
use Illuminate\Support\Facades\DB;

/**
 * The rules of the counter game. Each call leaves a mark a test can see, besides being remembered as a call.
 */
class CounterRules extends RecordingRules
{
    /**
     * Every seat is placed by its number.
     */
    public function recordResults(Game $game): void
    {
        parent::recordResults($game);

        foreach ($game->seats as $seat) {
            $seat->update(['placement' => $seat->seat + 1]);
        }
    }

    /**
     * The counter goes up and the next turn is due in a minute.
     */
    public function playOverdue(Game $game): void
    {
        parent::playOverdue($game);

        DB::transaction(function () use ($game) {
            $match = Game::query()->lockForUpdate()->findOrFail($game->id);
            $match->state = ['count' => $match->state['count'] + 1];
            $match->deadline_at = now()->addMinute();
            $match->save();
        });
    }

    /**
     * The match gets a new version, so the others see the new name.
     */
    public function resumeAfterSeatTakeover(Game $game): void
    {
        parent::resumeAfterSeatTakeover($game);

        $game->increment('version');
    }
}
