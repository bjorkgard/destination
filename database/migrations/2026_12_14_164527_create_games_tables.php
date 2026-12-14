<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('games', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->unsignedInteger('map_version');
            $table->string('seed');
            $table->json('state');
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
        });

        Schema::create('game_seats', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('game_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('seat');
            $table->string('name');
            $table->string('bot_level')->nullable();

            $table->unique(['game_id', 'seat']);
        });

        Schema::create('game_events', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('game_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('sequence');
            $table->unsignedInteger('version');
            $table->string('type');
            $table->json('public');
            $table->json('private');

            $table->unique(['game_id', 'sequence']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('game_events');
        Schema::dropIfExists('game_seats');
        Schema::dropIfExists('games');
    }
};
