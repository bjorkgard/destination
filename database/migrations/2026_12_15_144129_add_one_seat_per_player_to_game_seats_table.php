<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations. One account has one seat in a game at most. Seats without an account are not counted.
     */
    public function up(): void
    {
        Schema::table('game_seats', function (Blueprint $table) {
            $table->unique(['game_id', 'user_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('game_seats', function (Blueprint $table) {
            $table->dropUnique(['game_id', 'user_id']);
        });
    }
};
