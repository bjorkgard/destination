<?php

namespace App\Http\Controllers\Players;

use App\Actions\Players\SummarizeGames;
use App\Games\DestinationGoteborg\DestinationGoteborg;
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
    public function own(Request $request, SummarizeGames $summarizeGames): Response
    {
        return $this->profile($request->user(), true, $summarizeGames);
    }

    /**
     * Show a public profile, kept from search engines. A private one is not found, except by its owner.
     */
    public function show(Request $request, string $handle, SummarizeGames $summarizeGames): SymfonyResponse
    {
        $player = User::query()->where('handle_key', Str::lower($handle))->first();
        $isOwner = $player !== null && $request->user()?->is($player);

        abort_unless($player !== null && ($player->profile_is_public || $isOwner), 404);

        $response = $this->profile($player, $isOwner, $summarizeGames)->withViewData(['noindex' => true])->toResponse($request);
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }

    /**
     * Only what the public page may show: never the real name, the email, opponents or game IDs.
     */
    private function profile(User $player, bool $isOwner, SummarizeGames $summarizeGames): Response
    {
        $summary = $summarizeGames->handle($player);
        $details = app(DestinationGoteborg::class)->profileDetails($summary['seats']);

        return Inertia::render('players/show', [
            'player' => ['handle' => $player->handle, 'avatar' => $player->avatar?->value],
            'isOwner' => $isOwner,
            'isPublic' => $player->profile_is_public,
            'statistics' => [
                'people' => [...$details['people'], ...$summary['statistics']['people']],
                'bots' => [...$details['bots'], ...$summary['statistics']['bots']],
            ],
            'claims' => $details['claims'],
            'flight' => $details['flight'],
            'map' => $details['map'],
        ]);
    }
}
