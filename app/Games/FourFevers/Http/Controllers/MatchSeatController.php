<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\Actions\LeaveMatch;
use App\Games\FourFevers\Actions\TakeBackSeat;
use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class MatchSeatController extends Controller
{
    /**
     * Take the seat back from the bot that holds it.
     */
    public function store(Request $request, Game $game, TakeBackSeat $takeBackSeat): JsonResponse
    {
        return MatchResource::make($takeBackSeat->handle($game, $game->seatOf(IdentifyGuest::hash($request), $request->user())))->response();
    }

    /**
     * Leave the match to a bot. The same link leads back to it until it ends.
     */
    public function destroy(Request $request, Game $game, LeaveMatch $leaveMatch): RedirectResponse
    {
        $leaveMatch->handle($game, $game->seatOf(IdentifyGuest::hash($request), $request->user()));

        return to_route($game->isRoom() ? 'four-fevers.rooms.create' : 'four-fevers.play.create');
    }
}
