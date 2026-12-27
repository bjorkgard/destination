<?php

namespace App\Games\FourFevers;

enum Difficulty: string
{
    case Introductory = 'introductory';
    case Standard = 'standard';
    case Heroic = 'heroic';

    public function epidemicCards(): int
    {
        return match ($this) {
            self::Introductory => 4,
            self::Standard => 5,
            self::Heroic => 6,
        };
    }
}
