<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

final readonly class CreateSoloGame
{
    public function __construct(
        private GameMap $map,
        private StartGame $startGame,
        private DestinationGoteborg $manifest,
    ) {}

    /**
     * Start a game for one guest, or the player who is logged in, and the given bots.
     *
     * @param  list<BotLevel>  $bots
     */
    public function handle(array $bots, string $guestHash, ?User $user): Game
    {
        $seats = [[
            'seat' => 0, 'name' => $user->handle ?? 'You', ...GameSeat::ownerColumns($guestHash, $user), 'is_host' => true, 'joined_at' => now(),
        ]];

        foreach (Arr::random(GameSeat::BOT_NAMES, count($bots)) as $index => $name) {
            $seats[] = ['seat' => $index + 1, 'name' => $name, 'bot_level' => $bots[$index]];
        }

        return DB::transaction(function () use ($seats) {
            $game = Game::query()->create(['board_game_key' => $this->manifest->key(), 'map_version' => $this->map->version, 'version' => 0]);
            $game->seats()->createMany($seats);
            $this->startGame->handle($game);

            return $game;
        });
    }
}
