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
        Schema::table('users', function (Blueprint $table) {
            $table->string('handle', 20)->nullable();
            // MySQL's default collation would take "par" and "pär" for the same key.
            $table->string('handle_key', 20)->nullable()->unique()->collation(DB::getDriverName() === 'mysql' ? 'utf8mb4_bin' : null);
            $table->string('avatar')->nullable();
            $table->boolean('profile_is_public')->default(false);
            $table->timestamp('handle_changed_at')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['handle_key']);
            $table->dropColumn(['handle', 'handle_key', 'avatar', 'profile_is_public', 'handle_changed_at']);
        });
    }
};
