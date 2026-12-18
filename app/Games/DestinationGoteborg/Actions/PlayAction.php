<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\Phase;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final readonly class PlayAction
{
    public function __construct(
        private Engine $engine,
        private RunBots $runBots,
    ) {}

    /**
     * Apply one action by a person. Against bots only, the bots then play until the person is to act. In a room they have
     * jobs of their own.
     *
     * People choose their starting trips at the same time, each from their own offer. So the version does not count
     * then, and a person who has chosen has an outdated position instead.
     *
     * @param  int  $action  The position in the seat's list of legal actions for the version.
     * @return Game|null Null when the position that the person acted on is outdated.
     *
     * @throws ValidationException
     */
    public function handle(Game $game, GameSeat $seat, int $version, int $action): ?Game
    {
        return DB::transaction(function () use ($game, $seat, $version, $action) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);

            $legalActions = $game->isBotsTurn() ? [] : $this->engine->legalActions($game->state, $seat->seat);
            $isOutdated = $game->state->phase === Phase::StartingTrips
                ? $legalActions === []
                : $game->version !== $version;

            if ($isOutdated) {
                return null;
            }

            $chosen = $legalActions[$action]
                ?? throw ValidationException::withMessages(['action' => __('The selected action is not possible.')]);

            $game->seats->find($seat)->update(['acted_version' => $game->version, 'missed_turns' => 0]);
            $transition = $this->engine->apply($game->state, $seat->seat, $chosen);
            $game->advance($game->isRoom() ? $transition : $this->runBots->handle($transition, $game->botLevels()));

            return $game;
        });
    }
}
