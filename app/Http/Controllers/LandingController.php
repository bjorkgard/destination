<?php

namespace App\Http\Controllers;

use App\Games\GameRegistry;
use App\Http\LandingStills;
use App\Http\Middleware\IdentifyGuest;
use App\Http\PublicPage;
use App\Models\BoardGame;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class LandingController extends Controller
{
    /**
     * Show what Game Room is, the public games and the ways in. Beta games are left out for everyone, and so is a game
     * that cannot be opened. It only reads the guest cookie, so a visit makes nobody a guest.
     */
    public function __invoke(Request $request, GameRegistry $registry): Response
    {
        $isReturningGuest = $request->user() === null && IdentifyGuest::hashOfCookie($request) !== null;
        $games = BoardGame::query()->visibleTo(null)->orderBy('id')->get()
            ->map(fn (BoardGame $game) => [
                'slug' => $game->slug,
                'name' => $game->name,
                'description' => $registry->description($game->key, $game->description),
                'address' => $registry->frontPage($game),
            ])
            ->whereNotNull('address')
            ->values();
        // With one game there is nothing to choose in the lobby, and a new visitor has no matches waiting there.
        $isSentToGame = $request->user() === null && ! $isReturningGuest && $games->count() === 1;

        return Inertia::render('landing', [
            'games' => $games,
            'isReturningGuest' => $isReturningGuest,
            'playAddress' => $isSentToGame ? $games->sole()['address'] : route('lobby'),
        ])->withViewData(['og' => PublicPage::og(
            __('Play board games online'),
            __('Play board games in your browser, with friends or against bots. No account needed.'),
            ['image' => LandingStills::address('wide', 1280, 'webp'), 'width' => 1280, 'height' => 720],
        )]);
    }
}
