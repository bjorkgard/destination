<?php

namespace App\Games\FourFevers\Http;

use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Http\Controllers\MapPictureController;
use App\Games\FourFevers\Map\City;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\Rules;
use Illuminate\Support\Facades\File;

/**
 * What a page with the table gets besides the match: the map and the rules in numbers. They never change, so no move sends them.
 */
final readonly class MatchPage
{
    public function __construct(#[WorldMap] private CityMap $map) {}

    /**
     * @return array{map: array<string, mixed>, rules: array<string, int|list<int>>}
     */
    public function props(Difficulty $difficulty): array
    {
        return [
            'map' => [
                'cities' => array_map(fn (City $city) => [
                    'id' => $city->id,
                    'name' => $city->name,
                    'region' => $city->region,
                    'x' => $city->x,
                    'y' => $city->y,
                    'label' => $city->label,
                ], array_values($this->map->cities)),
                'links' => $this->map->links,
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
            'rules' => [...self::rules(), 'epidemicCards' => $difficulty->epidemicCards()],
        ];
    }

    /**
     * @return array<string, int|list<int>>
     */
    public static function rules(): array
    {
        return [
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
        ];
    }
}
