<?php

namespace App\Game\Bots;

use App\Game\Actions\Action;
use App\Game\Actions\ClaimRoute;
use App\Game\Actions\DrawBlind;
use App\Game\Actions\DrawFaceUp;
use App\Game\Map\Route;
use App\Game\SeatView;
use App\Game\VehicleType;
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
