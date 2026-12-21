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

it('renders the bare scene for a signed still address only', function () {
    $this->get(URL::signedRoute('home', ['still' => 'night']))
        ->assertInertia(fn (Assert $page) => $page->where('still', 'night'));

    $this->get('/?still=night')
        ->assertInertia(fn (Assert $page) => $page->where('still', null));

    $this->get(URL::signedRoute('home', ['still' => 'noon']))
        ->assertInertia(fn (Assert $page) => $page->where('still', null));
});

it('looks straight down on a box only for a signed address', function () {
    $this->get(URL::signedRoute('home', ['still' => 'dusk', 'top' => '11.5,57.6,12.25,57.8']))
        ->assertInertia(fn (Assert $page) => $page->where('top', [11.5, 57.6, 12.25, 57.8]));

    $this->get('/?still=dusk&top=11.5,57.6,12.25,57.8')
        ->assertInertia(fn (Assert $page) => $page->where('top', null));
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
