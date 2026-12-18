<?php

namespace App\Games\DestinationGoteborg\Bots;

use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\DrawFaceUp;
use App\Games\DestinationGoteborg\Actions\DrawTrips;
use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Rules;
use App\Games\DestinationGoteborg\Scoring\TripCompletion;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\VehicleType;
use Random\Randomizer;

/**
 * Plans the cheapest routes for its trips and works towards them. With its trips done, it goes for new trips or points.
 */
final readonly class NormalBot implements Bot
{
    /** Every seat must have this many cars left before the bot draws trips, or the game may end too soon. */
    private const int CARS_FOR_NEW_TRIPS = 15;

    /** Share of its cars that the bot plans new trips for. The rest is for detours. */
    private const float CARS_FOR_PLAN = 0.75;

    /** A completed trip adds its points and a missed one subtracts them, so the difference is twice its points. */
    private const int TRIP_SWING = 2;

    /** A claim takes a whole turn. */
    private const int TURNS_PER_CLAIM = 1;

    public function choose(SeatView $view, array $legalActions, Randomizer $random): Action
    {
        $network = Network::for($view);
        $keepTrips = $this->only(KeepTrips::class, $legalActions);

        if ($keepTrips !== []) {
            return $this->tripsToKeep($view, $network, $keepTrips);
        }

        $plan = TripPlan::for($view->map, $network, $view->trips, $view->seats[$view->seat]['carsLeft']);
        $claims = $this->only(ClaimRoute::class, $legalActions);
        $completesTrip = $this->claimThatCompletesTrip($view, $network, $plan, $claims);

        if ($completesTrip !== null) {
            return $completesTrip;
        }

        $mostPoints = $this->best($claims, fn (ClaimRoute $claim) => [
            Rules::ROUTE_POINTS[$view->map->route($claim->routeId)->length],
            -$claim->taxis,
        ]);

        // Once the last round has started, every seat has one turn left.
        if ($view->turnsLeft !== null && $mostPoints !== null) {
            return $mostPoints;
        }

        $drawTrips = $this->only(DrawTrips::class, $legalActions)[0] ?? null;

        $hasTimeForTrips = array_all($view->seats, fn (array $public) => $public['carsLeft'] >= self::CARS_FOR_NEW_TRIPS);

        if ($plan->routes === [] && $drawTrips !== null && $hasTimeForTrips) {
            return $drawTrips;
        }

        $targets = $plan->routes === [] ? $this->routeForPoints($network) : $plan->routes;

        return $this->claimFor($view, $network, $targets, $claims)
            ?? $this->drawFor($view, $network, $targets, $legalActions)
            ?? $mostPoints
            ?? $legalActions[0];
    }

    /**
     * Prefer trips that earn more points than the cars they take, which are trips that share routes.
     *
     * @param  non-empty-list<KeepTrips>  $choices
     */
    private function tripsToKeep(SeatView $view, Network $network, array $choices): KeepTrips
    {
        $cars = (int) ($view->seats[$view->seat]['carsLeft'] * self::CARS_FOR_PLAN);

        return $this->best($choices, function (KeepTrips $choice) use ($view, $network, $cars) {
            $plan = TripPlan::for($view->map, $network, [...$view->trips, ...$choice->tripIds], $cars);
            $points = $this->tripPoints($view, $choice->tripIds)
                - self::TRIP_SWING * $this->tripPoints($view, array_intersect($choice->tripIds, $plan->lostTripIds));

            return [$points - $plan->carsNeeded(), $points];
        });
    }

    /**
     * Choose the claim of a last missing route with the best total: its points and the trips it completes, less the trips it makes impossible.
     *
     * @param  list<ClaimRoute>  $claims
     */
    private function claimThatCompletesTrip(SeatView $view, Network $network, TripPlan $plan, array $claims): ?ClaimRoute
    {
        $public = $view->seats[$view->seat];
        $own = array_map(fn (ClaimRoute $claim) => $view->map->route($claim->routeId), $public['claims']);
        $openTripIds = array_filter($view->trips, fn (string $tripId) => ! TripCompletion::isComplete($view->map->trip($tripId), $own));
        $totals = [];

        foreach (array_unique(array_column($claims, 'routeId')) as $routeId) {
            $route = $view->map->route($routeId);
            $completed = array_filter($openTripIds, fn (string $tripId) => TripCompletion::isComplete($view->map->trip($tripId), [...$own, $route]));

            if ($completed === []) {
                continue;
            }

            // After the last turn every other trip is missed, whatever the claim.
            $lost = $view->turnsLeft !== null
                ? []
                : TripPlan::for($view->map, $network, $view->trips, $public['carsLeft'], [$routeId => $route])->lostTripIds;

            $totals[$routeId] = Rules::ROUTE_POINTS[$route->length]
                + self::TRIP_SWING * ($this->tripPoints($view, $completed) - $this->tripPoints($view, $lost));
        }

        $completing = array_values(array_filter($claims, fn (ClaimRoute $claim) => isset($totals[$claim->routeId])));

        return $this->best($completing, fn (ClaimRoute $claim) => [
            $totals[$claim->routeId],
            -$claim->taxis,
            $this->cardsToSpare($network, $plan->routes, $claim),
        ]);
    }

    /**
     * @param  array<int, string>  $tripIds
     */
    private function tripPoints(SeatView $view, array $tripIds): int
    {
        return array_sum(array_map(fn (string $tripId) => $view->map->trip($tripId)->points, $tripIds));
    }

    /**
     * Find the open route with the most points for each turn it takes to draw its cards and claim it.
     *
     * @return array<string, Route> One route by ID, or none.
     */
    private function routeForPoints(Network $network): array
    {
        $route = $this->best(array_values($network->open), fn (Route $route) => [
            Rules::ROUTE_POINTS[$route->length] / (self::TURNS_PER_CLAIM + ceil($network->cardsMissing($route) / TripPlan::CARDS_PER_TURN)),
        ]);

        return $route === null ? [] : [$route->id => $route];
    }

    /**
     * Choose a contested route, then the longest one.
     *
     * @param  array<string, Route>  $targets
     * @param  list<ClaimRoute>  $claims
     */
    private function claimFor(SeatView $view, Network $network, array $targets, array $claims): ?ClaimRoute
    {
        $ready = array_filter($claims, fn (ClaimRoute $claim) => isset($targets[$claim->routeId]) && (
            $this->isContested($view, $network, $targets[$claim->routeId])
            || ! $this->spendsSavings($network, $targets, $claim)
        ));

        return $this->best(array_values($ready), fn (ClaimRoute $claim) => [
            (int) $this->isContested($view, $network, $targets[$claim->routeId]),
            $targets[$claim->routeId]->length,
            -$claim->taxis,
            $this->cardsToSpare($network, $targets, $claim),
        ]);
    }

    /**
     * Count the cards of the paying type that the other targets do not need.
     *
     * @param  array<string, Route>  $targets
     */
    private function cardsToSpare(Network $network, array $targets, ClaimRoute $claim): int
    {
        if ($claim->type === null) {
            return 0;
        }

        $needed = $this->cardsNeeded($network, array_diff_key($targets, [$claim->routeId => true]));

        return $network->held($claim->type) - ($needed[$claim->type->value] ?? 0);
    }

    /**
     * A route is contested when another seat has a route at one of its ends and no parallel route would stay open.
     */
    private function isContested(SeatView $view, Network $network, Route $route): bool
    {
        if (count($view->seats) > Rules::CLOSED_PARALLEL_SEATS && isset($network->open[$route->parallel ?? ''])) {
            return false;
        }

        foreach ($view->seats as $seat => $public) {
            foreach ($seat === $view->seat ? [] : $public['claims'] as $claim) {
                $claimed = $view->map->route($claim->routeId);

                if (array_intersect([$claimed->from, $claimed->to], [$route->from, $route->to]) !== []) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Tell whether a claim uses taxis or cards that a longer target needs.
     *
     * @param  array<string, Route>  $targets
     */
    private function spendsSavings(Network $network, array $targets, ClaimRoute $claim): bool
    {
        $length = $targets[$claim->routeId]->length;

        return array_any($targets, fn (Route $other) => $other->length > $length && (
            $claim->taxis > 0
            || ($claim->type === $other->type && $network->held($other->type) - $length < $other->length)
        ));
    }

    /**
     * Draw the card that brings a type closest to what the targets need. A useful taxi is better than blind cards.
     *
     * @param  array<string, Route>  $targets
     * @param  list<Action>  $legalActions
     */
    private function drawFor(SeatView $view, Network $network, array $targets, array $legalActions): ?Action
    {
        $missing = [];

        foreach ($this->cardsNeeded($network, $targets) as $type => $needed) {
            $missing[$type] = $needed - $network->held(VehicleType::from((string) $type));
        }

        $missing = array_filter($missing, fn (int $cards) => $cards > 0);
        $faceUp = $this->only(DrawFaceUp::class, $legalActions);
        $useful = array_values(array_filter($faceUp, fn (DrawFaceUp $draw) => isset($missing[$view->faceUp[$draw->index]->value])));
        $taxi = array_find($faceUp, fn (DrawFaceUp $draw) => $view->faceUp[$draw->index] === VehicleType::Taxi);

        return $this->best($useful, fn (DrawFaceUp $draw) => [-$missing[$view->faceUp[$draw->index]->value]])
            ?? ($missing === [] ? null : $taxi)
            ?? $this->only(DrawBlind::class, $legalActions)[0]
            ?? $faceUp[0]
            ?? null;
    }

    /**
     * Count the cards of each type that pay for all the routes. Each grey route gets the type with the most cards to spare.
     *
     * @param  array<string, Route>  $routes
     * @return array<int|string, int> By the value of the vehicle type.
     */
    private function cardsNeeded(Network $network, array $routes): array
    {
        $needed = [];

        foreach ($routes as $route) {
            if ($route->type !== null) {
                $needed[$route->type->value] = ($needed[$route->type->value] ?? 0) + $route->length;
            }
        }

        foreach ($routes as $route) {
            if ($route->type === null) {
                $type = $this->best(
                    array_values(VehicleType::routeTypes()),
                    fn (VehicleType $type) => [$network->held($type) - ($needed[$type->value] ?? 0)],
                );
                $needed[$type->value] = ($needed[$type->value] ?? 0) + $route->length;
            }
        }

        return $needed;
    }

    /**
     * @template T of Action
     *
     * @param  class-string<T>  $class
     * @param  list<Action>  $actions
     * @return list<T>
     */
    private function only(string $class, array $actions): array
    {
        return array_values(array_filter($actions, fn (Action $action) => $action instanceof $class));
    }

    /**
     * Get the item with the highest rank. Ranks are compared from left to right, and the first of equal items wins.
     *
     * @template T
     *
     * @param  list<T>  $items
     * @param  callable(T): list<int|float>  $rank
     * @return ($items is non-empty-list<T> ? T : null)
     */
    private function best(array $items, callable $rank): mixed
    {
        $best = null;
        $highest = null;

        foreach ($items as $item) {
            $itemRank = $rank($item);

            if ($highest === null || $itemRank > $highest) {
                $best = $item;
                $highest = $itemRank;
            }
        }

        return $best;
    }
}
