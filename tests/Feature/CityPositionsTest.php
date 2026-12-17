<?php

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

const TEST_TOKEN = 'test-access-token';

/**
 * Fake credentials and a token endpoint, then the given answers to the positions.
 *
 * @param  list<mixed>  $positions
 */
function fakeVasttrafik(array $positions, int $expiresIn = 3600): void
{
    config()->set('services.vasttrafik', ['client_id' => 'test-client', 'secret' => 'test-secret', 'auth_key' => 'dGVzdC1jbGllbnQ6dGVzdC1zZWNyZXQ=']);

    Http::preventStrayRequests();
    Http::fake([
        'ext-api.vasttrafik.se/token' => Http::response(['access_token' => TEST_TOKEN, 'token_type' => 'Bearer', 'expires_in' => $expiresIn]),
        'ext-api.vasttrafik.se/pr/v4/positions*' => Http::sequence($positions),
    ]);
}

/**
 * A journey as Planera Resa v4 /positions describes it.
 *
 * @return array<string, mixed>
 */
function journey(string $mode, string $line, ?float $lat = 57.7, ?float $lon = 11.95): array
{
    return [
        'detailsReference' => 'ref-'.$line,
        'name' => $line,
        'direction' => 'Somewhere',
        'latitude' => $lat,
        'longitude' => $lon,
        'line' => ['name' => $line, 'backgroundColor' => '#ffffff', 'transportMode' => $mode, 'isRealtimeJourney' => true],
        'notes' => [],
    ];
}

function upstreamCalls(string $path): int
{
    return count(Http::recorded(fn (Request $request) => str_contains($request->url(), $path)));
}

it('answers empty and calls no one without credentials', function () {
    config()->set('services.vasttrafik', ['client_id' => 'test-client', 'secret' => 'test-secret', 'auth_key' => null]);
    Http::preventStrayRequests();
    Http::fake();

    $this->getJson(route('city.positions'))
        ->assertOk()
        ->assertExactJson(['fetchedAt' => null, 'age' => null, 'vehicles' => []]);

    Http::assertNothingSent();
});

it('sends only the trams and ferries in the city, and no secret', function () {
    $this->freezeTime();
    fakeVasttrafik([Http::response([
        journey('tram', '6', 57.70812, 11.97321),
        journey('bus', '16'),
        journey('ferry', '286', 57.69511, 11.94202),
        journey('tram', '11', null, null),
    ])]);

    $response = $this->getJson(route('city.positions'))
        ->assertOk()
        ->assertExactJson([
            'fetchedAt' => now()->getTimestampMs(),
            'age' => 0,
            'vehicles' => [
                ['kind' => 'tram', 'line' => '6', 'lat' => 57.70812, 'lon' => 11.97321],
                ['kind' => 'ferry', 'line' => '286', 'lat' => 57.69511, 'lon' => 11.94202],
            ],
        ]);

    foreach ([TEST_TOKEN, 'test-client', 'test-secret', 'dGVzdC1jbGllbnQ6dGVzdC1zZWNyZXQ='] as $secret) {
        expect($response->getContent())->not->toContain($secret);
    }

    Http::assertSent(fn (Request $request) => $request->url() === 'https://ext-api.vasttrafik.se/token'
        && $request->hasHeader('Authorization', 'Basic dGVzdC1jbGllbnQ6dGVzdC1zZWNyZXQ=')
        && $request['grant_type'] === 'client_credentials');
    Http::assertSent(fn (Request $request) => str_contains($request->url(), '/pr/v4/positions?')
        && $request->hasHeader('Authorization', 'Bearer '.TEST_TOKEN)
        && str_contains($request->url(), 'lowerLeftLat=57.67&lowerLeftLong=11.86&upperRightLat=57.73&upperRightLong=12.02')
        && str_contains($request->url(), 'transportModes=tram&transportModes=ferry'));
});

