<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Event;

/**
 * Play an event from the hand or the role card, on anyone's turn (R10.1).
 */
final readonly class PlayEvent implements Action
{
    /**
     * @param  int|null  $pawn  The seat of the pawn that Airlift moves. Null is the own pawn.
     * @param  string|null  $cityId  Where the pawn or the station goes, or the infection card that is taken out.
     * @param  string|null  $movedFrom  The city that gives up its station. Null unless all of them are on the board.
     */
    public function __construct(
        public Event $event,
        public ?int $pawn = null,
        public ?string $cityId = null,
        public ?string $movedFrom = null,
    ) {}
}
