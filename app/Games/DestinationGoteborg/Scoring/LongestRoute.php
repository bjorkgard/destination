<?php

namespace App\Games\DestinationGoteborg\Scoring;

use App\Games\DestinationGoteborg\Map\Route;

final readonly class LongestRoute
{
    /**
     * @param  list<string>  $routeIds  In travel order.
     */
    private function __construct(
        public int $length = 0,
        public array $routeIds = [],
    ) {}

    /**
     * Find the longest path that uses each route at most once. It may visit a station more than once.
     *
     * @param  list<Route>  $routes
     */
    public static function for(array $routes): self
    {
        $routesAt = [];

        foreach ($routes as $route) {
            $routesAt[$route->from][] = $route;
            $routesAt[$route->to][] = $route;
        }

        $longest = new self;

        foreach (array_keys($routesAt) as $stationId) {
            $longest = self::extend(new self, (string) $stationId, $routesAt, $longest);
        }

        return $longest;
    }

    /**
     * @param  array<string, list<Route>>  $routesAt
     */
    private static function extend(self $path, string $stationId, array $routesAt, self $longest): self
    {
        foreach ($routesAt[$stationId] as $route) {
            if (! in_array($route->id, $path->routeIds, true)) {
                $longer = new self($path->length + $route->length, [...$path->routeIds, $route->id]);
                $longest = self::extend($longer, $route->otherEnd($stationId), $routesAt, $longest);
            }
        }

        return $path->beats($longest) ? $path : $longest;
    }

    private function beats(self $other): bool
    {
        if ($this->length !== $other->length) {
            return $this->length > $other->length;
        }

        // Equal lengths: the smaller route ID list wins, so the result never depends on input order.
        return strcmp(implode("\0", $this->routeIds), implode("\0", $other->routeIds)) < 0;
    }
}
