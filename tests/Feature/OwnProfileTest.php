<?php

use App\Models\User;

test('guests are redirected to the login page', function () {
    $response = $this->get(route('profile'));
    $response->assertRedirect(route('login'));
});

test('authenticated users can visit their own profile', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $response = $this->get(route('profile'));
    $response->assertOk();
});

test('the old dashboard address redirects to the profile for now', function () {
    $this->get('/dashboard')->assertStatus(302)->assertRedirect('/profile');
});
