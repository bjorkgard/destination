<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Scoring\FinalScore;
use App\Models\Game;

final readonly class RecordResults
{
    public function __construct(private GameMap $map) {}

    /**
     * Store the final result of every seat from the finished state, as finished when the game was last saved. A person
     * whose seat a bot holds at the end left early.
     */
    public function handle(Game $game): void
    {
        foreach (FinalScore::for($this->map, MatchState::of($game)) as $result) {
            $game->seats[$result->seat]->update([
                'score' => $result->score,
                'placement' => $result->placement,
                'trips_completed' => count($result->completedTripIds),
                'trips_missed' => count($result->missedTripIds),
                'longest_route' => $result->longestRoute->length,
                'cars_by_type' => $result->carsByType,
                'claimed_routes' => $result->routeIds,
                'left_early' => $game->seats[$result->seat]->held_by_bot,
                'finished_at' => $game->updated_at,
            ]);
        }
    }
}
