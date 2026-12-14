<?php

namespace App\Game\Scoring;

use App\Game\Map\GameMap;
use App\Game\Map\Route;
use App\Game\Map\Trip;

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
