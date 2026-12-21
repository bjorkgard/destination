<?php

use App\Http\Controllers\SitePasswordController;
use App\Models\User;
use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->withoutVite();
    config(['site.password' => 'secret']);
});

/**
 * The cookie that the right password gives.
 */
function siteAccessCookie(string $password = 'secret', ?int $issuedAt = null): string
{
    $issuedAt ??= time();

    return $issuedAt.'.'.hash_hmac('sha256', $issuedAt.'|'.$password, config('app.key'));
}

it('lets everyone in while the password is empty', function (?string $empty) {
    config(['site.password' => $empty]);

    $this->get(route('home'))->assertOk()->assertHeaderMissing('X-Robots-Tag');
    $this->get(route('destination-goteborg.rooms.create'))->assertOk();
    $this->get(route('site-password.show'))->assertRedirect(route('home'));
})->with([[''], [null]]);

it('sends every page and action to the password page', function (string $method, string $uri) {
    $this->call($method, $uri)->assertRedirect(route('site-password.show'));
})->with([
    ['GET', '/'],
    ['GET', '/games/destination-goteborg/play'],
    ['GET', '/games/destination-goteborg/rooms'],
    ['GET', '/games/destination-goteborg/rooms/ABC234'],
    ['GET', '/login'],
    ['GET', '/dashboard'],
    ['POST', '/games/destination-goteborg/play'],
    ['POST', '/games/destination-goteborg/rooms'],
    ['GET', '/games/destination-goteborg/matches/1/state'],
    ['POST', '/games/destination-goteborg/matches/1/actions'],
    ['POST', '/games/destination-goteborg/matches/1/seat'],
    ['DELETE', '/games/destination-goteborg/matches/1/seat'],
]);

it('answers a request for JSON with 401', function () {
    $this->getJson('/games/destination-goteborg/matches/1/state')->assertUnauthorized();
});

it('leaves the health check open', function () {
    $this->get('/up')->assertOk();
});

it('shows the password page, and says not to index it', function () {
    $response = $this->get(route('site-password.show'))->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow');

    expect($response->inertiaPage()['component'])->toBe('site-password');
});

it('says not to index any answer while the gate is on', function () {
    $this->get('/games/destination-goteborg/play')->assertHeader('X-Robots-Tag', 'noindex, nofollow');
    $this->withCredentials()->withCookie('site_access', siteAccessCookie())->get('/games/destination-goteborg/play')->assertOk()
        ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
});

it('keeps a wrong password out', function () {
    $this->post(route('site-password.store'), ['password' => 'nope'])
        ->assertSessionHasErrors(['password' => 'That password is not right.'])
        ->assertCookieMissing('site_access');
    $this->post(route('site-password.store'))->assertSessionHasErrors('password');
});

it('lets the right password in for 30 days', function () {
    $this->freezeTime();

    $response = $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(route('home'));

    $cookie = $response->getCookie('site_access');
    $sent = $response->getCookie('site_access', decrypt: false);
    expect($cookie->getValue())->toBe(siteAccessCookie())
        ->and($cookie->getValue())->not->toContain('secret')
        ->and($sent->getValue())->not->toBe($cookie->getValue())
        ->and($sent->isHttpOnly())->toBeTrue()
        ->and($sent->getExpiresTime())->toBe(now()->addDays(30)->getTimestamp());

    $this->withCredentials()->withCookie('site_access', $cookie->getValue())->get('/games/destination-goteborg/play')->assertOk();
});

it('refuses a cookie older than 30 days, and one from the future', function () {
    $this->freezeTime();

    $this->withCredentials()->withCookie('site_access', siteAccessCookie(issuedAt: now()->subDays(30)->subSecond()->getTimestamp()))
        ->get('/games/destination-goteborg/play')->assertRedirect(route('site-password.show'));
    $this->withCredentials()->withCookie('site_access', siteAccessCookie(issuedAt: now()->addMinute()->getTimestamp()))
        ->get('/games/destination-goteborg/play')->assertRedirect(route('site-password.show'));
    $this->withCredentials()->withCookie('site_access', siteAccessCookie(issuedAt: now()->subDays(29)->getTimestamp()))
        ->get('/games/destination-goteborg/play')->assertOk();
    // The time cannot be changed without the password.
    $this->withCredentials()->withCookie('site_access', time().'.'.hash_hmac('sha256', 'x', config('app.key')))
        ->get('/games/destination-goteborg/play')->assertRedirect(route('site-password.show'));
});

it('says not to index a 401 or a 404 either', function () {
    $this->getJson('/games/destination-goteborg/matches/1/state')->assertUnauthorized()->assertHeader('X-Robots-Tag', 'noindex, nofollow');
    $this->withCredentials()->withCookie('site_access', siteAccessCookie())->get('/nowhere')->assertNotFound()
        ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
});

it('lands on the address that was asked for', function () {
    $this->get('/games/destination-goteborg/rooms/ABC234')->assertRedirect(route('site-password.show'));

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(url('/games/destination-goteborg/rooms/ABC234'));
});

