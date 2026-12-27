<?php

use App\Enums\GameStatus;
use App\Enums\Role;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\ChatMessage;
use App\Models\Game;
use App\Models\ReleasedHandle;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\Fixtures\Games\CounterGame;

test('profile page is displayed', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->get(route('profile.edit'));

    $response->assertOk();
});

test('profile information can be updated', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->patch(route('profile.update'), [
            'name' => 'Test User',
            'email' => 'test@example.com',
            'current_password' => 'password',
        ]);

    $response
        ->assertSessionHasNoErrors()
        ->assertInertiaFlashMissing('toast')
        ->assertRedirect(route('profile.edit'));

    $user->refresh();

    expect($user->name)->toBe('Test User');
    expect($user->email)->toBe('test@example.com');
    expect($user->email_verified_at)->toBeNull();
});

test('a role sent with the profile is ignored', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->patch(route('profile.update'), ['name' => 'New Name', 'email' => $user->email, 'role' => 'admin'])
        ->assertSessionHasNoErrors();

    expect($user->refresh())->name->toBe('New Name')->role->toBe(Role::Player);
});

test('beta access sent with the profile is ignored', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->patch(route('profile.update'), ['name' => 'New Name', 'email' => $user->email, 'has_beta_access' => true])
        ->assertSessionHasNoErrors();

    expect($user->refresh())->name->toBe('New Name')->has_beta_access->toBeFalse()
        ->and($user->isFillable('has_beta_access'))->toBeFalse();
});

test('email is stored in lowercase so the user can still log in', function () {
    $user = User::factory()->create();

    $this
        ->actingAs($user)
        ->patch(route('profile.update'), [
            'name' => 'Test User',
            'email' => 'Test@Example.com',
            'current_password' => 'password',
        ])
        ->assertSessionHasNoErrors();

    expect($user->refresh()->email)->toBe('test@example.com');

    $this->post(route('logout'));

    $this->post(route('login.store'), [
        'email' => 'Test@Example.com',
        'password' => 'password',
    ]);

    $this->assertAuthenticatedAs($user);
});

test('email must be unique regardless of case', function () {
    User::factory()->create(['email' => 'taken@example.com']);

    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->from(route('profile.edit'))
        ->patch(route('profile.update'), [
            'name' => 'Test User',
            'email' => 'Taken@Example.com',
        ]);

    $response
        ->assertSessionHasErrors('email')
        ->assertRedirect(route('profile.edit'));
});

test('email verification status is unchanged when the email address is unchanged', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->patch(route('profile.update'), [
            'name' => 'Test User',
            'email' => $user->email,
        ]);

    $response
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('profile.edit'));

    expect($user->refresh()->email_verified_at)->not->toBeNull();
});

test('a new email address needs the current password', function (?string $password) {
    $user = User::factory()->create(['email' => 'old@example.com']);

    $this->actingAs($user)
        ->from(route('profile.edit'))
        ->patch(route('profile.update'), array_filter([
            'name' => 'Test User',
            'email' => 'new@example.com',
            'current_password' => $password,
        ]))
        ->assertSessionHasErrors('current_password')
        ->assertRedirect(route('profile.edit'));

    expect($user->refresh()->email)->toBe('old@example.com');
})->with(['no password' => null, 'a wrong password' => 'wrong-password']);

test('the same email address in other case needs no password', function () {
    $user = User::factory()->create(['email' => 'same@example.com']);

    $this->actingAs($user)
        ->patch(route('profile.update'), ['name' => 'New Name', 'email' => 'Same@Example.com'])
        ->assertSessionHasNoErrors();

    expect($user->refresh()->name)->toBe('New Name');
});

test('user can delete their account', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->delete(route('profile.destroy'), [
            'password' => 'password',
        ]);

    $response
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('home'));

    $this->assertGuest();
    expect($user->fresh())->toBeNull();
});

test('a deleted account leaves its seats and results to the others, without its name, and its handle reserved', function () {
    $user = User::factory()->create(['handle' => 'Borta']);
    $other = User::factory()->create(['handle' => 'Kvar']);
    $game = Game::factory()->create(['status' => GameStatus::Finished]);
    $game->seats()->create(['seat' => 0, 'name' => 'Borta', 'user_id' => $user->id, 'score' => 42, 'placement' => 1]);
    $game->seats()->create(['seat' => 1, 'name' => 'Kvar', 'user_id' => $other->id, 'score' => 30, 'placement' => 2]);

    $this->actingAs($user)->delete(route('profile.destroy'), ['password' => 'password'])->assertSessionHasNoErrors();

    expect($game->seats()->get()->map->only(['name', 'user_id', 'score', 'placement'])->all())->toBe([
        ['name' => 'Former player', 'user_id' => null, 'score' => 42, 'placement' => 1],
        ['name' => 'Kvar', 'user_id' => $other->id, 'score' => 30, 'placement' => 2],
    ])->and(ReleasedHandle::query()->sole())->key->toBe(ReleasedHandle::keyFor('borta'))->user_id->toBeNull();
});

