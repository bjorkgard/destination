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

test('the old dashboard address redirects to the lobby for good, and drops the chosen game', function (string $address) {
    $this->get($address)->assertMovedPermanently()->assertRedirect(route('lobby'));
})->with(['/dashboard', '/dashboard?game=destination-goteborg']);

test('a signed-in player who opens a page for guests is sent to the lobby', function (string $routeName) {
    $this->actingAs(User::factory()->create())->get(route($routeName))->assertRedirect(route('lobby'));
})->with(['login', 'register']);
