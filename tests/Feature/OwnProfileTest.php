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

test('the old dashboard address redirects to the profile for now, and keeps the chosen game', function () {
    $this->get('/dashboard')->assertStatus(302)->assertRedirect(route('profile'));
    $this->get('/dashboard?game=destination-goteborg')->assertRedirect(route('profile', ['game' => 'destination-goteborg']));
});

test('a signed-in player who opens a page for guests is sent to their profile', function (string $routeName) {
    $this->actingAs(User::factory()->create())->get(route($routeName))->assertRedirect(route('profile'));
})->with(['login', 'register']);
