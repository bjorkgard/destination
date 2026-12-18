<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Scoring\LongestRoute;
use App\Models\GameEvent;
use App\Models\GameSeat;

/**
 * @phpstan-type Flight array{
 *     mapVersion: int,
 *     length: int,
 *     routes: list<array{id: string, from: string, to: string, type: string|null}>,
 * }
 */
final readonly class PlanFlight
{
    public function __construct(private GameMap $map) {}

    /**
     * Get the flight of a seat: its longest route as the engine finds it from the routes that the event log says the seat
     * claimed, in travel order. Of routes that tie, the engine's own choice. Null before the end and without a route.
     *
     * @return Flight|null
     */
    public function handle(GameSeat $seat): ?array
    {
        if ($seat->game->status !== GameStatus::Finished) {
            return null;
        }

        $claimed = array_values($seat->game->events()
            ->where('type', 'route_claimed')
            ->orderBy('sequence')
            ->get()
            ->filter(fn (GameEvent $event) => $event->public['seat'] === $seat->seat)
            ->map(fn (GameEvent $event) => $this->map->route($event->public['routeId']))
            ->all());
        $longest = LongestRoute::for($claimed);

        if ($longest->length === 0) {
            return null;
        }

        return [
            'mapVersion' => $seat->game->map_version,
            'length' => $longest->length,
            'routes' => array_map(function (string $id) {
                $route = $this->map->route($id);

                return ['id' => $route->id, 'from' => $route->from, 'to' => $route->to, 'type' => $route->type?->value];
            }, $longest->routeIds),
        ];
    }
}
