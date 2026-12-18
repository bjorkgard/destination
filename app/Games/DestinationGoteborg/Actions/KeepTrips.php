<?php

namespace App\Games\DestinationGoteborg\Actions;

final readonly class KeepTrips implements Action
{
    /** @var list<string> */
    public array $tripIds;

    /**
     * @param  array<int, string>  $tripIds  In any order. They are sorted so that equal choices compare as equal.
     */
    public function __construct(array $tripIds)
    {
        sort($tripIds, SORT_STRING);

        $this->tripIds = $tripIds;
    }
}
