<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\BotLevel;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\FourFevers;
use App\Games\FourFevers\Map\WorldMap;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

final readonly class CreateSoloMatch
{
    public function __construct(
        private StartMatch $startMatch,
        private FourFevers $manifest,
    ) {}

    /**
     * Start a match for one guest, or the player who is logged in, and the given bots. The bots play up to the first stop.
     *
     * @param  list<BotLevel>  $bots
     */
    public function handle(array $bots, Difficulty $difficulty, string $guestHash, ?User $user): Game
    {
        $seats = [[
            'seat' => 0, 'name' => $user->handle ?? 'You', ...GameSeat::ownerColumns($guestHash, $user), 'is_host' => true, 'joined_at' => now(),
        ]];

        foreach (Arr::random(GameSeat::BOT_NAMES, count($bots)) as $index => $name) {
            $seats[] = ['seat' => $index + 1, 'name' => $name, 'bot_level' => $bots[$index]];
        }

        return DB::transaction(function () use ($seats, $difficulty) {
            $game = Game::query()->create(['board_game_key' => $this->manifest->key(), 'map_version' => WorldMap::VERSION, 'version' => 0]);
            $game->seats()->createMany($seats);
            $this->startMatch->handle($game, $difficulty);

            return $game;
        });
    }
}
