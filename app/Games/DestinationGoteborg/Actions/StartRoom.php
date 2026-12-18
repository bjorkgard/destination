<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Games\DestinationGoteborg\Rules;
use App\Models\Game;
use Illuminate\Validation\ValidationException;

final readonly class StartRoom
{
    public function __construct(private StartGame $startGame) {}

    /**
     * Start the game for everyone in the room.
     *
     * @throws ValidationException
     */
    public function handle(Game $room): void
    {
        $room->changeRoom(function (Game $room) {
            if ($room->seats->count() < Rules::MIN_SEATS) {
                throw ValidationException::withMessages(['seats' => __('You need 2 to 5 players to start.')]);
            }

            $this->startGame->handle($room);
        });
    }
}
