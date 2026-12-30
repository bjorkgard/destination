<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Difficulty;
use App\Models\Game;

final readonly class SetDifficulty
{
    /**
     * Choose the difficulty of the match that a room will start.
     */
    public function handle(Game $room, Difficulty $difficulty): void
    {
        $room->changeRoom(function (Game $room) use ($difficulty) {
            $room->update(['state' => ['difficulty' => $difficulty->value], 'version' => $room->version + 1]);
        });
    }
}
