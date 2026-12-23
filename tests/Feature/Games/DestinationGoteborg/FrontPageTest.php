<?php

use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Http\Middleware\HandleLocale;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\URL;
use Inertia\Testing\AssertableInertia as Assert;

it('presents the game in the language of the visitor, from its manifest', function (string $locale, string $description) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route('destination-goteborg.show'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('destination-goteborg/pages/front')
            ->where('description', $description)
            ->where('minPlayers', 1)
            ->where('maxPlayers', 5)
            ->where('gameVersion', app(DestinationGoteborg::class)->version())
            // Game Room's own, which the page must not replace with the game's.
            ->where('version', config('app.version')));
})->with([
    'Swedish' => ['sv', 'Ta spårvagns- och färjelinjer över Göteborg och knyt ihop stationerna på dina resor.'],
    'English' => ['en', 'Claim tram and ferry lines across Göteborg and link the stations on your trips.'],
]);

it('shows and preloads the still of the light Göteborg has now', function (string $time, string $phase) {
    $this->travelTo(Carbon::parse($time, 'Europe/Stockholm'));

    $this->get(route('destination-goteborg.show'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('lightPhase', $phase))
        ->assertSee('<link rel="preload" as="image" href="/city/'.$phase.'-wide.avif"', false)
        ->assertSee('<link rel="preload" as="image" href="/city/'.$phase.'-tall.avif"', false);
})->with([
    'noon' => ['2026-12-16 12:00', 'day'],
    'dusk' => ['2026-12-16 15:30', 'dusk'],
    'night' => ['2026-12-16 22:00', 'night'],
]);

it('renders the bare scene for a signed still address only', function () {
    $this->get(URL::signedRoute('destination-goteborg.show', ['still' => 'night']))
        ->assertInertia(fn (Assert $page) => $page->where('still', 'night')->where('top', null));

    $this->get(route('destination-goteborg.show', ['still' => 'night']))
        ->assertInertia(fn (Assert $page) => $page->where('still', null));

    $this->get(URL::signedRoute('destination-goteborg.show', ['still' => 'noon']))
        ->assertInertia(fn (Assert $page) => $page->where('still', null));
});

it('looks straight down on a box only for a signed address', function () {
    $parameters = ['still' => 'dusk', 'top' => '11.5,57.6,12.25,57.8'];

    $this->get(URL::signedRoute('destination-goteborg.show', $parameters))
        ->assertInertia(fn (Assert $page) => $page->where('top', [11.5, 57.6, 12.25, 57.8]));

    $this->get(route('destination-goteborg.show', $parameters))
        ->assertInertia(fn (Assert $page) => $page->where('top', null));
});

it('is dark from the server on, also for a player who chose Light', function () {
    $response = $this->withUnencryptedCookies(['appearance' => 'light'])
        ->get(route('destination-goteborg.show'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('pageAppearance', 'dark'));

    expect($response->getContent())->toMatch('/<html[^>]* class="dark"/');
});

it('stores nothing and sets no guest cookie', function () {
    $writes = [];
    DB::listen(function ($query) use (&$writes) {
        if (! str_starts_with(strtolower(ltrim($query->sql)), 'select')) {
            $writes[] = $query->sql;
        }
    });

    $this->get(route('destination-goteborg.show'))->assertOk()->assertCookieMissing('guest');

    expect($writes)->toBe([]);
});

it('has no rate limit, as a whole school shares one address', function () {
    $middleware = Route::getRoutes()->getByName('destination-goteborg.show')->gatherMiddleware();

    expect(array_filter($middleware, fn (string $name) => str_starts_with($name, 'throttle')))->toBe([]);
});

it('is behind the site password', function () {
    config(['site.password' => 'secret']);

    $this->get(route('destination-goteborg.show'))->assertRedirect(route('site-password.show'));
});
