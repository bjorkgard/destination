<?php

namespace App\Games\DestinationGoteborg\Bots;

use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Map\Trip;
use App\Games\DestinationGoteborg\OpenRoutes;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\VehicleType;

/**
 * The routes that one seat has and can still claim, with the cards it holds.
 */
final readonly class Network
{
    /**
     * @param  array<string, Route>  $open  Routes the seat can still claim, by ID.
     * @param  array<string, list<Route>>  $routesAt  The seat's own routes and the open ones, by station ID.
     * @param  array<int|string, int>  $held  Number of cards by the value of the vehicle type.
     */
    private function __construct(
        public array $open,
        private array $routesAt,
        private array $held,
    ) {}

    public static function for(SeatView $view): self
    {
        $own = array_column($view->seats[$view->seat]['claims'], null, 'routeId');
        $open = OpenRoutes::for(
            $view->map,
            array_column($view->seats, 'claims'),
            $view->seat,
            $view->seats[$view->seat]['carsLeft'],
        );
        $routesAt = [];

        foreach ($view->map->routes as $route) {
            if (isset($open[$route->id]) || isset($own[$route->id])) {
                $routesAt[$route->from][] = $route;
                $routesAt[$route->to][] = $route;
            }
        }

        return new self($open, $routesAt, array_count_values(array_column($view->cards, 'value')));
    }

    public function held(VehicleType $type): int
    {
        return $this->held[$type->value] ?? 0;
    }

    /**
     * Count the cards that the seat must still draw before it can pay for the route.
     */
    public function cardsMissing(Route $route): int
    {
        $types = $route->type === null ? VehicleType::routeTypes() : [$route->type];
        $mostHeld = max(0, ...array_map($this->held(...), $types));

        return max(0, $route->length - $mostHeld - $this->held(VehicleType::Taxi));
    }

    /**
     * Find the open routes on the cheapest path for a trip. The seat's own routes cost nothing.
     *
     * @param  array<string, int>  $costs  Cost of every open route by ID.
     * @return array<string, Route>|null By ID. Empty when the trip is complete, null when it cannot be completed.
     */
    public function cheapestPath(Trip $trip, array $costs): ?array
    {
        $costTo = [$trip->from => 0];
        $arrivedBy = [];
        $visited = [];

        while ($costTo !== []) {
            $cost = min($costTo);
            $stationId = (string) array_search($cost, $costTo, true);

            if ($stationId === $trip->to) {
                return $this->openRoutesBackFrom($stationId, $arrivedBy);
            }

            unset($costTo[$stationId]);
            $visited[$stationId] = true;

            foreach ($this->routesAt[$stationId] ?? [] as $route) {
                $neighbour = $route->otherEnd($stationId);
                $neighbourCost = $cost + ($costs[$route->id] ?? 0);

                if (! isset($visited[$neighbour]) && $neighbourCost < ($costTo[$neighbour] ?? PHP_INT_MAX)) {
                    $costTo[$neighbour] = $neighbourCost;
                    $arrivedBy[$neighbour] = $route;
                }
            }
        }

        return null;
    }

    /**
     * @param  array<string, Route>  $arrivedBy  The route that the cheapest path takes into each station.
     * @return array<string, Route>
     */
    private function openRoutesBackFrom(string $stationId, array $arrivedBy): array
    {
        $routes = [];

        while (isset($arrivedBy[$stationId])) {
            $route = $arrivedBy[$stationId];
            $stationId = $route->otherEnd($stationId);

            if (isset($this->open[$route->id])) {
                $routes[$route->id] = $route;
            }
        }

        return $routes;
    }
}
