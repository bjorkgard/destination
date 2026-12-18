<?php

namespace App\Games\DestinationGoteborg\Scoring;

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Rules;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\State\SeatState;
use App\Games\DestinationGoteborg\VehicleType;

final class FinalScore
{
    /**
     * @return list<SeatResult> In seat order.
     */
    public static function for(GameMap $map, GameState $state): array
    {
        $routes = array_map(fn (SeatState $seat) => array_map(
            fn (ClaimRoute $claim) => $map->route($claim->routeId),
            $seat->claims,
        ), $state->seats);
        $longestRoutes = array_map(LongestRoute::for(...), $routes);
        $longestLength = max(0, ...array_map(fn (LongestRoute $longest) => $longest->length, $longestRoutes));

        $completed = [];
        $missed = [];
        $ranks = [];

        foreach ($state->seats as $seat => $seatState) {
            $score = $seatState->score;
            $completed[$seat] = [];
            $missed[$seat] = [];

            foreach ($seatState->trips as $tripId) {
                $trip = $map->trip($tripId);

                if (TripCompletion::isComplete($trip, $routes[$seat])) {
                    $completed[$seat][] = $tripId;
                    $score += $trip->points;
                } else {
                    $missed[$seat][] = $tripId;
                    $score -= $trip->points;
                }
            }

            if ($longestLength > 0 && $longestRoutes[$seat]->length === $longestLength) {
                $score += Rules::LONGEST_ROUTE_BONUS;
            }

            // Compared from left to right: score, then completed trips, then longest route.
            $ranks[$seat] = [$score, count($completed[$seat]), $longestRoutes[$seat]->length];
        }

        return array_map(fn (int $seat) => new SeatResult(
            seat: $seat,
            score: $ranks[$seat][0],
            placement: 1 + count(array_filter($ranks, fn (array $rank) => $rank > $ranks[$seat])),
            completedTripIds: $completed[$seat],
            missedTripIds: $missed[$seat],
            longestRoute: $longestRoutes[$seat],
            carsByType: self::carsByType($map, $state->seats[$seat]),
            routeIds: array_map(fn (Route $route) => $route->id, $routes[$seat]),
        ), array_keys($state->seats));
    }

    /**
     * @return array<int|string, int>
     */
    private static function carsByType(GameMap $map, SeatState $seat): array
    {
        $cars = [];

        foreach ($seat->claims as $claim) {
            $paidBy = [VehicleType::Taxi->value => $claim->taxis];

            if ($claim->type !== null) {
                $paidBy[$claim->type->value] = $map->route($claim->routeId)->length - $claim->taxis;
            }

            foreach ($paidBy as $type => $count) {
                $cars[$type] = ($cars[$type] ?? 0) + $count;
            }
        }

        return array_filter($cars);
    }
}
