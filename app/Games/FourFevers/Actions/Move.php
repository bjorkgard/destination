<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\MoveKind;

final readonly class Move implements Action
{
    /**
     * @param  int|null  $pawn  The seat of the pawn. Null is the own pawn.
     * @param  string|null  $card  The city card that pays for a station flight. The other ways settle their own price.
     */
    public function __construct(
        public MoveKind $kind,
        public string $cityId,
        public ?int $pawn = null,
        public ?string $card = null,
    ) {}
}
