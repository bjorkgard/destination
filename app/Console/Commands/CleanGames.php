<?php

namespace App\Console\Commands;

use App\Enums\GameStatus;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('game:clean')]
#[Description('Delete abandoned rooms and games, forget who played the old ones, and record missing results')]
class CleanGames extends Command
{
    private const int UNFINISHED_GAME_DAYS = 7;

    private const int GUEST_DAYS = 90;

    public function handle(): int
    {
        // A game that code from before results finished while the new code was being deployed has none yet.
        Game::query()
            ->where('status', GameStatus::Finished)
            ->whereHas('seats', fn ($seats) => $seats->whereNull('placement'))
            ->chunkById(500, fn ($games) => $games->each->recordResults());

        Game::query()
            ->where('status', GameStatus::Lobby)
            ->where('updated_at', '<', now()->subHours(Game::ROOM_LIFETIME_HOURS))
            ->delete();

        Game::query()
            ->where('status', GameStatus::Playing)
            ->where('updated_at', '<', now()->subDays(self::UNFINISHED_GAME_DAYS))
            ->delete();

        GameSeat::query()
            ->whereNotNull('guest_hash')
            ->whereIn('game_id', Game::query()
                ->select('id')
                ->where('status', GameStatus::Finished)
                ->where('updated_at', '<', now()->subDays(self::GUEST_DAYS)))
            // The name a guest typed could tell who sat there, as a deleted account's could.
            ->update(['guest_hash' => null, 'name' => GameSeat::FORMER_PLAYER_NAME]);

        return self::SUCCESS;
    }
}
