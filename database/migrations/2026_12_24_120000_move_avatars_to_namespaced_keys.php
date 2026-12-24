<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** The avatars that Destination Göteborg keeps, by their old key. */
    private const array KEPT = [
        'herring-gull' => 'destination-goteborg/herring-gull',
        'crane' => 'destination-goteborg/crane',
    ];

    private const array RETIRED = [
        'harbour-seal', 'crab', 'shrimp', 'cinnamon-bun', 'umbrella', 'lipstick', 'fish-church', 'masthugg-church', 'alvsborg-bridge', 'barque-viking',
    ];

    /**
     * Give the kept avatars their namespaced key, and leave the players with a retired one without an avatar. Which
     * retired avatar a player had is lost.
     */
    public function up(): void
    {
        foreach (self::KEPT as $old => $new) {
            DB::table('users')->where('avatar', $old)->update(['avatar' => $new]);
        }

        DB::table('users')->whereIn('avatar', self::RETIRED)->update(['avatar' => null]);
    }

    /**
     * Give the kept avatars their old key. The code from before this migration throws on any other namespaced key, so
     * those are emptied.
     */
    public function down(): void
    {
        foreach (self::KEPT as $old => $new) {
            DB::table('users')->where('avatar', $new)->update(['avatar' => $old]);
        }

        DB::table('users')->where('avatar', 'like', '%/%')->update(['avatar' => null]);
    }
};
