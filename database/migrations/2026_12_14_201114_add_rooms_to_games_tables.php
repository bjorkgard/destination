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
        Schema::table('games', function (Blueprint $table) {
            $table->string('code', 6)->nullable()->unique();
            $table->string('status')->default('playing');
            $table->timestamp('deadline_at')->nullable();
            $table->string('seed')->nullable()->change();
            $table->json('state')->nullable()->change();
        });

        DB::table('games')->where('state->phase', 'finished')->update(['status' => 'finished']);

        Schema::table('game_seats', function (Blueprint $table) {
            $table->string('guest_hash', 64)->nullable()->index();
            $table->boolean('is_host')->default(false);
            $table->timestamp('joined_at')->nullable();
            $table->unsignedTinyInteger('missed_turns')->default(0);
            $table->boolean('held_by_bot')->default(false);
            $table->timestamp('left_at')->nullable();
            $table->unsignedInteger('acted_version')->default(0);

            $table->unique(['game_id', 'guest_hash']);
        });
    }

    /**
     * Reverse the migrations. Rooms that have not started are deleted, because the old table cannot hold them.
     */
    public function down(): void
    {
        DB::table('games')->whereNull('state')->delete();

        Schema::table('game_seats', function (Blueprint $table) {
            $table->dropUnique(['game_id', 'guest_hash']);
            $table->dropIndex(['guest_hash']);
            $table->dropColumn(['guest_hash', 'is_host', 'joined_at', 'missed_turns', 'held_by_bot', 'left_at', 'acted_version']);
        });

        Schema::table('games', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropColumn(['code', 'status', 'deadline_at']);
            $table->string('seed')->nullable(false)->change();
            $table->json('state')->nullable(false)->change();
        });
    }
};