it('does not take an action or a state request as the address to land on', function () {
    $this->post('/games/destination-goteborg/rooms');
    $this->getJson('/games/destination-goteborg/matches/1/state');

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(route('home'));
});

it('lands on the page that an action came from', function () {
    $this->delete('/games/destination-goteborg/matches/1/seat', headers: ['Referer' => url('/games/destination-goteborg/matches/1')]);

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(url('/games/destination-goteborg/matches/1'));
});

it('does not land on another site that an action came from', function (string $referer) {
    $this->post('/games/destination-goteborg/rooms', headers: ['Referer' => $referer]);

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(route('home'));
})->with([
    'another host' => ['https://example.com/games/destination-goteborg/rooms/ABC234'],
    'a host that starts the same' => ['http://localhost.example.com/games/destination-goteborg/play'],
    'another port' => ['http://localhost:8080/games/destination-goteborg/play'],
    'not an address' => ['games/destination-goteborg/rooms'],
]);

it('signs out everyone with the old password when the password changes', function () {
    config(['site.password' => 'changed']);

    $this->withCredentials()->withCookie('site_access', siteAccessCookie())->get('/games/destination-goteborg/play')
        ->assertRedirect(route('site-password.show'));
    $this->withCredentials()->withCookie('site_access', siteAccessCookie('changed'))->get('/games/destination-goteborg/play')->assertOk();
});

it('stops the sixth wrong try in a minute, even with the right password', function () {
    RateLimiter::clear(SitePasswordController::limitKey('127.0.0.1'));

    foreach (range(1, 5) as $try) {
        $this->post(route('site-password.store'), ['password' => 'nope'])->assertSessionHasErrors('password');
    }

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertTooManyRequests()->assertHeader('Retry-After');
    $this->travel(61)->seconds();
    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(route('home'));
});

it('lets a socket through with the password cookie, without a session or a cookie', function () {
    config(['session.driver' => 'database']);

    $response = $this->withCredentials()->withCookie('site_access', siteAccessCookie())
        ->get(route('site-password.check'))->assertNoContent();

    expect($response->headers->getCookies())->toBeEmpty();
    $this->assertDatabaseCount('sessions', 0);
});

it('refuses a socket without a valid password cookie, never with a redirect', function (?string $cookie) {
    config(['session.driver' => 'database']);
    $this->freezeTime();

    if ($cookie !== null) {
        $this->withCredentials()->withCookie('site_access', $cookie);
    }

    $response = $this->get(route('site-password.check'))->assertUnauthorized();

    expect($response->headers->getCookies())->toBeEmpty();
    $this->assertDatabaseCount('sessions', 0);
})->with([
    'no cookie' => [null],
    'a forged cookie' => fn () => time().'.'.hash_hmac('sha256', 'x', config('app.key')),
    'an expired cookie' => fn () => siteAccessCookie(issuedAt: now()->subDays(30)->subSecond()->getTimestamp()),
]);

it('lets every socket through while the password is empty', function () {
    config(['site.password' => '']);

    $response = $this->get(route('site-password.check'))->assertNoContent();

    expect($response->headers->getCookies())->toBeEmpty();
});

it('answers a socket at the old check address exactly as at the new one', function (?string $cookie, int $status) {
    if ($cookie !== null) {
        $this->withCredentials()->withCookie('site_access', $cookie);
    }

    expect(route('site-password.check-legacy', absolute: false))->toBe('/losenord/kontroll')
        ->and(route('site-password.check', absolute: false))->toBe('/site-password/check');
    $this->get('/losenord/kontroll')->assertStatus($status);
    $this->get('/site-password/check')->assertStatus($status);
})->with([
    'with the password cookie' => [fn () => siteAccessCookie(), 204],
    'without it' => [null, 401],
]);

it('lets a player log out after the password cookie has run out', function () {
    config(['site.password' => 'x']);
    $this->freezeTime();
    $this->actingAs(User::factory()->create());

    $this->withCredentials()->withCookie('site_access', siteAccessCookie('x', now()->subDays(30)->subSecond()->getTimestamp()))
        ->post(route('logout'))->assertRedirect(route('home'));

    $this->assertGuest();
});

it('still asks a log out for a session and the form token', function () {
    // The kernel gives the router the order. Laravel skips the form-token check in tests, so only the list proves it.
    app(Kernel::class);
    $classes = array_map(fn (string $name) => Str::before($name, ':'), Route::gatherRouteMiddleware(Route::getRoutes()->getByName('logout')));

    expect($classes)->toContain(Authenticate::class, PreventRequestForgery::class);
});

it('still sends another action with a run-out password cookie to the password page', function () {
    config(['site.password' => 'x']);
    $this->freezeTime();
    $this->actingAs(User::factory()->create());

    $this->withCredentials()->withCookie('site_access', siteAccessCookie('x', now()->subDays(30)->subSecond()->getTimestamp()))
        ->post(route('handle.store'), ['handle' => 'Anna'])->assertRedirect(route('site-password.show'));

    $this->assertAuthenticated();
});
