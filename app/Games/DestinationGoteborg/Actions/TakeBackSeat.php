<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Transition;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\DB;

final readonly class TakeBackSeat
{
    public function __construct(private AdvanceMatch $advanceMatch) {}

    /**
     * Give a seat that a bot holds back to the person, who plays from its next turn. The bot finishes a turn that has begun.
     *
     * @return Game The current game.
     */
    public function handle(Game $game, GameSeat $seat): Game
    {
        return DB::transaction(function () use ($game, $seat) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);
            $seat = $game->seats->find($seat);

            if ($game->status === GameStatus::Playing && $seat->held_by_bot && $seat->left_at === null) {
                $seat->update(['held_by_bot' => false, 'missed_turns' => 0]);
                $this->advanceMatch->handle($game, new Transition(MatchState::of($game)));
            }

            return $game;
        });
    }
}
