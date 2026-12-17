<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // The link to the flight of one seat. A seat has one at most.
        Schema::create('shared_flights', function (Blueprint $table) {
            $table->id();
            // MySQL's default collation would take "aB" and "Ab" for the same token.
            $table->string('token', 22)->unique()->collation(DB::getDriverName() === 'mysql' ? 'utf8mb4_bin' : null);
            $table->foreignId('game_seat_id')->unique()->constrained()->cascadeOnDelete();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('shared_flights');
    }
};
