<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\Actions\CreateSoloMatch;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Http\MatchPage;
use App\Games\FourFevers\Http\Requests\StoreMatchRequest;
use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Games\FourFevers\MatchState;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

class MatchController extends Controller
{
    /**
     * Show the page where a match is started.
     */
    public function create(): Response
    {
        return Inertia::render('four-fevers/pages/play', ['difficulties' => Difficulty::options()]);
    }

    /**
     * Start a match for this guest with bots on the team.
     */
    public function store(StoreMatchRequest $request, CreateSoloMatch $createSoloMatch): RedirectResponse
    {
        return to_route('four-fevers.matches.show', $createSoloMatch->handle(
            $request->bots(),
            $request->difficulty(),
            IdentifyGuest::hash($request),
            $request->user(),
        ));
    }

    /**
     * Show the match, with the map and the rules in numbers.
     */
    public function show(Game $game, MatchPage $page): Response
    {
        return Inertia::render('four-fevers/pages/match', [
            'match' => MatchResource::make($game),
            ...$page->props(MatchState::of($game)->position->difficulty),
        ]);
    }
}
