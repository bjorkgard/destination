<?php

namespace App\Http\Controllers\Games;

use App\Actions\Games\StartGame;
use App\Game\Map\GameMap;
use App\Game\Rules;
use App\Http\Controllers\Controller;
use App\Http\Requests\Games\StoreGameRequest;
use App\Http\Resources\GameResource;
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
        return Inertia::render('games/create');
    }

    /**
     * Start a game and remember in the session who started it.
     */
    public function store(StoreGameRequest $request, StartGame $startGame): RedirectResponse
    {
        $game = $startGame->handle($request->bots());

        $request->session()->push('games', $game->id);

        return to_route('games.show', $game);
    }

    /**
     * Show the game with the map and the rules, which the responses to actions leave out.
     */
    public function show(Game $game, GameMap $map): Response
    {
        return Inertia::render('games/show', [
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
