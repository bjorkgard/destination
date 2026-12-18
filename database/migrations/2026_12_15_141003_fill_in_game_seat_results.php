<?php

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Scoring\FinalScore;
use App\Games\DestinationGoteborg\State\GameState;
use App\Models\Game;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Store the results of the games that finished before results were stored, from their final state.
     */
    public function up(): void
    {
        // Frozen history: every match was Destination Göteborg's then, and board_game_key does not exist yet, so the
        // registry is not asked and the stored state is decoded as it was written.
        $map = app(GameMap::class);

        Game::query()->where('status', GameStatus::Finished)->lazyById()->each(function (Game $game) use ($map) {
            $state = GameState::fromArray(json_decode($game->getRawOriginal('state'), true, flags: JSON_THROW_ON_ERROR));

            foreach (FinalScore::for($map, $state) as $result) {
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
        });
    }

    /**
     * Reverse the migrations. The results are dropped with their columns.
     */
    public function down(): void
    {
        //
    }
};
