<?php

namespace App\Games\DestinationGoteborg\Http\Controllers;

use App\Avatars\Avatars;
use App\Games\DestinationGoteborg\Actions\DrawFlightPreview;
use App\Games\DestinationGoteborg\Actions\PlanFlight;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\SharedFlight;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

class FlightController extends Controller
{
    /**
     * Create the link to the flight of the player's seat, with the picture of its route, or give the one it has. A seat
     * has one link at most. A picture that fails is reported, and the link still made: its page shows the city instead.
     */
    public function store(Request $request, Game $game, DrawFlightPreview $drawFlightPreview): JsonResponse
    {
        $seat = $game->seatOf(IdentifyGuest::hash($request), $request->user()) ?? abort(404);
        $flight = SharedFlight::query()->firstOrCreate(['game_seat_id' => $seat->id]);

        if ($flight->wasRecentlyCreated) {
            rescue(fn () => $drawFlightPreview->handle($flight));
        }

        return response()->json(['token' => $flight->token]);
    }

    /**
     * Send a guest to register, and through the question about the guest games back to the game, to share the flight.
     */
    public function register(Game $game): RedirectResponse
    {
        redirect()->setIntendedUrl(route('destination-goteborg.matches.show', $game));

        return to_route('register');
    }

    /**
     * Show a flight to anyone with the link: only the owner's handle, score and route, never the other players or the room.
     */
    public function show(Request $request, SharedFlight $flight, PlanFlight $planFlight, GameMap $map, Avatars $avatars): InertiaResponse
    {
        $seat = $flight->seat;
        $player = User::query()->find($seat->user_id) ?? abort(404);
        $plan = $planFlight->handle($seat) ?? abort(404);

        return Inertia::render('destination-goteborg/pages/flights/show', [
            'player' => ['handle' => $player->handle, 'avatar' => $avatars->shownTo($player->avatar, $request->user())],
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
            // The picture of the route, or the still of the city at dusk for a link that has none.
            'og' => [
                'title' => trans_choice(':handle flew :count car through Göteborg|:handle flew :count cars through Göteborg', $plan['length'], [
                    'handle' => $player->handle,
                ]),
                ...(Storage::disk('public')->exists($flight->previewPath())
                    ? ['image' => url(Storage::disk('public')->url($flight->previewPath())), 'width' => DrawFlightPreview::WIDTH, 'height' => DrawFlightPreview::HEIGHT]
                    : ['image' => url('/city/dusk-wide.webp'), 'width' => 1600, 'height' => 900]),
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
        Storage::disk('public')->delete($flight->previewPath());

        if ($request->wantsJson()) {
            return response()->noContent();
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Flight link deleted.')]);

        return to_route('profile');
    }
}
