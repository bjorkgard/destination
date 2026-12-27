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
        // What people write in a match. Nothing shows when, so no time is stored.
        Schema::create('chat_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('game_id')->constrained()->cascadeOnDelete();
            $table->foreignId('game_seat_id')->constrained()->cascadeOnDelete();
            $table->string('text', 300);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('chat_messages');
    }
};
