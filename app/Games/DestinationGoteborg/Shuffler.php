<?php

namespace App\Games\DestinationGoteborg;

use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

final class Shuffler
{
    /**
     * The same seed and shuffle number always give the same order.
     *
     * @template T
     *
     * @param  list<T>  $items
     * @return list<T>
     */
    public static function shuffle(array $items, string $seed, int $number): array
    {
        $engine = new Xoshiro256StarStar(hash('sha256', "{$seed}:{$number}", true));

        return (new Randomizer($engine))->shuffleArray($items);
    }
}
