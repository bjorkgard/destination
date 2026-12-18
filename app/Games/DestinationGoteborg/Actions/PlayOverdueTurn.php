<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Bots\CheapestTrip;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\Rules;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\Transition;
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
        private AdvanceMatch $advanceMatch,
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

            $state = MatchState::of($game);
            $transition = new Transition($state);

            $this->advanceMatch->handle($game, $state->phase === Phase::StartingTrips
                ? $this->keepStartingTrips($transition)
                : $this->finishTurn($game, $transition, $state->activeSeat));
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
