<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\MoveKind;

final readonly class Move implements Action
{
    public function __construct(
        public MoveKind $kind,
        public string $cityId,
    ) {}
}
