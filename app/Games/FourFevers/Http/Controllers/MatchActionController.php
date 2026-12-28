<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\Actions\PlayAction;
use App\Games\FourFevers\Http\Requests\StoreActionRequest;
use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\JsonResponse;

class MatchActionController extends Controller
{
    /**
     * Play one action. An outdated version gets 409 with the current position.
     */
    public function store(StoreActionRequest $request, Game $game, PlayAction $playAction): JsonResponse
    {
        $seat = $game->seatOf(IdentifyGuest::hash($request), $request->user());
        $played = $playAction->handle($game, $seat, $request->integer('version'), $request->integer('action'), $request->validated('cards'));

        return $played === null
            ? MatchResource::make($game->refresh())->response()->setStatusCode(JsonResponse::HTTP_CONFLICT)
            : MatchResource::make($played)->response();
    }
}
