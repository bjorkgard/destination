<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\GameStatus;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\DB;

final readonly class LeaveMatch
{
    public function __construct(
        private EndTime $endTime,
        private SaveMatch $saveMatch,
    ) {}

    /**
     * Let a bot play the seat of a person in a room, who can take it back until the match ends. So the seat is not marked
     * as left. After the end nothing happens, so the person keeps the result.
     */
    public function handle(Game $game, GameSeat $seat): void
    {
        DB::transaction(function () use ($game, $seat) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);
            // A time that is up counts first, so that no answer in time stays a no (R13.6).
            $this->endTime->ifUp($game);
            $seat = $game->seats->find($seat);

            if (! $game->isRoom() || $game->status !== GameStatus::Playing || $seat->held_by_bot) {
                return;
            }

            $seat->update(['held_by_bot' => true]);
            $this->saveMatch->handle($game, MatchState::of($game)->withoutWait($seat->seat));
        });
    }
}
