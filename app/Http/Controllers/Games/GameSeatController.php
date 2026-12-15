<?php

namespace App\Http\Controllers\Games;

use App\Actions\Games\LeaveGame;
use App\Actions\Games\TakeBackSeat;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Http\Resources\GameResource;
use App\Models\Game;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class GameSeatController extends Controller
{
    /**
     * Take the seat back from the bot that holds it.
     */
    public function store(Request $request, Game $game, TakeBackSeat $takeBackSeat): JsonResponse
    {
        return GameResource::make($takeBackSeat->handle($game, $game->seatOf(IdentifyGuest::hash($request), $request->user())))->response();
    }

    /**
     * Leave the game for good.
     */
    public function destroy(Request $request, Game $game, LeaveGame $leaveGame): RedirectResponse
    {
        $leaveGame->handle($game, $game->seatOf(IdentifyGuest::hash($request), $request->user()));

        return to_route($game->isRoom() ? 'rooms.create' : 'games.create');
    }
}
