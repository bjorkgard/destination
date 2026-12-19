<?php

use Illuminate\Routing\RedirectController;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Support\Facades\Route;

/**
 * Swedish path segments of the addresses before T09. Only the 301 redirects from those addresses and the socket check
 * alias may still use them.
 */
const SWEDISH_SEGMENTS = ['spel', 'spelare', 'flyg', 'rum', 'platser', 'lage', 'plats', 'registrera', 'sa-spelar-du', 'losenord', 'kontroll', 'sprak', 'integritet', 'villkor', 'kallor', 'stad', 'positioner'];

it('has no Swedish segment in any route but the redirects from the old addresses', function () {
    $swedish = collect(Route::getRoutes()->getRoutes())
        ->reject(fn (RouteDefinition $route) => ltrim((string) $route->getControllerClass(), '\\') === RedirectController::class
            || $route->getName() === 'site-password.check-legacy')
        ->map(fn (RouteDefinition $route) => $route->uri())
        ->filter(fn (string $uri) => array_intersect(explode('/', $uri), SWEDISH_SEGMENTS) !== [])
        ->unique()
        ->values()
        ->all();

    expect($swedish)->toBe([], 'Routes with a Swedish segment: '.implode(', ', $swedish));
});

it('sends an old platform address to its new one for good', function (string $old, string $new) {
    $this->get($old)->assertStatus(301)->assertRedirect($new);
})->with([
    'a player' => ['/spelare/Anna', '/players/Anna'],
    'a player with å ä ö' => ['/spelare/%C3%85sa-%C3%A4%C3%B6', '/players/%C3%85sa-%C3%A4%C3%B6'],
    'privacy' => ['/integritet', '/privacy'],
    'terms' => ['/villkor', '/terms'],
    'credits' => ['/kallor', '/credits'],
]);

it('does not redirect an old player address that is no handle', function (string $old) {
    $this->get($old)->assertNotFound();
})->with([
    'too short' => ['/spelare/ab'],
    'too long' => ['/spelare/'.str_repeat('a', 21)],
    'a character no handle has' => ['/spelare/an_na'],
]);

it('answers an old address without a redirect with not found', function (string $old) {
    $this->get($old)->assertNotFound();
})->with(['/losenord', '/stad/positioner', '/sprak']);
