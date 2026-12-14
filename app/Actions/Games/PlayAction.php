<?php

namespace App\Actions\Games;

use App\Game\Engine;
use App\Models\Game;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final readonly class PlayAction
{
    public function __construct(
        private Engine $engine,
        private RunBots $runBots,
    ) {}

    /**
     * Apply one action by the person and let the bots play until the person acts again.
     *
     * @param  int  $action  The position in the list of legal actions for the version.
     * @return Game|null Null when the game has another version.
     *
     * @throws ValidationException
     */
    public function handle(Game $game, int $version, int $action): ?Game
    {
        return DB::transaction(function () use ($game, $version, $action) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);

            if ($game->version !== $version) {
                return null;
            }

            $chosen = $this->engine->legalActions($game->state, Game::PERSON_SEAT)[$action]
                ?? throw ValidationException::withMessages(['action' => __('The selected action is not possible.')]);

            $game->advance($this->runBots->handle(
                $this->engine->apply($game->state, Game::PERSON_SEAT, $chosen),
                $game->seats->pluck('bot_level', 'seat')->filter()->all(),
            ));

            return $game;
        });
    }
}
