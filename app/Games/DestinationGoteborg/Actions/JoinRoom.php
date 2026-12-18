<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Games\DestinationGoteborg\Rules;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Validation\ValidationException;

final readonly class JoinRoom
{
    /**
     * Give a guest, or the player who is logged in, a seat. A player sits under the handle. Nothing happens when they have
     * one or when the room is full.
     *
     * @throws ValidationException
     */
    public function handle(Game $room, ?string $name, string $guestHash, ?User $user): void
    {
        $name = $user->handle ?? $name;

        $room->changeRoom(function (Game $room) use ($name, $guestHash, $user) {
            $seatCount = $room->seats->count();

            if ($seatCount === Rules::MAX_SEATS || $room->seatOf($guestHash, $user) !== null) {
                return;
            }

            if ($room->hasName($name)) {
                throw ValidationException::withMessages([
                    'name' => $user === null
                        ? __('Someone in this room already has that name. Choose another.')
                        : __('Someone in this room already has the name :name.', ['name' => $name]),
                ]);
            }

            $room->seats()->create(['seat' => $seatCount, 'name' => $name, ...GameSeat::ownerColumns($guestHash, $user), 'joined_at' => now()]);
            $room->increment('version');
        });
    }
}
