<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Transition;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\DB;

final readonly class LeaveGame
{
    public function __construct(
        private RunBots $runBots,
        private AdvanceMatch $advanceMatch,
    ) {}

    /**
     * Give the seat of a person to a bot for good. After the end nothing happens, so the person keeps the result.
     */
    public function handle(Game $game, GameSeat $seat): void
    {
        DB::transaction(function () use ($game, $seat) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);
            $seat = $game->seats->find($seat);

            if ($game->status === GameStatus::Finished || $seat->left_at !== null) {
                return;
            }

            $seat->update(['held_by_bot' => true, 'left_at' => now()]);
            $state = MatchState::of($game);
            $transition = new Transition($state);

            if (! $game->isRoom()) {
                $transition = $this->runBots->handle($transition, $game->botLevels());
            } elseif ($state->activeSeat === $seat->seat) {
                $game->deadline_at = null;
            } elseif ($state->seats[$seat->seat]->offeredTrips !== []) {
                $transition = $this->runBots->act($transition, $seat->seat, BotLevel::Normal);
            }

            $this->advanceMatch->handle($game, $transition);
        });
    }
}
