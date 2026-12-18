<?php

namespace App\Console\Commands;

use App\Enums\GameStatus;
use App\Games\Contracts\MatchRules;
use App\Games\MatchSweep;
use App\Models\Game;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;

#[Signature('game:play-overdue')]
#[Description('Play the turns in rooms whose job was lost, so that no game ever stops')]
class PlayOverdueTurns extends Command
{
    /** Until then a job may only be late. */
    private const int OVERDUE_SECONDS = 15;

    public function handle(MatchSweep $sweep): int
    {
        $latest = now()->subSeconds(self::OVERDUE_SECONDS);

        $games = Game::query()
            ->whereNotNull('code')
            ->where('status', GameStatus::Playing)
            ->where(fn (Builder $query) => $query
                ->where('deadline_at', '<=', $latest)
                ->orWhere(fn (Builder $query) => $query->whereNull('deadline_at')->where('updated_at', '<=', $latest)))
            ->get(['id', 'version', 'deadline_at', 'board_game_key']);

        foreach ($games as $game) {
            $sweep->act($game, fn (MatchRules $rules) => $rules->playOverdue($game));
        }

        return $sweep->finish($this->output);
    }
}
