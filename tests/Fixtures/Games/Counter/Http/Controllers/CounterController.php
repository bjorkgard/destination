<?php

namespace Tests\Fixtures\Games\Counter\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Game;
use App\Models\SharedFlight;
use Illuminate\Http\JsonResponse;

class CounterController extends Controller
{
    public function page(): JsonResponse
    {
        return response()->json(['page' => 'play']);
    }

    public function room(Game $room): JsonResponse
    {
        return response()->json(['code' => $room->code]);
    }

    public function match(Game $game): JsonResponse
    {
        return response()->json(['state' => $game->state]);
    }

    /**
     * Count one up.
     */
    public function act(Game $game): JsonResponse
    {
        $game->update(['state' => ['count' => $game->state['count'] + 1]]);

        return $this->match($game);
    }

    public function flight(SharedFlight $flight): JsonResponse
    {
        return response()->json(['token' => $flight->token]);
    }
}
