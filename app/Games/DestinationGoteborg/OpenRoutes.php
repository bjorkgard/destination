<?php

namespace App\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;

/**
 * The one rule for which routes a seat may still claim. Whether its cards can pay is another matter.
 */
final class OpenRoutes
{
    /**
     * @param  list<list<ClaimRoute>>  $claims  By seat.
     * @return array<string, Route> By ID, in the order of the map.
     */
    public static function for(GameMap $map, array $claims, int $seat, int $carsLeft): array
    {
        $owners = [];

        foreach ($claims as $owner => $ownedClaims) {
            foreach ($ownedClaims as $claim) {
                $owners[$claim->routeId] = $owner;
            }
        }

        $open = [];

        foreach ($map->playableRoutes() as $route) {
            $partnerOwner = $route->parallel === null ? null : $owners[$route->parallel] ?? null;
            $isClosed = $partnerOwner !== null
                && ($partnerOwner === $seat || count($claims) <= Rules::CLOSED_PARALLEL_SEATS);

            if (! isset($owners[$route->id]) && ! $isClosed && $route->length <= $carsLeft) {
                $open[$route->id] = $route;
            }
        }

        return $open;
    }
}
