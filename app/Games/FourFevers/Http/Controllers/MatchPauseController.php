<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\Actions\ChangePause;
use App\Games\FourFevers\Http\Requests\StorePauseRequest;
use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\JsonResponse;

class MatchPauseController extends Controller
{
    /**
     * Press "Wait" or "Do not play". When the match has gone on, the answer is 409 with the current position.
     */
    public function store(StorePauseRequest $request, Game $game, ChangePause $changePause): JsonResponse
    {
        $seat = $game->seatOf(IdentifyGuest::hash($request), $request->user());
        $changed = $changePause->handle($game, $seat, $request->integer('version'), $request->boolean('wait'));

        return MatchResource::answer($game, $changed);
    }
}
