<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations. The results stay null until the game is finished.
     */
    public function up(): void
    {
        Schema::table('game_seats', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->index()->constrained()->nullOnDelete();
            $table->integer('score')->nullable();
            $table->unsignedTinyInteger('placement')->nullable();
            $table->unsignedTinyInteger('trips_completed')->nullable();
            $table->unsignedTinyInteger('trips_missed')->nullable();
            $table->unsignedSmallInteger('longest_route')->nullable();
            $table->json('cars_by_type')->nullable();
            $table->json('claimed_routes')->nullable();
            $table->boolean('left_early')->default(false);
            $table->timestamp('finished_at')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('game_seats', function (Blueprint $table) {
            $table->dropForeign(['user_id']);
            $table->dropIndex(['user_id']);
            $table->dropColumn([
                'user_id', 'score', 'placement', 'trips_completed', 'trips_missed', 'longest_route', 'cars_by_type', 'claimed_routes',
                'left_early', 'finished_at',
            ]);
        });
    }
};
