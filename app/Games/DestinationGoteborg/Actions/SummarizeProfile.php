<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Map\Station;
use App\Games\DestinationGoteborg\VehicleType;
use App\Models\GameSeat;
use Illuminate\Support\Collection;

/**
 * @phpstan-import-type Flight from PlanFlight
 *
 * @phpstan-type Split array{
 *     games: int,
 *     tripsCompleted: int,
 *     tripsMissed: int,
 *     longestRoute: int,
 *     favouriteType: array{type: string, cars: int}|null,
 * }
 */
final readonly class SummarizeProfile
{
    public function __construct(private PlanFlight $planFlight, private GameMap $map) {}

    /**
     * Sum up the trips, routes and vehicles of a player's finished games. Games with another person who sat in them at
     * the start count apart from games against bots only. The claims, by route ID, and the flight are of all games.
     *
     * @param  Collection<int, GameSeat>  $seats  Oldest first, each with `people`.
     * @return array{
     *     people: Split,
     *     bots: Split,
     *     claims: array<string, int>,
     *     flight: Flight|null,
     *     map: array{stations: list<array<string, mixed>>, routes: list<array<string, mixed>>},
     * }
     */
    public function handle(Collection $seats): array
    {
        [$withPeople, $againstBots] = $seats->partition(fn (GameSeat $seat) => $seat->getAttribute('people') > 0);
        $latestRouteSeat = $seats->last(fn (GameSeat $seat) => $seat->longest_route > 0);

        return [
            'people' => $this->split($withPeople),
            'bots' => $this->split($againstBots),
            // Claims of routes that the map no longer has cannot be drawn.
            'claims' => array_intersect_key(
                $seats->flatMap(fn (GameSeat $seat) => $seat->claimed_routes ?? [])->countBy()->all(),
                $this->map->routes,
            ),
            'flight' => $latestRouteSeat === null ? null : $this->planFlight->handle($latestRouteSeat),
            'map' => [
                'stations' => array_map(fn (Station $station) => (array) $station, array_values($this->map->stations)),
                'routes' => array_map(fn (Route $route) => [...(array) $route, 'type' => $route->type?->value], array_values($this->map->routes)),
            ],
        ];
    }

    /**
     * @param  Collection<int, GameSeat>  $seats
     * @return Split
     */
    private function split(Collection $seats): array
    {
        $cars = [];

        foreach ($seats as $seat) {
            foreach ($seat->cars_by_type ?? [] as $type => $count) {
                $cars[$type] = ($cars[$type] ?? 0) + $count;
            }
        }

        // Route types only, so taxis are left out. A tie goes to the type that comes first.
        $favourite = null;

        foreach (VehicleType::routeTypes() as $type) {
            if (($cars[$type->value] ?? 0) > ($favourite['cars'] ?? 0)) {
                $favourite = ['type' => $type->value, 'cars' => $cars[$type->value]];
            }
        }

        return [
            'games' => $seats->count(),
            'tripsCompleted' => (int) $seats->sum('trips_completed'),
            'tripsMissed' => (int) $seats->sum('trips_missed'),
            'longestRoute' => (int) $seats->max('longest_route'),
            'favouriteType' => $favourite,
        ];
    }
}
