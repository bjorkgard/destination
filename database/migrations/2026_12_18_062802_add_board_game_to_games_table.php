<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations. Every match so far is Destination Göteborg. The version stays null until a match starts.
     */
    public function up(): void
    {
        Schema::table('games', function (Blueprint $table) {
            $table->string('board_game_key', 64)->default('destination-goteborg')->index();
            $table->string('board_game_version', 32)->nullable();
        });
    }

    /**
     * Reverse the migrations. This loses the game version of every match.
     */
    public function down(): void
    {
        Schema::table('games', function (Blueprint $table) {
            $table->dropIndex(['board_game_key']);
            $table->dropColumn(['board_game_key', 'board_game_version']);
        });
    }
};
