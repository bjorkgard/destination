<?php

use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Map\Station;
use App\Games\DestinationGoteborg\Map\Trip;
use App\Games\DestinationGoteborg\VehicleType;

beforeEach(function () {
    $this->map = GameMap::fromFile(__DIR__.'/../../../../resources/maps/goteborg.json');
});

it('has a playable size', function () {
    $routes = $this->map->playableRoutes();
    $parallelRoutes = array_filter($routes, fn (Route $route) => $route->parallel !== null);

    expect(count($this->map->stations))->toBeBetween(30, 36)
        ->and(count($routes))->toBeBetween(75, 90)
        ->and(count($parallelRoutes) / 2)->toBeBetween(12, 18)
        ->and(count($this->map->trips))->toBeBetween(36, 40)
        ->and(array_sum(array_column($routes, 'length')))->toBeGreaterThanOrEqual(260);
});

it('has 6 to 10 routes of each vehicle type', function (VehicleType $type) {
    $routes = array_filter($this->map->playableRoutes(), fn (Route $route) => $route->type === $type);

    expect(count($routes))->toBeBetween(6, 10);
})->with(array_filter(VehicleType::cases(), fn (VehicleType $type) => $type !== VehicleType::Taxi));

it('has 12 to 20 grey routes', function () {
    $routes = array_filter($this->map->playableRoutes(), fn (Route $route) => $route->type === null);

    expect(count($routes))->toBeBetween(12, 20);
});

it('gives parallel routes the same length and different types', function () {
    foreach (array_filter($this->map->routes, fn (Route $route) => $route->parallel !== null) as $route) {
        $partner = $this->map->route($route->parallel);

        expect($partner->length)->toBe($route->length, $route->id)
            ->and($partner->retired)->toBe($route->retired, $route->id)
            ->and($route->type === null || $partner->type !== $route->type)->toBeTrue($route->id);
    }
});

it('joins the same two stations twice only as a parallel pair', function () {
    $routesByEnds = [];

    foreach ($this->map->playableRoutes() as $route) {
        $ends = [$route->from, $route->to];
        sort($ends);
        $routesByEnds[implode(' ', $ends)][] = $route;
    }

    foreach ($routesByEnds as $ends => $routes) {
        expect(count($routes))->toBe($routes[0]->parallel === null ? 1 : 2, $ends);
    }
});

it('joins only landings with ferry routes', function () {
    $landings = ['aspero', 'kopstadso', 'saltholmen', 'klippan', 'eriksberg', 'lindholmen', 'lundbystrand', 'stenpiren'];

    foreach ($this->map->playableRoutes() as $route) {
        if ($route->type === VehicleType::Ferry) {
            expect($landings)->toContain($route->from, $route->to);
        }
    }
});

it('keeps every route length within one band of the straight-line distance', function () {
    $kilometres = function (Station $from, Station $to): float {
        $latitude = deg2rad($to->lat - $from->lat);
        $longitude = deg2rad($to->lon - $from->lon) * cos(deg2rad(($from->lat + $to->lat) / 2));

        return 6371 * hypot($latitude, $longitude);
    };

    foreach ($this->map->playableRoutes() as $route) {
        $distance = $kilometres($this->map->station($route->from), $this->map->station($route->to));
        $band = 1 + count(array_filter([0.9, 1.6, 2.4, 3.3, 4.5], fn (float $limit) => $distance >= $limit));

        expect(abs($route->length - $band))->toBeLessThanOrEqual(1, $route->id);
    }
});

it('joins stations that are not neighbours with every trip', function () {
    foreach ($this->map->trips as $trip) {
        $direct = array_filter(
            $this->map->playableRoutes(),
            fn (Route $route) => in_array($trip->from, [$route->from, $route->to], true)
                && in_array($trip->to, [$route->from, $route->to], true),
        );

        expect($trip->from)->not->toBe($trip->to, $trip->id)
            ->and($direct)->toBeEmpty($trip->id);
    }
});

it('gives every trip the length of its shortest path as points', function () {
    $distances = [];

    foreach ($this->map->stations as $from) {
        foreach ($this->map->stations as $to) {
            $distances[$from->id][$to->id] = $from === $to ? 0 : PHP_INT_MAX >> 1;
        }
    }

    foreach ($this->map->playableRoutes() as $route) {
        $distances[$route->from][$route->to] = $distances[$route->to][$route->from] = $route->length;
    }

    foreach (array_keys($distances) as $via) {
        foreach (array_keys($distances) as $from) {
            foreach (array_keys($distances) as $to) {
                $distances[$from][$to] = min($distances[$from][$to], $distances[$from][$via] + $distances[$via][$to]);
            }
        }
    }

    foreach ($this->map->trips as $trip) {
        expect($trip->points)->toBe($distances[$trip->from][$trip->to], $trip->id);
    }
});

