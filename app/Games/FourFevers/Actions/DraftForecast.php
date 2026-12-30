<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Engine;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final readonly class DraftForecast
{
    public function __construct(
        private Engine $engine,
        private EndTime $endTime,
        private SaveMatch $saveMatch,
    ) {}

    /**
     * Show the others in a room the order that the player of a Forecast has laid so far. The deck changes only when
     * OrderForecast is played. The player can move cards faster than the answers come, so any version counts from the one
     * in which the match last went on.
     *
     * @param  list<string>  $cards
     * @return Game|null Null when the match has gone on since the version.
     *
     * @throws ValidationException
     */
    public function handle(Game $game, GameSeat $seat, int $version, array $cards): ?Game
    {
        return DB::transaction(function () use ($game, $seat, $version, $cards) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);

            if ($this->endTime->ifUp($game)) {
                return null;
            }

            $match = MatchState::of($game);

            if ($version < $match->pauseVersion || $version > $game->version) {
                return null;
            }

            // The engine lists every order of the cards that wait, and only for the player of the Forecast.
            $isPossible = $game->isRoom()
                && ! isset($match->botLevels($game)[$seat->seat])
                && array_any(
                    $this->engine->legalActions($match->position, $seat->seat),
                    fn (Action $order) => Engine::isSame($order, new OrderForecast($cards)),
                );

            if (! $isPossible) {
                throw ValidationException::withMessages(['cards' => __('The selected action is not possible.')]);
            }

            if ($cards === $match->forecastDraft) {
                return $game;
            }

            // Someone who moves cards is there.
            $game->seats->find($seat)->update(['missed_turns' => 0]);
            $this->saveMatch->handle($game, $match->with(forecastDraft: $cards));

            return $game;
        });
    }
}
