<?php

namespace App\Games\DestinationGoteborg\Scoring;

use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Map\Trip;

final class TripCompletion
{
    /**
     * @param  list<Route>  $routes  The routes that one seat has claimed.
     */
    public static function isComplete(Trip $trip, array $routes): bool
    {
        return in_array($trip->to, GameMap::reachableFrom($trip->from, $routes), true);
    }
}
