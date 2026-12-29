<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Engine;
use App\Games\FourFevers\IllegalAction;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final readonly class PlayAction
{
    public function __construct(
        private Engine $engine,
        private RunBots $runBots,
        private SaveMatch $saveMatch,
    ) {}

    /**
     * Apply one action by a person, and let the bots go on up to the next stop.
     *
     * @param  int  $place  The place in MatchState::personActions() for the version.
     * @param  list<string>|null  $cards  The order of a Forecast.
     * @return Game|null Null when the position that the person acted on is outdated.
     *
     * @throws ValidationException
     */
    public function handle(Game $game, GameSeat $seat, int $version, int $place, ?array $cards = null): ?Game
    {
        return DB::transaction(function () use ($game, $seat, $version, $place, $cards) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);

            if ($game->version !== $version) {
                return null;
            }

            $match = MatchState::of($game);
            $chosen = $match->personActions($this->engine, $seat->seat)[$place] ?? throw $this->notPossible('action');
            if ($chosen instanceof TakeBack) {
                $next = $match->takenBack();
            } else {
                // A person can go on for another seat, which the engine knows nothing about.
                $passesPause = $chosen instanceof GoOn && $match->position->seatToAct() !== $seat->seat;
                $action = $chosen instanceof OrderForecast ? new OrderForecast($cards ?? []) : $chosen;

                $next = $this->runBots->handle(
                    $passesPause ? $match : $this->apply($match, $seat->seat, $action),
                    $game->botLevels(),
                    $passesPause,
                )->withEarlierOf($match, $seat->seat, $chosen);
            }

            $game->seats->find($seat)->update(['acted_version' => $game->version]);
            $this->saveMatch->handle($game, $next);

            return $game;
        });
    }

    /**
     * @throws ValidationException
     */
    private function apply(MatchState $match, int $seat, Action $action): MatchState
    {
        try {
            return $match->after($action, $this->engine->apply($match->position, $seat, $action));
        } catch (IllegalAction) {
            // Everything but the order of a Forecast was taken from the engine's own list.
            throw $this->notPossible('cards');
        }
    }

    private function notPossible(string $field): ValidationException
    {
        return ValidationException::withMessages([$field => __('The selected action is not possible.')]);
    }
}
