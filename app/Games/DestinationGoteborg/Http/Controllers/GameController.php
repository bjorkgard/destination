<?php

namespace App\Games\DestinationGoteborg\Http\Controllers;

use App\Games\DestinationGoteborg\Actions\CreateSoloGame;
use App\Games\DestinationGoteborg\Http\Requests\StoreGameRequest;
use App\Games\DestinationGoteborg\Http\Resources\GameResource;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Rules;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

class GameController extends Controller
{
    /**
     * Show the page where a game is started.
     */
    public function create(): Response
    {
        return Inertia::render('destination-goteborg/pages/games/create');
    }

    /**
     * Start a game for this guest against bots.
     */
    public function store(StoreGameRequest $request, CreateSoloGame $createSoloGame): RedirectResponse
    {
        return to_route('destination-goteborg.matches.show', $createSoloGame->handle($request->bots(), IdentifyGuest::hash($request), $request->user()));
    }

    /**
     * Show the game with the map and the rules, which the responses to actions leave out.
     */
    public function show(Game $game, GameMap $map): Response
    {
        return Inertia::render('destination-goteborg/pages/games/show', [
            'game' => GameResource::make($game),
            'map' => [
                'stations' => array_values($map->stations),
                'routes' => $map->playableRoutes(),
                'trips' => array_values($map->trips),
            ],
            'rules' => [
                'routePoints' => Rules::ROUTE_POINTS,
                'closedParallelSeats' => Rules::CLOSED_PARALLEL_SEATS,
                'longestRouteBonus' => Rules::LONGEST_ROUTE_BONUS,
                'lastRoundCars' => Rules::LAST_ROUND_CARS,
            ],
        ]);
    }
}
