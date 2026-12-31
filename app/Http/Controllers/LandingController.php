<?php

namespace App\Http\Controllers;

use App\Games\GameRegistry;
use App\Http\LandingScenes;
use App\Http\Middleware\IdentifyGuest;
use App\Http\PublicPage;
use App\Models\BoardGame;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Inertia\Inertia;
use Inertia\Response;

class LandingController extends Controller
{
    /**
     * Show what Game Room is, the public games, the ways in and the table of one of those games, at random. Games
     * that are not released are left out for everyone, and so is a game that cannot be opened. It only reads the guest
     * cookie, so a visit makes nobody a guest. While no game is public, a visitor who is not signed in gets no address to play at.
     */
    public function __invoke(Request $request, GameRegistry $registry, LandingScenes $landingScenes): Response
    {
        $isReturningGuest = $request->user() === null && IdentifyGuest::hashOfCookie($request) !== null;
        $games = $registry->publicGames();
        $scenes = $landingScenes->of($games->pluck('slug'));

        return Inertia::render('landing', [
            'games' => $games->map(fn (BoardGame $game) => [
                'slug' => $game->slug,
                'name' => $game->name,
                'description' => $registry->description($game->key, $game->description),
                'address' => $registry->frontPage($game),
            ]),
            'scene' => $landingScenes->props(Arr::random($scenes)),
            'isReturningGuest' => $isReturningGuest,
            'playAddress' => match (true) {
                $request->user() !== null => route('lobby'),
                $games->isEmpty() => null,
                $isReturningGuest => route('lobby'),
                default => route('play-as-guest'),
            },
        ])->withViewData(['og' => PublicPage::og(
            __('Play board games online'),
            $games->isEmpty()
                ? __('Board games in your browser, with friends or against bots. There are no games to play right now.')
                : __('Play board games in your browser, with friends or against bots. No account needed.'),
            // Always the first game's: a preview is fetched once and kept, so two friends see the same picture.
            ['image' => $landingScenes->props($scenes[0])['image'], 'width' => 1280, 'height' => 720],
        )]);
    }
}
