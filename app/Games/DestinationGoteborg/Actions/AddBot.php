<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Rules;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Arr;
use Illuminate\Validation\ValidationException;

final readonly class AddBot
{
    /**
     * Give a seat in a room to a bot, under a name that nobody there has.
     *
     * @throws ValidationException
     */
    public function handle(Game $room, BotLevel $level): void
    {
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
