<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Engine;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final readonly class ChangePause
{
    public function __construct(
        private Engine $engine,
        private EndTime $endTime,
        private SaveMatch $saveMatch,
    ) {}

    /**
     * Let a person who holds an event press "Wait" or "Do not play" in a room (R13.1). Two people can press at the same
     * moment, so any version counts from the one in which the match last went on.
     *
     * @param  bool  $waits  True for "Wait", and false for "Do not play", which also ends a "Wait".
     * @return Game|null Null when the match has gone on since the version.
     *
     * @throws ValidationException
     */
    public function handle(Game $game, GameSeat $seat, int $version, bool $waits): ?Game
    {
        return DB::transaction(function () use ($game, $seat, $version, $waits) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);

            if ($this->endTime->ifUp($game)) {
                return null;
            }

            $match = MatchState::of($game);

            if ($version < $match->pauseVersion || $version > $game->version) {
                return null;
            }

            if (! $game->isRoom() || ! in_array($seat->seat, $match->holders($this->engine, $match->botLevels($game)), true)) {
                throw ValidationException::withMessages(['wait' => __('The selected action is not possible.')]);
            }

            // A second press changes nothing.
            if (in_array($seat->seat, $waits ? $match->waits : $match->passes, true)) {
                return $game;
            }

            $others = fn (array $seats): array => array_values(array_diff($seats, [$seat->seat]));
            $next = $match->with(
                waits: $waits ? [...$others($match->waits), $seat->seat] : $others($match->waits),
                passes: $waits ? $others($match->passes) : [...$others($match->passes), $seat->seat],
            );

            // Someone who presses is there.
            $game->seats->find($seat)->update(['missed_turns' => 0]);
            $this->saveMatch->handle($game, $next);

            return $game;
        });
    }
}
