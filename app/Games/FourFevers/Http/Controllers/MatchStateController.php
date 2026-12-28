<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Http\Controllers\Controller;
use App\Models\Game;
use Illuminate\Http\JsonResponse;

class MatchStateController extends Controller
{
    /**
     * Send the current position, with the events after the version that the browser shows.
     */
    public function show(Game $game): JsonResponse
    {
        return MatchResource::make($game)->response();
    }
}
