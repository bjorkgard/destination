<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Rules;
use App\Models\Game;
use Illuminate\Validation\ValidationException;

final readonly class StartRoom
{
    public function __construct(private StartMatch $startMatch) {}

    /**
     * Start the match for everyone in the room, at the difficulty that the host chose.
     *
     * @throws ValidationException
     */
    public function handle(Game $room): void
    {
        $room->changeRoom(function (Game $room) {
            if ($room->seats->count() < Rules::MIN_SEATS) {
                throw ValidationException::withMessages(['seats' => __('You need 2 to 4 players to start.')]);
            }

            $this->startMatch->handle($room, Difficulty::from($room->state['difficulty']));
        });
    }
}
