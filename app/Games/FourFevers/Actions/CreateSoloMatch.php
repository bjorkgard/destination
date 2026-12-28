<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\BotLevel;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\FourFevers;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

final readonly class CreateSoloMatch
{
    public function __construct(
        private Engine $engine,
        private RunBots $runBots,
        private SaveMatch $saveMatch,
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
            $game = new Game(['board_game_key' => $this->manifest->key(), 'map_version' => WorldMap::VERSION, 'version' => 0]);
            $game->board_game_version = $this->manifest->version();
            $game->seed = bin2hex(random_bytes(32));
            $game->save();
            $game->seats()->createMany($seats);

            $start = $this->engine->start(count($seats), $difficulty, $game->seed);
            $this->saveMatch->handle($game, $this->runBots->handle(new MatchState($start->state, events: $start->events), $game->botLevels()));

            return $game;
        });
    }
}
