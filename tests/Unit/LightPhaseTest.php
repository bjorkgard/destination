<?php

use App\Enums\LightPhase;
use Carbon\CarbonImmutable;

// The times come from PHP's date_sun_info() for Göteborg, an independent algorithm.
it('knows the height of the sun over Göteborg', function (string $time, float $degrees) {
    expect(LightPhase::sunElevation(CarbonImmutable::parse($time)))->toEqualWithDelta($degrees, 0.3);
})->with([
    'midsummer noon' => ['2026-06-21T11:13:55Z', 55.73],
    'midwinter noon' => ['2026-12-16T11:07:41Z', 8.98],
    'sunrise' => ['2026-12-16T07:50:23Z', -0.83],
    'end of civil twilight' => ['2026-12-16T15:15:46Z', -6.0],
    'equinox sunset' => ['2026-03-20T17:25:35Z', -0.83],
]);

it('picks the light of the hour in Göteborg', function (string $time, LightPhase $phase) {
    expect(LightPhase::at(CarbonImmutable::parse($time, 'Europe/Stockholm')))->toBe($phase);
})->with([
    'a winter noon' => ['2026-12-16 12:00', LightPhase::Day],
    'a winter afternoon' => ['2026-12-16 15:30', LightPhase::Dusk],
    'a winter evening' => ['2026-12-16 20:00', LightPhase::Night],
    'a summer night' => ['2026-06-21 23:00', LightPhase::Dusk],
    'the darkest summer hour' => ['2026-06-22 01:15', LightPhase::Night],
]);
