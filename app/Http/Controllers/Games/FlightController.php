<?php

namespace App\Http\Controllers\Games;

use App\Actions\Games\PlanFlight;
use App\Game\Map\GameMap;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\SharedFlight;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

class FlightController extends Controller
{
    /**
     * Create the link to the flight of the player's seat, or give the one it has. A seat has one link at most.
     */
    public function store(Request $request, Game $game): JsonResponse
    {
        $seat = $game->seatOf(IdentifyGuest::hash($request), $request->user()) ?? abort(404);

        return response()->json(['token' => SharedFlight::query()->firstOrCreate(['game_seat_id' => $seat->id])->token]);
    }

    /**
     * Send a guest to register, and through the question about the guest games back to the game, to share the flight.
     */
    public function register(Game $game): RedirectResponse
    {
        redirect()->setIntendedUrl(route('games.show', $game));

        return to_route('register');
    }

    /**
     * Show a flight to anyone with the link: only the owner's handle, score and route, never the other players or the room.
     */
    public function show(Request $request, SharedFlight $flight, PlanFlight $planFlight, GameMap $map): InertiaResponse
    {
        $seat = $flight->seat;
        $player = User::query()->find($seat->user_id) ?? abort(404);
        $plan = $planFlight->handle($seat) ?? abort(404);

        return Inertia::render('flights/show', [
            'player' => ['handle' => $player->handle, 'avatar' => $player->avatar?->value],
            'token' => $flight->token,
            'isOwner' => $request->user()?->is($player) ?? false,
            'isPublic' => $player->profile_is_public,
            'score' => $seat->score,
            'date' => $seat->finished_at?->translatedFormat('j F Y'),
            'flight' => $plan,
            'map' => [
                'stations' => array_values($map->stations),
                'routes' => array_values($map->routes),
            ],
        ])->withViewData([
            'noindex' => true,
            // One still of the city at dusk for every flight, for now.
            'og' => [
                'title' => trans_choice(':handle flew :count car through Göteborg|:handle flew :count cars through Göteborg', $plan['length'], [
                    'handle' => $player->handle,
                ]),
                'image' => url('/city/dusk-wide.webp'),
            ],
        ]);
    }

    /**
     * Delete the link, which then leads nowhere. The results of a game stay where they are; the page of the link goes to
     * the profile.
     */
    public function destroy(Request $request, SharedFlight $flight): Response|RedirectResponse
    {
        $flight->delete();

        if ($request->wantsJson()) {
            return response()->noContent();
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Flight link deleted.')]);

        return to_route('dashboard');
    }
}
