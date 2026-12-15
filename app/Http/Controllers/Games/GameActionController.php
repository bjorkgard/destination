<?php

namespace App\Http\Controllers\Games;

use App\Actions\Games\PlayAction;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Http\Requests\Games\StoreGameActionRequest;
use App\Http\Resources\GameResource;
use App\Models\Game;
use Illuminate\Http\JsonResponse;

class GameActionController extends Controller
{
    /**
     * Play one action. An outdated version gets 409 with the current game.
     */
    public function store(StoreGameActionRequest $request, Game $game, PlayAction $playAction): JsonResponse
    {
        $seat = $game->seatOf(IdentifyGuest::hash($request), $request->user());
        $played = $playAction->handle($game, $seat, $request->integer('version'), $request->integer('action'));

        return $played === null
            ? GameResource::make($game->refresh())->response()->setStatusCode(JsonResponse::HTTP_CONFLICT)
            : GameResource::make($played)->response();
    }
}
