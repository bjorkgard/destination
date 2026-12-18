<?php

namespace App\Actions\Rooms;

use App\Models\Game;
use App\Models\GameSeat;

final readonly class RemoveSeat
{
    /**
     * Take a seat out of a room of any game, without its rules. When the host goes, the person who has waited longest
     * becomes host, and when the last person goes, the room is deleted. The seats left are numbered 0 to n-1 again in
     * their order, a platform invariant every game may rely on.
     */
    public function handle(Game $room, GameSeat $seat): void
    {
        $room->changeRoom(function (Game $room) use ($seat) {
            $leaving = $room->seats->find($seat);

            if ($leaving === null) {
                return;
            }

            $leaving->delete();
            $remaining = $room->seats->except([$leaving->id])->values();
            $longestWaiting = $remaining->firstWhere('bot_level', null);

            if ($longestWaiting === null) {
                $room->delete();

                return;
            }

            if ($leaving->is_host) {
                $longestWaiting->is_host = true;
            }

            // From the first to the last, no number is taken twice.
            foreach ($remaining as $number => $other) {
                $other->update(['seat' => $number]);
            }

            $room->increment('version');
        });
    }
}
