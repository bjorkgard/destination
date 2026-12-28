<?php

namespace App\Games\FourFevers\Actions;

final readonly class BuildStation implements Action
{
    /**
     * @param  string|null  $movedFrom  The city that gives up its station. Null unless all of them are on the board.
     */
    public function __construct(public ?string $movedFrom) {}
}
