<?php

use App\Games\DestinationGoteborg\DestinationGoteborg;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Fixtures\Games\BrokenGame;
use Tests\Fixtures\Games\CounterGame;

it('shows the still of the light Göteborg has now', function (string $time, string $phase) {
    $this->travelTo(Carbon::parse($time, 'Europe/Stockholm'));

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('welcome')->where('lightPhase', $phase))
        ->assertSee('<link rel="preload" as="image" href="/city/'.$phase.'-wide.avif"', false)
        ->assertSee('<link rel="preload" as="image" href="/city/'.$phase.'-tall.avif"', false);
})->with([
    'noon' => ['2026-12-16 12:00', 'day'],
    'dusk' => ['2026-12-16 15:30', 'dusk'],
    'night' => ['2026-12-16 22:00', 'night'],
]);

it('preloads no still on other pages', function () {
    $this->get(route('destination-goteborg.how-to-play'))->assertOk()->assertDontSee('<link rel="preload" as="image"', false);
});

it('has no bare scene, also for a signed still address', function () {
    $this->get(URL::signedRoute('home', ['still' => 'dusk', 'top' => '11.5,57.6,12.25,57.8']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('welcome')->missing('still')->missing('top'));
});

it('never sends a game description, also when a manifest is broken', function (string $locale, array $broken) {
    config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class, ...$broken]]);

    $props = $this->withHeader('Accept-Language', $locale)->get(route('home'))->assertOk()->inertiaProps();

    expect($props['translations']['locale'])->toBe($locale)
        ->and(json_encode($props, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES))
        ->not->toContain('Claim tram and ferry lines')
        ->not->toContain('Ta spårvagns- och färjelinjer')
        ->not->toContain('Count together');
})->with(['sv', 'en'])->with([
    'every manifest reads' => [[]],
    'a manifest that throws' => [[BrokenGame::class]],
    'a class that does not exist' => [['Tests\Fixtures\Games\MissingGame']],
]);
