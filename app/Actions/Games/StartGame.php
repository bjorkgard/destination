<?php

namespace App\Actions\Games;

use App\Enums\BotLevel;
use App\Game\Engine;
use App\Game\Map\GameMap;
use App\Models\Game;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

final readonly class StartGame
{
    private const array BOT_NAMES = [
        'Anna', 'Anders', 'Birgitta', 'Bengt', 'Elin', 'Erik', 'Ingrid', 'Johan', 'Karin', 'Lars', 'Maja', 'Nils',
    ];

    public function __construct(
        private Engine $engine,
        private GameMap $map,
        private RunBots $runBots,
    ) {}

    /**
     * Start a game for one person and the given bots. The bots choose their starting trips at once.
     *
     * @param  list<BotLevel>  $bots
     */
    public function handle(array $bots): Game
    {
        $seats = [['seat' => Game::PERSON_SEAT, 'name' => 'You', 'bot_level' => null]];

        foreach (Arr::random(self::BOT_NAMES, count($bots)) as $index => $name) {
            $seats[] = ['seat' => $index + 1, 'name' => $name, 'bot_level' => $bots[$index]];
        }

        $seed = bin2hex(random_bytes(32));
        $transition = $this->runBots->handle(
            $this->engine->start(count($seats), $seed),
            array_filter(array_column($seats, 'bot_level', 'seat')),
        );

        return DB::transaction(function () use ($seats, $seed, $transition) {
            $game = new Game(['map_version' => $this->map->version, 'seed' => $seed, 'version' => 0]);
            $game->advance($transition);
            $game->seats()->createMany($seats);

            return $game;
        });
    }
}