it('asks upstream at most once every 10 seconds for everyone', function () {
    $this->freezeTime();
    fakeVasttrafik([Http::response([journey('tram', '6')]), Http::response([journey('tram', '7')])]);

    $this->getJson(route('city.positions'))->assertJsonPath('vehicles.0.line', '6');
    $this->travel(9)->seconds();
    $this->getJson(route('city.positions'))->assertJsonPath('vehicles.0.line', '6')->assertJsonPath('age', 9000);

    expect(upstreamCalls('/positions'))->toBe(1);

    $this->travel(2)->seconds();
    $this->getJson(route('city.positions'))->assertJsonPath('vehicles.0.line', '7')->assertJsonPath('age', 0);

    expect(upstreamCalls('/positions'))->toBe(2);
});

it('keeps the token until shortly before it expires', function () {
    $this->freezeTime();
    fakeVasttrafik(array_fill(0, 3, Http::response([journey('tram', '6')])), expiresIn: 120);

    $this->getJson(route('city.positions'));
    $this->travel(30)->seconds();
    $this->getJson(route('city.positions'));

    expect(upstreamCalls('/token'))->toBe(1)
        ->and(upstreamCalls('/positions'))->toBe(2);

    $this->travel(31)->seconds();
    $this->getJson(route('city.positions'));

    expect(upstreamCalls('/token'))->toBe(2);
});

it('answers the last good positions with their age when upstream fails', function () {
    $this->freezeTime();
    fakeVasttrafik([
        Http::response([journey('tram', '6')]),
        Http::response(['errorCode' => 8031], 503),
        Http::failedConnection(),
    ]);

    $this->getJson(route('city.positions'));
    $this->travel(11)->seconds();
    $this->getJson(route('city.positions'))->assertOk()->assertJsonPath('vehicles.0.line', '6')->assertJsonPath('age', 11000);
    $this->travel(11)->seconds();
    $this->getJson(route('city.positions'))->assertOk()->assertJsonPath('vehicles.0.line', '6')->assertJsonPath('age', 22000);

    expect(upstreamCalls('/positions'))->toBe(3);
});

it('answers empty when upstream fails with nothing kept', function () {
    fakeVasttrafik([Http::response('nope', 500)]);

    $this->getJson(route('city.positions'))
        ->assertOk()
        ->assertExactJson(['fetchedAt' => null, 'age' => null, 'vehicles' => []]);
});

it('answers empty when the token is refused', function () {
    config()->set('services.vasttrafik', ['client_id' => 'test-client', 'secret' => 'test-secret', 'auth_key' => 'wrong']);
    Http::preventStrayRequests();
    Http::fake(['ext-api.vasttrafik.se/token' => Http::response(['error' => 'invalid_client'], 401)]);

    $this->getJson(route('city.positions'))
        ->assertOk()
        ->assertExactJson(['fetchedAt' => null, 'age' => null, 'vehicles' => []]);
});

it('asks for a new token after a refused one', function () {
    fakeVasttrafik([Http::response(['message' => 'Unauthorized'], 401), Http::response([journey('tram', '6')])]);

    $this->getJson(route('city.positions'))->assertJsonPath('vehicles', []);
    $this->travel(11)->seconds();
    $this->getJson(route('city.positions'))->assertJsonPath('vehicles.0.line', '6');

    expect(upstreamCalls('/token'))->toBe(2);
});

it('asks for a new token after a forbidden one', function () {
    fakeVasttrafik([Http::response(['message' => 'Forbidden'], 403), Http::response([journey('tram', '6')])]);

    $this->getJson(route('city.positions'))->assertJsonPath('vehicles', []);
    $this->travel(11)->seconds();
    $this->getJson(route('city.positions'))->assertJsonPath('vehicles.0.line', '6');

    expect(upstreamCalls('/token'))->toBe(2);
});

it('logs the positions request when it fails', function () {
    Log::spy();
    fakeVasttrafik([Http::response('nope', 500)]);

    $this->getJson(route('city.positions'));

    Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $message, array $context) => $context['step'] === 'positions' && $context['status'] === 500);
});

it('logs the token request when it fails', function () {
    Log::spy();
    config()->set('services.vasttrafik', ['client_id' => 'test-client', 'secret' => 'test-secret', 'auth_key' => 'wrong']);
    Http::preventStrayRequests();
    Http::fake(['ext-api.vasttrafik.se/token' => Http::response(['error' => 'invalid_client'], 401)]);

    $this->getJson(route('city.positions'));

    Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $message, array $context) => $context['step'] === 'token' && $context['status'] === 401);
});