test('a deleted account takes its chat messages with it, and leaves those of others', function () {
    $user = User::factory()->create();
    $game = CounterGame::createMatch(GameStatus::Playing);
    $game->seats[0]->update(['user_id' => $user->id]);
    ChatMessage::factory()->create(['game_seat_id' => $game->seats[0]->id]);
    $other = ChatMessage::factory()->create(['game_seat_id' => $game->seats[1]->id]);

    $this->actingAs($user)->delete(route('profile.destroy'), ['password' => 'password'])->assertSessionHasNoErrors();

    expect(ChatMessage::query()->pluck('id')->all())->toBe([$other->id]);
});

test('a deleted account takes its sessions and password reset tokens with it', function () {
    $user = User::factory()->create();
    $other = User::factory()->create();

    foreach ([$user, $other] as $owner) {
        DB::table('sessions')->insert(['id' => 'session-'.$owner->id, 'user_id' => $owner->id, 'ip_address' => '203.0.113.7', 'user_agent' => 'Phone', 'payload' => '', 'last_activity' => now()->timestamp]);
        DB::table('password_reset_tokens')->insert(['email' => $owner->email, 'token' => 'hashed', 'created_at' => now()]);
    }

    $this->actingAs($user)->delete(route('profile.destroy'), ['password' => 'password'])->assertSessionHasNoErrors();

    expect(DB::table('sessions')->pluck('user_id')->all())->toBe([$other->id])
        ->and(DB::table('password_reset_tokens')->pluck('email')->all())->toBe([$other->email]);
});

test('a deleted account leaves the lobbies it sat in as if it had left, and keeps started games', function () {
    $user = User::factory()->create(['handle' => 'Borta']);
    $lobby = Game::factory()->create(['status' => GameStatus::Lobby]);
    $lobby->seats()->create(['seat' => 0, 'name' => 'Borta', 'user_id' => $user->id, 'is_host' => true, 'joined_at' => now()]);
    $lobby->seats()->create(['seat' => 1, 'name' => 'Anna', 'guest_hash' => 'anna', 'joined_at' => now()]);
    $alone = Game::factory()->create(['status' => GameStatus::Lobby]);
    $alone->seats()->create(['seat' => 0, 'name' => 'Borta', 'user_id' => $user->id, 'is_host' => true, 'joined_at' => now()]);
    $playing = Game::factory()->create(['status' => GameStatus::Playing]);
    $playing->seats()->create(['seat' => 0, 'name' => 'Borta', 'user_id' => $user->id]);

    $this->actingAs($user)->delete(route('profile.destroy'), ['password' => 'password'])->assertSessionHasNoErrors();

    expect($lobby->seats()->get()->map->only(['name', 'seat', 'is_host'])->all())->toBe([['name' => 'Anna', 'seat' => 0, 'is_host' => true]])
        ->and(Game::query()->find($alone->id))->toBeNull()
        ->and($playing->seats()->sole())->name->toBe('Former player')->user_id->toBeNull();
});

test('a deleted account leaves the lobbies of any game, also of a game that is not registered', function () {
    config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class]]);
    $user = User::factory()->create(['handle' => 'Borta']);
    $lobbies = [CounterGame::createMatch(GameStatus::Lobby), CounterGame::createMatch(GameStatus::Lobby, ['board_game_key' => 'gone-game'])];
    foreach ($lobbies as $lobby) {
        $lobby->seats[0]->update(['user_id' => $user->id, 'is_host' => true]);
    }

    $this->actingAs($user)->delete(route('profile.destroy'), ['password' => 'password'])->assertSessionHasNoErrors();

    foreach ($lobbies as $lobby) {
        expect($lobby->seats()->get()->map->only(['name', 'seat', 'is_host'])->all())->toBe([['name' => 'Bo', 'seat' => 0, 'is_host' => true]]);
    }
});

test('correct password must be provided to delete account', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->from(route('profile.edit'))
        ->delete(route('profile.destroy'), [
            'password' => 'wrong-password',
        ]);

    $response
        ->assertSessionHasErrors('password')
        ->assertRedirect(route('profile.edit'));

    expect($user->fresh())->not->toBeNull();
});
