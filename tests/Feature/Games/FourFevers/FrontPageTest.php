<?php

use App\Games\FourFevers\FourFevers;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

// Unlike Destination Göteborg, which TestCase plays as released, Four Fevers runs here as the beta game it is.

it('answers a guest with 404', function () {
    $this->get(route('four-fevers.show'))->assertNotFound();
});

it('answers a user without beta access with 404', function () {
    $this->actingAs(User::factory()->create())->get(route('four-fevers.show'))->assertNotFound();
});

it('shows the front page to a user with beta access, in their language', function (string $locale, string $description) {
    $this->actingAs(User::factory()->betaTester()->create())->get(route('four-fevers.show'), ['Accept-Language' => $locale])
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('four-fevers/pages/front')
            ->where('description', $description)
            ->where('gameVersion', app(FourFevers::class)->version()));
})->with([
    'English' => ['en', 'Hold back four diseases together in a game that is still being built and cannot be played yet.'],
    'Swedish' => ['sv', 'Håll tillbaka fyra sjukdomar tillsammans i ett spel som fortfarande byggs och inte går att spela än.'],
]);

it('is listed in the lobby for a user with beta access', function () {
    $this->artisan('games:sync')->assertSuccessful();

    $this->actingAs(User::factory()->betaTester()->create())->get(route('lobby'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('games', fn ($games) => collect($games)->pluck('name')->contains('Four Fevers')));
});

it('is not listed in the lobby without beta access', function (bool $signedIn) {
    $this->artisan('games:sync')->assertSuccessful();

    if ($signedIn) {
        $this->actingAs(User::factory()->create());
    }

    $this->get(route('lobby'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('games', fn ($games) => ! collect($games)->pluck('name')->contains('Four Fevers')));
})->with(['a guest' => false, 'a signed-in user without access' => true]);
