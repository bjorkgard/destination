<?php

namespace App\Game\Actions;

final readonly class DrawFaceUp implements Action
{
    public function __construct(public int $index) {}
}
