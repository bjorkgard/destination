<?php

use App\Http\Controllers\SitePasswordController;
use App\Http\Middleware\IdentifyGuest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

afterEach(function () {
    unset($_SERVER['APP_ENV'], $_SERVER['TRUSTED_PROXIES'], $_SERVER['REVERB_APP_ALLOWED_ORIGINS']);
    // TrustHosts sets them on the request class, which outlives the application.
    Request::setTrustedHosts([]);
});

it('sends cookies only over HTTPS and links to HTTPS in production', function (string $environment, bool $secure) {
    // The settings come from the environment, as on the server.
    $_SERVER['APP_ENV'] = $environment;
    $this->refreshApplication();
    $this->withoutVite();

    $response = $this->get(route('destination-goteborg.play.create'))->assertOk();

    foreach ([IdentifyGuest::COOKIE, 'XSRF-TOKEN', config('session.cookie')] as $name) {
        expect($response->getCookie($name, decrypt: false)?->isSecure())->toBe($secure);
    }

    expect(str_starts_with(route('destination-goteborg.play.create'), 'https://'))->toBe($secure);
})->with([
    'production' => ['production', true],
    'local' => ['local', false],
]);

it('sends the guest cookie over HTTPS only exactly when the session cookie goes so', function (bool $secure) {
    config(['session.secure' => $secure]);
    $this->withoutVite();

    $response = $this->get(route('destination-goteborg.play.create'))->assertOk();

    expect($response->getCookie(IdentifyGuest::COOKIE, decrypt: false)?->isSecure())->toBe($secure)
        ->and($response->getCookie(config('session.cookie'), decrypt: false)?->isSecure())->toBe($secure);
})->with(['secure' => true, 'not secure' => false]);

it('takes the address of a person from the proxies in TRUSTED_PROXIES only', function (string $proxies, string $remoteAddress, string $countedAddress) {
    // Set through config, not the environment: a second boot reloads .env over $_SERVER when .env names the key.
    config(['trustedproxy.proxies' => $proxies ?: null, 'site.password' => 'secret']);

    $this->withServerVariables(['REMOTE_ADDR' => $remoteAddress])->withHeader('X-Forwarded-For', '203.0.113.7')
        ->post(route('site-password.store'), ['password' => 'nope']);

    expect(RateLimiter::attempts(SitePasswordController::limitKey($countedAddress)))->toBe(1);
})->with([
    'a trusted proxy' => ['10.0.0.1,10.0.0.2', '10.0.0.2', '203.0.113.7'],
    'another address' => ['10.0.0.1', '10.0.0.9', '10.0.0.9'],
    'no proxies' => ['', '10.0.0.1', '10.0.0.1'],
]);

it('talks to MySQL in UTC, whatever the time zone of the server', function () {
    expect(DB::selectOne('select @@session.time_zone as zone')->zone)->toBe('+00:00');
})->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs MySQL.');

it('answers only to the host of APP_URL in production', function () {
    $_SERVER['APP_ENV'] = 'production';
    $this->refreshApplication();
    $this->withoutVite();
    $host = parse_url(config('app.url'), PHP_URL_HOST);

    $this->get("https://{$host}/games/destination-goteborg/play")->assertOk();
    $this->get('https://evil.example/games/destination-goteborg/play')->assertBadRequest();
    $this->get("https://evil.{$host}/games/destination-goteborg/play")->assertBadRequest();
});

it('tells browsers to send only the origin to other sites', function (string $path, int $status) {
    $this->withoutVite();

    $this->get($path)->assertStatus($status)->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
})->with([
    'a page' => ['/', 200],
    'an error' => ['/finns-inte', 404],
]);

it('lets only the site open sockets on Reverb, within limits', function () {
    expect(config('reverb.apps.apps.0'))
        ->allowed_origins->toBe([parse_url(config('app.url'), PHP_URL_HOST)])
        ->max_connections->toBe(1000)
        ->max_channels_per_connection->toBe(10)
        ->and(config('reverb.apps.apps.0.rate_limiting.enabled'))->toBeTrue();
});

it('lets the site open sockets on Reverb when the allowed origins are set but empty', function () {
    $_SERVER['REVERB_APP_ALLOWED_ORIGINS'] = '';
    $this->refreshApplication();

    expect(config('reverb.apps.apps.0.allowed_origins'))->toBe([parse_url(config('app.url'), PHP_URL_HOST)]);
});
