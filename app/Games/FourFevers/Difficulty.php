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

    /**
     * List the levels for a page where one is chosen.
     *
     * @return list<array{value: string, epidemicCards: int}>
     */
    public static function options(): array
    {
        return array_map(fn (self $difficulty) => ['value' => $difficulty->value, 'epidemicCards' => $difficulty->epidemicCards()], self::cases());
    }
}
