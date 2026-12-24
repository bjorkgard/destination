<?php

use App\Models\User;

test('settings offers the avatars that the player may pick', function () {
    registerBetaAvatar();

    $this->actingAs(User::factory()->create())->get(route('profile.edit'))->assertOk()
        ->assertInertia(fn ($page) => $page->component('settings/profile')->has('avatars', 14)->where('avatars.0', ['value' => 'general/meeple', 'label' => 'Meeple']));
    $this->actingAs(User::factory()->betaTester()->create())->get(route('profile.edit'))
        ->assertInertia(fn ($page) => $page->has('avatars', 15)->where('avatars.14', ['value' => 'configurable-game/token', 'label' => 'Token']));
});

test('a player changes the avatar', function () {
    $user = User::factory()->create(['avatar' => 'general/meeple']);

    $this->actingAs($user)->patch(route('avatar.update'), ['avatar' => 'destination-goteborg/crane'])
        ->assertSessionHasNoErrors()
        ->assertInertiaFlash('toast', ['type' => 'success', 'message' => 'Avatar changed.'])
        ->assertRedirect(route('profile.edit'));

    expect($user->refresh()->avatar)->toBe('destination-goteborg/crane');
});

test('a player with beta access saves the avatar of a beta game', function () {
    registerBetaAvatar();
    $user = User::factory()->betaTester()->create(['avatar' => 'general/meeple']);

    $this->actingAs($user)->patch(route('avatar.update'), ['avatar' => 'configurable-game/token'])->assertSessionHasNoErrors();

    expect($user->refresh()->avatar)->toBe('configurable-game/token');
});

test('an avatar that the player may not pick is refused', function (mixed $avatar) {
    registerBetaAvatar();
    $user = User::factory()->create(['avatar' => 'general/meeple']);

    $this->actingAs($user)->patch(route('avatar.update'), ['avatar' => $avatar])
        ->assertSessionHasErrors(['avatar' => 'Choose an avatar.']);

    expect($user->refresh()->avatar)->toBe('general/meeple');
})->with([
    'missing' => [null],
    'not a text' => [['general/pawn']],
    'unknown' => ['general/unknown'],
    'from before the namespaces' => ['crab'],
    'of a beta game' => ['configurable-game/token'],
]);

test('a guest cannot change an avatar', function () {
    $this->patch(route('avatar.update'), ['avatar' => 'general/pawn'])->assertRedirect(route('login'));
});

test('a player without an avatar can still save a name', function () {
    $user = User::factory()->create(['avatar' => null]);

    $this->actingAs($user)->patch(route('profile.update'), ['name' => 'New Name', 'email' => $user->email])->assertSessionHasNoErrors();

    expect($user->refresh())->name->toBe('New Name')->avatar->toBeNull();
});
