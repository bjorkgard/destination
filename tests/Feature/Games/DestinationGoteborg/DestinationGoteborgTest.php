<?php

use App\Models\BoardGame;

it('syncs the game into the catalog once and leaves it unchanged on a second run', function () {
    $this->artisan('games:sync')->expectsOutputToContain('destination-goteborg: created')->assertSuccessful();
    $this->artisan('games:sync')->expectsOutputToContain('destination-goteborg: unchanged')->assertSuccessful();

    $this->assertSame(1, BoardGame::where('key', 'destination-goteborg')->count());
    $this->assertDatabaseHas('board_games', [
        'key' => 'destination-goteborg',
        'slug' => 'destination-goteborg',
        'name' => 'Destination Göteborg',
        'is_beta' => false,
        'retired_at' => null,
    ]);
});
