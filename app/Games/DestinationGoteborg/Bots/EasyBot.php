<?php

namespace App\Games\DestinationGoteborg\Bots;

use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\DrawFaceUp;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\VehicleType;
use Random\Randomizer;

/**
 * Picks at random among the actions that help an open trip, or among all legal actions when none does.
 */
final readonly class EasyBot implements Bot
{
    public function choose(SeatView $view, array $legalActions, Randomizer $random): Action
    {
        $wanted = $this->routesForOpenTrips($view);

        $useful = array_filter($legalActions, fn (Action $action) => match (true) {
            $action instanceof ClaimRoute => isset($wanted[$action->routeId]),
            $action instanceof DrawFaceUp => array_any($wanted, fn (Route $route) => $view->faceUp[$action->index] === VehicleType::Taxi
                || in_array($route->type, [null, $view->faceUp[$action->index]], true)),
            $action instanceof DrawBlind => $wanted !== [],
            default => false,
        });

        $choices = array_values($useful === [] ? $legalActions : $useful);

        return $choices[$random->getInt(0, count($choices) - 1)];
    }

    /**
     * @return array<string, Route>
     */
    private function routesForOpenTrips(SeatView $view): array
    {
        $network = Network::for($view);
        $lengths = array_map(fn (Route $route) => $route->length, $network->open);
        $routes = [];

        foreach ($view->trips as $tripId) {
            $routes += $network->cheapestPath($view->map->trip($tripId), $lengths) ?? [];
        }

        return $routes;
    }
}
