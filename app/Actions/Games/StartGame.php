<?php

namespace App\Actions\Games;

use App\Game\Engine;
use App\Game\Map\GameMap;
use App\Models\Game;

final readonly class StartGame
{
    public function __construct(
        private Engine $engine,
        private GameMap $map,
        private RunBots $runBots,
    ) {}

    /**
     * Deal the cards to the seats of a game. The bots choose their starting trips at once. Call it inside a transaction.
     */
    public function handle(Game $game): void
    {
        $game->map_version = $this->map->version;
        $game->seed = bin2hex(random_bytes(32));

        $game->advance($this->runBots->handle(
            $this->engine->start($game->seats->count(), $game->seed),
            $game->botLevels(),
        ));
    }
}
