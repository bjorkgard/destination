<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\GameStatus;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\DB;

final readonly class TakeBackSeat
{
    public function __construct(private SaveMatch $saveMatch) {}

    /**
     * Give a seat that a bot holds back to the person. In their own turn they play from the next one, and the bot finishes
     * this.
     *
     * @return Game The current match.
     */
    public function handle(Game $game, GameSeat $seat): Game
    {
        return DB::transaction(function () use ($game, $seat) {
            $game = Game::query()->lockForUpdate()->findOrFail($game->id);
            $seat = $game->seats->find($seat);

            if ($game->status === GameStatus::Playing && $seat->held_by_bot) {
                $seat->update(['held_by_bot' => false, 'missed_turns' => 0]);
                $match = MatchState::of($game);
                $this->saveMatch->handle($game, $match->position->activeSeat === $seat->seat ? $match->with(botTurn: $seat->seat) : $match);
            }

            return $game;
        });
    }
}
