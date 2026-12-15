<?php

namespace App\Actions\Games;

use App\Enums\BotLevel;
use App\Game\Map\GameMap;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

final readonly class CreateSoloGame
{
    public function __construct(
        private GameMap $map,
        private StartGame $startGame,
    ) {}

    /**
     * Start a game for one guest and the given bots.
     *
     * @param  list<BotLevel>  $bots
     */
    public function handle(array $bots, string $guestHash): Game
    {
        $seats = [['seat' => 0, 'name' => 'You', 'guest_hash' => $guestHash, 'is_host' => true, 'joined_at' => now()]];

        foreach (Arr::random(GameSeat::BOT_NAMES, count($bots)) as $index => $name) {
            $seats[] = ['seat' => $index + 1, 'name' => $name, 'bot_level' => $bots[$index]];
        }

        return DB::transaction(function () use ($seats) {
            $game = Game::query()->create(['map_version' => $this->map->version, 'version' => 0]);
            $game->seats()->createMany($seats);
            $this->startGame->handle($game);

            return $game;
        });
    }
}
