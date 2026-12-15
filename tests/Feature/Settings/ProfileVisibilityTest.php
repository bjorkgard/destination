<?php

use App\Models\User;

test('the owner makes the profile public and private again', function () {
    $user = User::factory()->create();
    $this->actingAs($user)->from(route('profile.edit'));

    $this->patch(route('profile-visibility.update'), ['profile_is_public' => true])->assertSessionHasNoErrors()->assertRedirect(route('profile.edit'));
    expect($user->refresh()->profile_is_public)->toBeTrue();

    $this->patch(route('profile-visibility.update'), ['profile_is_public' => false])->assertRedirect(route('profile.edit'));
    expect($user->refresh()->profile_is_public)->toBeFalse();
});

test('the visibility must be a yes or a no', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->patch(route('profile-visibility.update'), ['profile_is_public' => 'everyone'])->assertSessionHasErrors('profile_is_public');
    $this->patch(route('profile-visibility.update'))->assertSessionHasErrors('profile_is_public');
    expect($user->refresh()->profile_is_public)->toBeFalse();
});

test('guests cannot change a visibility', function () {
    $this->patch(route('profile-visibility.update'), ['profile_is_public' => true])->assertRedirect(route('login'));
});

test('an unverified account cannot change a visibility', function () {
    $user = User::factory()->unverified()->create();

    $this->actingAs($user)->patch(route('profile-visibility.update'), ['profile_is_public' => true])->assertRedirect(route('verification.notice'));
    expect($user->refresh()->profile_is_public)->toBeFalse();
});
