<?php

namespace App\Games\DestinationGoteborg\Http\Controllers;

use App\Games\DestinationGoteborg\Http\Resources\GameResource;
use App\Http\Controllers\Controller;
use App\Models\Game;
use Illuminate\Http\JsonResponse;

class GameStateController extends Controller
{
    /**
     * Send the current game, with the events after the version that the browser shows.
     */
    public function show(Game $game): JsonResponse
    {
        return GameResource::make($game)->response();
    }
}
