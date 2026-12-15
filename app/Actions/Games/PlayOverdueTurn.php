<?php

namespace App\Actions\Games;

use App\Enums\BotLevel;
use App\Game\Actions\KeepTrips;
use App\Game\Bots\CheapestTrip;
use App\Game\Engine;
use App\Game\Map\GameMap;
use App\Game\Phase;
use App\Game\Rules;
use App\Game\SeatView;
use App\Game\Transition;
use App\Models\Game;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

final readonly class PlayOverdueTurn
{
    /** After this many in a row a bot holds the seat. */
    private const int MISSED_TURNS_ALLOWED = 2;

    public function __construct(
        private Engine $engine,
        private GameMap $map,
        private RunBots $runBots,
    ) {}

    /**
     * Finish what people did not do before the deadline. Nothing happens when the game has another deadline by now.
     */
    public function handle(string $gameId, CarbonInterface $deadline): void
    {
        DB::transaction(function () use ($gameId, $deadline) {
            $game = Game::query()->lockForUpdate()->find($gameId);

            if (! $game?->deadline_at?->equalTo($deadline)) {
                return;
            }

            $transition = new Transition($game->state);

            $game->advance($game->state->phase === Phase::StartingTrips
                ? $this->keepStartingTrips($transition)
                : $this->finishTurn($game, $transition, $game->state->activeSeat));
        });
    }

    /**
     * Keep the first trips offered to everyone who has not chosen.
     */
    private function keepStartingTrips(Transition $transition): Transition
    {
        foreach ($transition->state->seats as $seat => $seatState) {
            if ($seatState->offeredTrips !== []) {
                $next = $this->engine->apply(
                    $transition->state,
                    $seat,
                    new KeepTrips(array_slice($seatState->offeredTrips, 0, Rules::STARTING_TRIPS_KEPT)),
                );
                $transition = $transition->then($next->state, ...$next->events);
            }
        }

        return $transition;
    }

    private function finishTurn(Game $game, Transition $transition, int $seat): Transition
    {
        $missedTurns = $game->seats[$seat]->missed_turns + 1;
        $game->seats[$seat]->update([
            'missed_turns' => $missedTurns,
            'held_by_bot' => $missedTurns >= self::MISSED_TURNS_ALLOWED,
        ]);

        return $transition->state->phase === Phase::ChooseTrips
            ? $this->engine->apply($transition->state, $seat, CheapestTrip::choose(SeatView::for($this->map, $transition->state, $seat)))
            : $this->runBots->finishTurn($transition, $seat, BotLevel::Normal);
    }
}
