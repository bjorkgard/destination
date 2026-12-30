<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\FourFevers;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\MatchState;
use App\Models\Game;

final readonly class StartMatch
{
    public function __construct(
        private Engine $engine,
        private RunBots $runBots,
        private SaveMatch $saveMatch,
        private FourFevers $manifest,
    ) {}

    /**
     * Deal the cards to the seats of a match. In a solo match the bots play up to the first stop. In a room they have jobs
     * of their own. Call it inside a transaction.
     */
    public function handle(Game $game, Difficulty $difficulty): void
    {
        $game->map_version = WorldMap::VERSION;
        $game->board_game_version = $this->manifest->version();
        $game->seed = bin2hex(random_bytes(32));

        $start = $this->engine->start($game->seats->count(), $difficulty, $game->seed);
        $match = new MatchState($start->state, events: $start->events);

        $this->saveMatch->handle($game, $game->isRoom() ? $match : $this->runBots->handle($match, $match->botLevels($game)));
    }
}
