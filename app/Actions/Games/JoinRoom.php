<?php

namespace App\Actions\Games;

use App\Game\Rules;
use App\Models\Game;
use Illuminate\Validation\ValidationException;

final readonly class JoinRoom
{
    /**
     * Give a guest a seat. Nothing happens when they have one or when the room is full.
     *
     * @throws ValidationException
     */
    public function handle(Game $room, string $name, string $guestHash): void
    {
        $room->changeRoom(function (Game $room) use ($name, $guestHash) {
            $seatCount = $room->seats->count();

            if ($seatCount === Rules::MAX_SEATS || $room->seatOf($guestHash) !== null) {
                return;
            }

            if ($room->hasName($name)) {
                throw ValidationException::withMessages([
                    'name' => __('Someone in this room already has that name. Choose another.'),
                ]);
            }

            $room->seats()->create(['seat' => $seatCount, 'name' => $name, 'guest_hash' => $guestHash, 'joined_at' => now()]);
            $room->increment('version');
        });
    }
}
