<?php

namespace App\Games\DestinationGoteborg\Bots;

use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Map\Trip;

/**
 * The open routes that one seat needs for its trips. Trips share routes where that is cheaper.
 */
final readonly class TripPlan
{
    /** A seat draws two cards in a turn, and a claim takes a whole turn. */
    public const int CARDS_PER_TURN = 2;

    /**
     * @param  array<string, Route>  $routes  By ID.
     * @param  list<string>  $lostTripIds  Trips that no open path fits in the cars that the trips with more points leave.
     */
    private function __construct(
        public array $routes,
        public array $lostTripIds,
    ) {}

    /**
     * @param  list<string>  $tripIds
     * @param  array<string, Route>  $routes  Open routes that the plan must contain, by ID.
     */
    public static function for(GameMap $map, Network $network, array $tripIds, int $cars, array $routes = []): self
    {
        $trips = array_map($map->trip(...), $tripIds);
        usort($trips, fn (Trip $a, Trip $b) => $b->points <=> $a->points);

        $planned = array_map(fn () => 0, $routes);
        $costs = [...array_map(fn (Route $route) => self::CARDS_PER_TURN + $network->cardsMissing($route), $network->open), ...$planned];
        $lengths = [...array_map(fn (Route $route) => $route->length, $network->open), ...$planned];
        $lostTripIds = [];

        foreach ($trips as $trip) {
            $path = $network->cheapestPath($trip, $costs);

            if ($path !== null && self::cars($routes + $path) > $cars) {
                $path = $network->cheapestPath($trip, $lengths);
            }

            if ($path === null || self::cars($routes + $path) > $cars) {
                $lostTripIds[] = $trip->id;

                continue;
            }

            $routes += $path;
            $planned = array_map(fn () => 0, $path);
            $costs = [...$costs, ...$planned];
            $lengths = [...$lengths, ...$planned];
        }

        return new self($routes, $lostTripIds);
    }

    public function carsNeeded(): int
    {
        return self::cars($this->routes);
    }

    /**
     * @param  array<string, Route>  $routes
     */
    private static function cars(array $routes): int
    {
        return array_sum(array_column($routes, 'length'));
    }
}
