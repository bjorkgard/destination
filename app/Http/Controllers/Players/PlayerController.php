<?php

namespace App\Http\Controllers\Players;

use App\Actions\Players\SummarizeGames;
use App\Games\DestinationGoteborg\Actions\PlanFlight;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

class PlayerController extends Controller
{
    /**
     * Show the profile of the player who is logged in.
     */
    public function own(Request $request, SummarizeGames $summarizeGames, PlanFlight $planFlight, GameMap $map): Response
    {
        return $this->profile($request->user(), true, $summarizeGames, $planFlight, $map);
    }

    /**
     * Show a public profile, kept from search engines. A private one is not found, except by its owner.
     */
    public function show(Request $request, string $handle, SummarizeGames $summarizeGames, PlanFlight $planFlight, GameMap $map): SymfonyResponse
    {
        $player = User::query()->where('handle_key', Str::lower($handle))->first();
        $isOwner = $player !== null && $request->user()?->is($player);

        abort_unless($player !== null && ($player->profile_is_public || $isOwner), 404);

        $response = $this->profile($player, $isOwner, $summarizeGames, $planFlight, $map)->withViewData(['noindex' => true])->toResponse($request);
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }

    /**
     * Only what the public page may show: never the real name, the email, opponents or game IDs.
     */
    private function profile(User $player, bool $isOwner, SummarizeGames $summarizeGames, PlanFlight $planFlight, GameMap $map): Response
    {
        $summary = $summarizeGames->handle($player);

        return Inertia::render('players/show', [
            'player' => ['handle' => $player->handle, 'avatar' => $player->avatar?->value],
            'isOwner' => $isOwner,
            'isPublic' => $player->profile_is_public,
            'statistics' => $summary['statistics'],
            // Claims of routes that the map no longer has cannot be drawn.
            'claims' => array_intersect_key($summary['claims'], $map->routes),
            // The latest finished game with a route takes the top.
            'flight' => $summary['latestRouteSeat'] === null ? null : $planFlight->handle($summary['latestRouteSeat']),
            'map' => [
                'stations' => array_values($map->stations),
                'routes' => array_values($map->routes),
            ],
        ]);
    }
}
