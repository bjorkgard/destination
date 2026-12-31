<?php

use App\Enums\GameStage;
use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\Game;
use App\Models\User;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Fixtures\Games\CounterGame;

/*
 * Who may join the private channel of a match, and that of its chat. The null broadcaster of the tests refuses nobody, so
 * these run against Reverb's, which signs an answer without asking the server. A broadcaster keeps its own channels, so
 * they are loaded again.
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

const CHANNEL_SUFFIXES = ['the match' => '', 'the chat' => '.chat'];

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

it('lets a user with beta access join the channel of a match they sit in', function (string $suffix) {
    $tester = User::factory()->betaTester()->create();
    $game = counterMatchWith($tester);

    $this->actingAs($tester);

    joinChannel("private-games.{$game->id}{$suffix}")->assertOk()->assertJsonStructure(['auth']);
})->with(CHANNEL_SUFFIXES);

it('refuses a guest with 403, also for a public game and under the name without the prefix', function (string $prefix, string $key, string $suffix) {
    // The seats belong to guests, so they have no user either.
    $game = counterMatchWith(null);
    $game->update(['board_game_key' => $key]);

    joinChannel("{$prefix}games.{$game->id}{$suffix}")->assertForbidden();
})->with(['private-', ''])->with([CounterGame::KEY, 'destination-goteborg'])->with(CHANNEL_SUFFIXES);

it('refuses a user without beta access with 403, also in their own seat', function (string $suffix) {
    $user = User::factory()->create();
    $game = counterMatchWith($user);

    $this->actingAs($user);

    joinChannel("private-games.{$game->id}{$suffix}")->assertForbidden();
})->with(CHANNEL_SUFFIXES);

it('refuses a user with beta access who has no seat with 403', function (string $suffix) {
    $game = counterMatchWith(User::factory()->betaTester()->create());

    $this->actingAs(User::factory()->betaTester()->create());

    joinChannel("private-games.{$game->id}{$suffix}")->assertForbidden();
})->with(CHANNEL_SUFFIXES);

it('refuses a user with beta access who left the match with 403', function (string $suffix) {
    $tester = User::factory()->betaTester()->create();
    $game = counterMatchWith($tester);
    $game->seats[0]->forceFill(['left_at' => now()])->save();

    $this->actingAs($tester);

    joinChannel("private-games.{$game->id}{$suffix}")->assertForbidden();
})->with(CHANNEL_SUFFIXES);

it('refuses the channel of a match that does not exist with 403', function (string $id, string $suffix) {
    $this->actingAs(User::factory()->betaTester()->create());

    joinChannel("private-games.{$id}{$suffix}")->assertForbidden();
})->with(['an unknown id' => fn () => (string) Str::uuid(), 'no id' => 'nothing'])->with(CHANNEL_SUFFIXES);

it('refuses everyone with 403 while the manifest of the match cannot be read', function (string $suffix) {
    $tester = User::factory()->betaTester()->create();
    $game = counterMatchWith($tester);
    config(['games.manifests' => [DestinationGoteborg::class]]);

    $this->actingAs($tester);

    joinChannel("private-games.{$game->id}{$suffix}")->assertForbidden();
})->with(CHANNEL_SUFFIXES);

it('lets only an admin join the channel of a closed beta match they sit in', function (string $suffix) {
    app()->instance(CounterGame::class, new class extends CounterGame
    {
        public function stage(): GameStage
        {
            return GameStage::ClosedBeta;
        }
    });
    $tester = User::factory()->betaTester()->create();
    $admin = User::factory()->admin()->create();
    $testerMatch = counterMatchWith($tester);
    $adminMatch = counterMatchWith($admin);

    $this->actingAs($tester);
    joinChannel("private-games.{$testerMatch->id}{$suffix}")->assertForbidden();

    $this->actingAs($admin);
    joinChannel("private-games.{$adminMatch->id}{$suffix}")->assertOk()->assertJsonStructure(['auth']);
})->with(CHANNEL_SUFFIXES);
