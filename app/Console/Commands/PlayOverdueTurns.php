<?php

namespace App\Console\Commands;

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\Actions\PlayBotTurn;
use App\Games\DestinationGoteborg\Actions\PlayOverdueTurn;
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

    public function handle(PlayBotTurn $playBotTurn, PlayOverdueTurn $playOverdueTurn): int
    {
        $latest = now()->subSeconds(self::OVERDUE_SECONDS);

        $games = Game::query()
            ->whereNotNull('code')
            ->where('status', GameStatus::Playing)
            ->where(fn (Builder $query) => $query
                ->where('deadline_at', '<=', $latest)
                ->orWhere(fn (Builder $query) => $query->whereNull('deadline_at')->where('updated_at', '<=', $latest)))
            ->get(['id', 'version', 'deadline_at']);

        foreach ($games as $game) {
            rescue(fn () => $game->deadline_at === null
                ? $playBotTurn->wholeTurn($game->id, $game->version)
                : $playOverdueTurn->handle($game->id, $game->deadline_at));
        }

        return self::SUCCESS;
    }
}
