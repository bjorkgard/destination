<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\BotLevel;
use App\Games\FourFevers\Bots\LevelBots;
use App\Games\FourFevers\Rules;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Arr;
use Illuminate\Validation\ValidationException;

final readonly class AddBot
{
    /**
     * Give a seat in a room to a bot, under a name that nobody there has. A level without a bot would stop the match later.
     *
     * @throws ValidationException
     */
    public function handle(Game $room, BotLevel $level): void
    {
        if (! in_array($level, LevelBots::levels(), true)) {
            throw ValidationException::withMessages(['bot' => __('The selected action is not possible.')]);
        }

        $room->changeRoom(function (Game $room) use ($level) {
            $seatCount = $room->seats->count();

            if ($seatCount === Rules::MAX_SEATS) {
                throw ValidationException::withMessages(['bot' => __('The room is full.')]);
            }

            $room->seats()->create([
                'seat' => $seatCount,
                'name' => Arr::random(array_filter(GameSeat::BOT_NAMES, fn (string $name) => ! $room->hasName($name))),
                'bot_level' => $level,
            ]);
            $room->increment('version');
        });
    }
}
