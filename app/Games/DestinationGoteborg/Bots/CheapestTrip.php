<?php

namespace App\Games\DestinationGoteborg\Bots;

use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\SeatView;

/**
 * Keeps one drawn trip for a person who ran out of time.
 */
final class CheapestTrip
{
    /**
     * Choose the trip that the seat can complete with the fewest cars, or the one with the fewest points to lose when it
     * can complete none.
     */
    public static function choose(SeatView $view): KeepTrips
    {
        $network = Network::for($view);
        $lengths = array_map(fn (Route $route) => $route->length, $network->open);
        $ranks = [];

        foreach ($view->offeredTrips as $tripId) {
            $trip = $view->map->trip($tripId);
            $path = $network->cheapestPath($trip, $lengths);
            $cars = $path === null ? PHP_INT_MAX : array_sum(array_column($path, 'length'));

            $ranks[$tripId] = $cars <= $view->seats[$view->seat]['carsLeft'] ? [0, $cars] : [1, $trip->points];
        }

        asort($ranks);

        return new KeepTrips(array_slice(array_keys($ranks), 0, 1));
    }
}
