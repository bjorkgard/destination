<?php

use App\Http\Controllers\SitePasswordController;
use Illuminate\Support\Facades\RateLimiter;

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
    $this->get(route('rooms.create'))->assertOk();
    $this->get(route('site-password.show'))->assertRedirect(route('home'));
})->with([[''], [null]]);

it('sends every page and action to the password page', function (string $method, string $uri) {
    $this->call($method, $uri)->assertRedirect(route('site-password.show'));
})->with([
    ['GET', '/'],
    ['GET', '/spel'],
    ['GET', '/spel/rum'],
    ['GET', '/spel/rum/ABC234'],
    ['GET', '/login'],
    ['GET', '/dashboard'],
    ['POST', '/spel'],
    ['POST', '/spel/rum'],
    ['GET', '/spel/1/lage'],
    ['POST', '/spel/1/actions'],
    ['POST', '/spel/1/plats'],
    ['DELETE', '/spel/1/plats'],
]);

it('answers a request for JSON with 401', function () {
    $this->getJson('/spel/1/lage')->assertUnauthorized();
});

it('leaves the health check open', function () {
    $this->get('/up')->assertOk();
});

it('shows the password page, and says not to index it', function () {
    $response = $this->get(route('site-password.show'))->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow');

    expect($response->inertiaPage()['component'])->toBe('site-password');
});

it('says not to index any answer while the gate is on', function () {
    $this->get('/spel')->assertHeader('X-Robots-Tag', 'noindex, nofollow');
    $this->withCredentials()->withCookie('site_access', siteAccessCookie())->get('/spel')->assertOk()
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

    $this->withCredentials()->withCookie('site_access', $cookie->getValue())->get('/spel')->assertOk();
});

it('refuses a cookie older than 30 days, and one from the future', function () {
    $this->freezeTime();

    $this->withCredentials()->withCookie('site_access', siteAccessCookie(issuedAt: now()->subDays(30)->subSecond()->getTimestamp()))
        ->get('/spel')->assertRedirect(route('site-password.show'));
    $this->withCredentials()->withCookie('site_access', siteAccessCookie(issuedAt: now()->addMinute()->getTimestamp()))
        ->get('/spel')->assertRedirect(route('site-password.show'));
    $this->withCredentials()->withCookie('site_access', siteAccessCookie(issuedAt: now()->subDays(29)->getTimestamp()))
        ->get('/spel')->assertOk();
    // The time cannot be changed without the password.
    $this->withCredentials()->withCookie('site_access', time().'.'.hash_hmac('sha256', 'x', config('app.key')))
        ->get('/spel')->assertRedirect(route('site-password.show'));
});

it('says not to index a 401 or a 404 either', function () {
    $this->getJson('/spel/1/lage')->assertUnauthorized()->assertHeader('X-Robots-Tag', 'noindex, nofollow');
    $this->withCredentials()->withCookie('site_access', siteAccessCookie())->get('/nowhere')->assertNotFound()
        ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
});

it('lands on the address that was asked for', function () {
    $this->get('/spel/rum/ABC234')->assertRedirect(route('site-password.show'));

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(url('/spel/rum/ABC234'));
});

it('does not take an action or a state request as the address to land on', function () {
    $this->post('/spel/rum');
    $this->getJson('/spel/1/lage');

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(route('home'));
});

it('lands on the page that an action came from', function () {
    $this->delete('/spel/1/plats', headers: ['Referer' => url('/spel/1')]);

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(url('/spel/1'));
});

it('does not land on another site that an action came from', function (string $referer) {
    $this->post('/spel/rum', headers: ['Referer' => $referer]);

    $this->post(route('site-password.store'), ['password' => 'secret'])->assertRedirect(route('home'));
})->with([
    'another host' => ['https://example.com/spel/rum/ABC234'],
    'a host that starts the same' => ['http://localhost.example.com/spel'],
    'another port' => ['http://localhost:8080/spel'],
    'not an address' => ['spel/rum'],
]);

it('signs out everyone with the old password when the password changes', function () {
    config(['site.password' => 'changed']);

    $this->withCredentials()->withCookie('site_access', siteAccessCookie())->get('/spel')
        ->assertRedirect(route('site-password.show'));
    $this->withCredentials()->withCookie('site_access', siteAccessCookie('changed'))->get('/spel')->assertOk();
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
