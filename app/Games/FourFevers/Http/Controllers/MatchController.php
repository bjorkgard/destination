<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\Actions\CreateSoloMatch;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Http\Requests\StoreMatchRequest;
use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Games\FourFevers\Map\City;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Rules;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\File;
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
     * Show the match, with the map and the rules in numbers. They never change, so no move sends them.
     */
    public function show(Game $game, #[WorldMap] CityMap $map): Response
    {
        return Inertia::render('four-fevers/pages/match', [
            'match' => MatchResource::make($game),
            'map' => [
                'cities' => array_map(fn (City $city) => [
                    'id' => $city->id,
                    'name' => $city->name,
                    'region' => $city->region,
                    'x' => $city->x,
                    'y' => $city->y,
                    'label' => $city->label,
                ], array_values($map->cities)),
                'links' => $map->links,
                'land' => File::json(resource_path('games/four-fevers/land.json')),
                'pictures' => MapPictureController::addresses(),
                'sheet' => [
                    ...File::json(resource_path('games/four-fevers/objects.json')),
                    'pictures' => [
                        'avif' => MapPictureController::address('objects.avif'),
                        'webp' => MapPictureController::address('objects.webp'),
                    ],
                ],
                'cards' => [
                    'avif' => MapPictureController::address('cards.avif'),
                    'webp' => MapPictureController::address('cards.webp'),
                ],
            ],
            'rules' => [
                'cures' => count(Fever::cases()),
                'outbreaks' => Rules::OUTBREAKS_THAT_LOSE,
                'actions' => Rules::ACTIONS,
                'cardsPerDraw' => Rules::CARDS_PER_DRAW,
                'handLimit' => Rules::HAND_LIMIT,
                'piecesPerFever' => Rules::PIECES_PER_FEVER,
                'piecesPerCity' => Rules::PIECES_PER_CITY,
                'stations' => Rules::STATIONS,
                'cardsForCure' => Rules::CARDS_FOR_CURE,
                'infectionRates' => array_values(Rules::INFECTION_RATES),
                'epidemicCards' => MatchState::of($game)->position->difficulty->epidemicCards(),
            ],
        ]);
    }
}
