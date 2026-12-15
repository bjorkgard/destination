<?php

use App\Enums\GameStatus;
use App\Models\Game;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Store the results of the games that finished before results were stored, from their final state.
     */
    public function up(): void
    {
        Game::query()->where('status', GameStatus::Finished)->lazyById()->each(fn (Game $game) => $game->recordResults());
    }

    /**
     * Reverse the migrations. The results are dropped with their columns.
     */
    public function down(): void
    {
        //
    }
};
