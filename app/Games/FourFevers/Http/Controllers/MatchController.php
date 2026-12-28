<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\Actions\CreateSoloMatch;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Http\Requests\StoreMatchRequest;
use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Games\FourFevers\Rules;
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
        return Inertia::render('four-fevers/pages/play', [
            'difficulties' => array_map(
                fn (Difficulty $difficulty) => ['value' => $difficulty->value, 'epidemicCards' => $difficulty->epidemicCards()],
                Difficulty::cases(),
            ),
        ]);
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
     * Show the match.
     */
    public function show(Game $game): Response
    {
        return Inertia::render('four-fevers/pages/match', [
            'match' => MatchResource::make($game),
            'totals' => ['cures' => count(Fever::cases()), 'outbreaks' => Rules::OUTBREAKS_THAT_LOSE],
        ]);
    }
}
