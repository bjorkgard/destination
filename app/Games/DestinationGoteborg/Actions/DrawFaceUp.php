<?php

namespace App\Games\DestinationGoteborg\Actions;

final readonly class DrawFaceUp implements Action
{
    public function __construct(public int $index) {}
}
