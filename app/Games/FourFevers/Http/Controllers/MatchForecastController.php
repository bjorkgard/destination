<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\Actions\DraftForecast;
use App\Games\FourFevers\Http\Requests\UpdateForecastRequest;
use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\JsonResponse;

class MatchForecastController extends Controller
{
    /**
     * Show the others the order of a Forecast while it is laid. When the match has gone on, the answer is 409 with the
     * current position.
     */
    public function update(UpdateForecastRequest $request, Game $game, DraftForecast $draftForecast): JsonResponse
    {
        $seat = $game->seatOf(IdentifyGuest::hash($request), $request->user());
        $drafted = $draftForecast->handle($game, $seat, $request->integer('version'), $request->validated('cards'));

        return MatchResource::answer($game, $drafted);
    }
}