it('has short, medium and long trips and no trip twice', function () {
    $points = array_column($this->map->trips, 'points');
    $ends = array_map(function (Trip $trip) {
        $stationIds = [$trip->from, $trip->to];
        sort($stationIds);

        return implode(' ', $stationIds);
    }, $this->map->trips);

    expect(count(array_filter($points, fn (int $value) => $value <= 8)))->toBeGreaterThanOrEqual(8)
        ->and(count(array_filter($points, fn (int $value) => $value > 8 && $value < 15)))->toBeGreaterThanOrEqual(8)
        ->and(count(array_filter($points, fn (int $value) => $value >= 15)))->toBeGreaterThanOrEqual(8)
        ->and(array_unique($ends))->toHaveCount(count($ends));
});

it('connects every station to at least two others', function () {
    foreach ($this->map->stations as $station) {
        $neighbours = [];

        foreach ($this->map->playableRoutes() as $route) {
            if (in_array($station->id, [$route->from, $route->to], true)) {
                $neighbours[$route->otherEnd($station->id)] = true;
            }
        }

        expect(count($neighbours))->toBeGreaterThanOrEqual(2, $station->id);
    }
});

it('can reach every station from every other', function () {
    $reached = GameMap::reachableFrom('brunnsparken', $this->map->playableRoutes());

    expect($reached)->toHaveCount(count($this->map->stations));
});

it('keeps stations on the board and at least 28 units apart', function () {
    $stations = array_values($this->map->stations);

    foreach ($stations as $index => $station) {
        expect($station->x)->toBeBetween(0, 1200, $station->id)
            ->and($station->y)->toBeBetween(0, 800, $station->id);

        foreach (array_slice($stations, $index + 1) as $other) {
            expect(hypot($station->x - $other->x, $station->y - $other->y))
                ->toBeGreaterThanOrEqual(28, "{$station->id} {$other->id}");
        }
    }
});

it('places stations on the board in their real compass order', function () {
    $halfKilometreNorth = 0.5 / 111;
    $halfKilometreEast = 0.5 / 59.5;

    foreach ($this->map->stations as $station) {
        foreach ($this->map->stations as $other) {
            if ($station->lat - $other->lat > $halfKilometreNorth) {
                expect($station->y)->toBeLessThan($other->y, "{$station->id} is north of {$other->id}");
            }

            if ($station->lon - $other->lon > $halfKilometreEast) {
                expect($station->x)->toBeGreaterThan($other->x, "{$station->id} is east of {$other->id}");
            }
        }
    }
});

it('has no routes that cross or overlap on the board', function () {
    $side = fn (Station $from, Station $to, Station $point): int => ($to->x - $from->x) * ($point->y - $from->y)
        <=> ($to->y - $from->y) * ($point->x - $from->x);
    $routes = $this->map->playableRoutes();
    $crossings = [];

    foreach ($routes as $index => $route) {
        [$from, $to] = [$this->map->station($route->from), $this->map->station($route->to)];

        foreach (array_slice($routes, $index + 1) as $other) {
            [$otherFrom, $otherTo] = [$this->map->station($other->from), $this->map->station($other->to)];
            $shared = array_values(array_intersect([$route->from, $route->to], [$other->from, $other->to]));

            if (count($shared) === 2) {
                continue;
            }

            if ($shared !== []) {
                // Routes from the same station overlap when they leave it in the same direction.
                $hub = $this->map->station($shared[0]);
                $end = $this->map->station($route->otherEnd($hub->id));
                $otherEnd = $this->map->station($other->otherEnd($hub->id));
                $meets = $side($hub, $end, $otherEnd) === 0
                    && ($end->x - $hub->x) * ($otherEnd->x - $hub->x) + ($end->y - $hub->y) * ($otherEnd->y - $hub->y) > 0;
            } else {
                $meets = $side($from, $to, $otherFrom) * $side($from, $to, $otherTo) <= 0
                    && $side($otherFrom, $otherTo, $from) * $side($otherFrom, $otherTo, $to) <= 0;
            }

            if ($meets) {
                $crossings[] = "{$route->id} and {$other->id}";
            }
        }
    }

    expect($crossings)->toBe([]);
});
