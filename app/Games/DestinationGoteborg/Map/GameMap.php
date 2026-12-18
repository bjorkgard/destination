<?php

namespace App\Games\DestinationGoteborg\Map;

use App\Games\DestinationGoteborg\Rules;
use App\Games\DestinationGoteborg\VehicleType;
use InvalidArgumentException;
use JsonException;
use TypeError;

final readonly class GameMap
{
    private const array FIELDS = [
        'stations' => ['id', 'name', 'lat', 'lon', 'x', 'y'],
        'routes' => ['id', 'from', 'to', 'length', 'type', 'parallel', 'retired'],
        'trips' => ['id', 'from', 'to', 'points'],
    ];

    /**
     * @param  array<string, Station>  $stations
     * @param  array<string, Route>  $routes
     * @param  array<string, Trip>  $trips
     */
    private function __construct(
        public int $version,
        public array $stations,
        public array $routes,
        public array $trips,
    ) {}

    /**
     * @throws InvalidArgumentException
     */
    public static function fromFile(string $path): self
    {
        $json = is_file($path) ? file_get_contents($path) : false;

        if ($json === false) {
            throw new InvalidArgumentException("The map file {$path} cannot be read.");
        }

        try {
            return self::fromArray(json_decode($json, true, flags: JSON_THROW_ON_ERROR));
        } catch (JsonException|TypeError $exception) {
            throw new InvalidArgumentException("The map file {$path} is not a valid map.", previous: $exception);
        }
    }

    /**
     * @param  array<string, mixed>  $data
     *
     * @throws InvalidArgumentException|TypeError
     */
    public static function fromArray(array $data): self
    {
        $map = new self(
            $data['version'] ?? throw new InvalidArgumentException('The map has no version.'),
            array_map(fn (array $station) => new Station(
                $station['id'],
                $station['name'],
                $station['lat'],
                $station['lon'],
                $station['x'],
                $station['y'],
            ), self::records($data, 'stations')),
            array_map(fn (array $route) => new Route(
                $route['id'],
                $route['from'],
                $route['to'],
                $route['length'],
                self::routeType($route['id'], $route['type']),
                $route['parallel'],
                $route['retired'],
            ), self::records($data, 'routes')),
            array_map(fn (array $trip) => new Trip(
                $trip['id'],
                $trip['from'],
                $trip['to'],
                $trip['points'],
            ), self::records($data, 'trips')),
        );

        $map->validate();

        return $map;
    }

    public function station(string $id): Station
    {
        return $this->stations[$id] ?? throw new InvalidArgumentException("Unknown station \"{$id}\".");
    }

    /**
     * Finds retired routes too, because finished games still refer to them.
     */
    public function route(string $id): Route
    {
        return $this->routes[$id] ?? throw new InvalidArgumentException("Unknown route \"{$id}\".");
    }

    public function trip(string $id): Trip
    {
        return $this->trips[$id] ?? throw new InvalidArgumentException("Unknown trip \"{$id}\".");
    }

    /**
     * @return list<Route>
     */
    public function playableRoutes(): array
    {
        return array_values(array_filter($this->routes, fn (Route $route) => ! $route->retired));
    }

    /**
     * Get the IDs of every station that the given routes connect to a station, including itself.
     *
     * @param  list<Route>  $routes
     * @return list<string>
     */
    public static function reachableFrom(string $stationId, array $routes): array
    {
        $reached = [$stationId];

        for ($next = 0; $next < count($reached); $next++) {
            foreach ($routes as $route) {
                if ($route->from !== $reached[$next] && $route->to !== $reached[$next]) {
                    continue;
                }

                $neighbour = $route->otherEnd($reached[$next]);

                if (! in_array($neighbour, $reached, true)) {
                    $reached[] = $neighbour;
                }
            }
        }

        return $reached;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, array<string, mixed>>
     */
    private static function records(array $data, string $section): array
    {
        $records = [];

        foreach ($data[$section] ?? [] as $index => $record) {
            foreach (self::FIELDS[$section] as $field) {
                if (! array_key_exists($field, $record)) {
                    throw new InvalidArgumentException("Record {$index} in {$section} has no \"{$field}\".");
                }
            }

            if (! is_string($record['id']) || ! preg_match('/^[a-z][a-z0-9-]*$/', $record['id'])) {
                throw new InvalidArgumentException("The ID \"{$record['id']}\" in {$section} is invalid.");
            }

            if (isset($records[$record['id']])) {
                throw new InvalidArgumentException("Duplicate ID \"{$record['id']}\" in {$section}.");
            }

            $records[$record['id']] = $record;
        }

        if ($records === []) {
            throw new InvalidArgumentException("The map has no {$section}.");
        }

        return $records;
    }

    private static function routeType(string $routeId, ?string $value): ?VehicleType
    {
        if ($value === null) {
            return null;
        }

        $type = VehicleType::tryFrom($value);

        if ($type === null || $type === VehicleType::Taxi) {
            throw new InvalidArgumentException("Route \"{$routeId}\" has the invalid type \"{$value}\".");
        }

        return $type;
    }

    private function validate(): void
    {
        foreach ([...array_values($this->routes), ...array_values($this->trips)] as $connection) {
            foreach ([$connection->from, $connection->to] as $stationId) {
                if (! isset($this->stations[$stationId])) {
                    throw new InvalidArgumentException("\"{$connection->id}\" has the unknown station \"{$stationId}\".");
                }
            }
        }

        foreach ($this->routes as $route) {
            $this->validateRoute($route);
        }

        $reached = self::reachableFrom(array_values($this->stations)[0]->id, $this->playableRoutes());

        foreach ($this->stations as $station) {
            if (! in_array($station->id, $reached, true)) {
                throw new InvalidArgumentException("Station \"{$station->id}\" cannot be reached.");
            }
        }
    }

    private function validateRoute(Route $route): void
    {
        if (! isset(Rules::ROUTE_POINTS[$route->length])) {
            throw new InvalidArgumentException("Route \"{$route->id}\" must have a length from 1 to 6.");
        }

        if ($route->parallel === null) {
            return;
        }

        $partner = $this->routes[$route->parallel] ?? null;

        if ($partner === null || $partner === $route || $partner->parallel !== $route->id) {
            throw new InvalidArgumentException("Route \"{$route->id}\" has a one-sided parallel partner.");
        }

        if (array_diff([$route->from, $route->to], [$partner->from, $partner->to]) !== []) {
            throw new InvalidArgumentException("Route \"{$route->id}\" and its parallel partner have different end stations.");
        }
    }
}
