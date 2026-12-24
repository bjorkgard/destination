<?php

use App\Models\User;

beforeEach(function () {
    $this->withoutVite();
});

it('encrypts the history of an admin page, and lets no cache store it', function () {
    $response = $this->actingAs(User::factory()->admin()->create())->get(route('admin.users.index'))->assertOk();

    expect($response->inertiaPage())->toHaveKey('encryptHistory', true)
        ->and($response->headers->get('Cache-Control'))->toContain('no-store');
});

it('encrypts the history of a page for a signed-in player, and lets no cache store it', function (string $routeName) {
    $response = $this->actingAs(User::factory()->create())->get(route($routeName))->assertOk();

    expect($response->inertiaPage())->toHaveKey('encryptHistory', true)
        ->and($response->headers->get('Cache-Control'))->toContain('no-store');
})->with(['profile.edit', 'profile', 'lobby', 'home']);

it('leaves the history and the cache of a visitor as they are', function () {
    $response = $this->get(route('home'))->assertOk();

    expect($response->inertiaPage())->not->toHaveKey('encryptHistory')
        ->and($response->headers->get('Cache-Control'))->not->toContain('no-store');
});

it('encrypts the history of the limited room page for a signed-in player, and lets no cache store it', function () {
    $this->freezeTime();
    // The limit counts per guest cookie, which every browser has.
    $this->actingAs(User::factory()->create())->withCookie('guest', hash('sha256', 'Anna'));

    foreach (range(1, 10) as $ignored) {
        $this->get(route('destination-goteborg.rooms.show', 'WRONG2'))->assertNotFound();
    }

    $response = $this->get(route('destination-goteborg.rooms.show', 'WRONG2'))->assertTooManyRequests();

    expect($response->inertiaPage())->toHaveKey('encryptHistory', true)
        ->and($response->headers->get('Cache-Control'))->toContain('no-store');
});

it('clears the history on the next page after log out, only on that one, and does not encrypt it', function () {
    $this->actingAs(User::factory()->create())->post(route('logout'))->assertRedirect(route('home'));

    expect($this->get(route('home'))->inertiaPage())->toHaveKey('clearHistory', true)->not->toHaveKey('encryptHistory')
        ->and($this->get(route('home'))->inertiaPage())->not->toHaveKey('clearHistory');
});

it('clears the history after a log out that asked for JSON', function () {
    $this->actingAs(User::factory()->create())->postJson(route('logout'))->assertNoContent();

    expect($this->get(route('home'))->inertiaPage())->toHaveKey('clearHistory', true);
});

it('clears the history on the next page after the account is deleted, and only on that one', function () {
    $this->actingAs(User::factory()->create())->delete(route('profile.destroy'), ['password' => 'password'])->assertRedirect('/');

    expect($this->get(route('home'))->inertiaPage())->toHaveKey('clearHistory', true)
        ->and($this->get(route('home'))->inertiaPage())->not->toHaveKey('clearHistory');
});

it('clears the history when the next page is the site password page', function (string $method, string $routeName) {
    $this->actingAs(User::factory()->create())->call($method, route($routeName), ['password' => 'password'])->assertRedirect('/');
    config(['site.password' => 'secret']);

    $this->get(route('home'))->assertRedirect(route('site-password.show'));

    expect($this->get(route('site-password.show'))->inertiaPage())->toMatchArray(['component' => 'site-password', 'clearHistory' => true])
        ->and($this->get(route('site-password.show'))->inertiaPage())->not->toHaveKey('clearHistory');
})->with([
    'log out' => ['POST', 'logout'],
    'account deletion' => ['DELETE', 'profile.destroy'],
]);
