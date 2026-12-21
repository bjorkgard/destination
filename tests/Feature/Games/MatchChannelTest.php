<?php

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\Game;
use App\Models\User;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Fixtures\Games\CounterGame;

/*
 * Who may join the private channel of a match. The null broadcaster of the tests refuses nobody, so these run against
 * Reverb's, which signs an answer without asking the server. A broadcaster keeps its own channels, so they are loaded again.
 */

beforeEach(function () {
    config([
        'games.manifests' => [DestinationGoteborg::class, CounterGame::class],
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'key',
        'broadcasting.connections.reverb.secret' => 'secret',
        'broadcasting.connections.reverb.app_id' => 'app',
    ]);
    require base_path('routes/channels.php');
});

/**
 * A running match of the counter game, which is beta. The user, if any, has the first seat.
 */
function counterMatchWith(?User $user): Game
{
    $game = CounterGame::createMatch(GameStatus::Playing);
    $game->seats[0]->forceFill(['user_id' => $user?->id])->save();

    return $game;
}

function joinChannel(string $channel): TestResponse
{
    return test()->postJson('/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => $channel]);
}

it('lets a user with beta access join the channel of a match they sit in', function () {
    $tester = User::factory()->betaTester()->create();
    $game = counterMatchWith($tester);

    $this->actingAs($tester);

    joinChannel("private-games.{$game->id}")->assertOk()->assertJsonStructure(['auth']);
});

it('refuses a guest with 403, also for a public game and under the name without the prefix', function (string $prefix, string $key) {
    // The seats belong to guests, so they have no user either.
    $game = counterMatchWith(null);
    $game->update(['board_game_key' => $key]);

    joinChannel("{$prefix}games.{$game->id}")->assertForbidden();
})->with(['private-', ''])->with([CounterGame::KEY, 'destination-goteborg']);

it('refuses a user without beta access with 403, also in their own seat', function () {
    $user = User::factory()->create();
    $game = counterMatchWith($user);

    $this->actingAs($user);

    joinChannel("private-games.{$game->id}")->assertForbidden();
});

it('refuses a user with beta access who has no seat with 403', function () {
    $game = counterMatchWith(User::factory()->betaTester()->create());

    $this->actingAs(User::factory()->betaTester()->create());

    joinChannel("private-games.{$game->id}")->assertForbidden();
});

it('refuses a user with beta access who left the match with 403', function () {
    $tester = User::factory()->betaTester()->create();
    $game = counterMatchWith($tester);
    $game->seats[0]->forceFill(['left_at' => now()])->save();

    $this->actingAs($tester);

    joinChannel("private-games.{$game->id}")->assertForbidden();
});

it('refuses the channel of a match that does not exist with 403', function (string $id) {
    $this->actingAs(User::factory()->betaTester()->create());

    joinChannel("private-games.{$id}")->assertForbidden();
})->with(['an unknown id' => fn () => (string) Str::uuid(), 'no id' => 'nothing']);

it('refuses everyone with 403 while the manifest of the match cannot be read', function () {
    $tester = User::factory()->betaTester()->create();
    $game = counterMatchWith($tester);
    config(['games.manifests' => [DestinationGoteborg::class]]);

    $this->actingAs($tester);

    joinChannel("private-games.{$game->id}")->assertForbidden();
});
