<?php

use App\Http\Middleware\HandleLocale;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->withoutVite();
});

it('shows each page in Swedish and in English', function (string $route, string $locale, string $title, string $text) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route($route))
        ->assertOk()
        ->assertSee('<html lang="'.$locale.'"', false)
        ->assertInertia(fn (Assert $page) => $page->component('legal/show')
            ->where('title', $title)
            ->where('content', fn (string $content) => str_contains($content, $text)));
})->with([
    'privacy notice in Swedish' => ['legal.privacy', 'sv', 'Integritetspolicy', 'Integritetsskyddsmyndigheten'],
    'privacy notice in English' => ['legal.privacy', 'en', 'Privacy notice', 'Swedish Authority for Privacy Protection'],
    'terms in Swedish' => ['legal.terms', 'sv', 'Villkor', 'Svensk lag'],
    'terms in English' => ['legal.terms', 'en', 'Terms', 'Swedish law'],
    'credits in Swedish' => ['legal.credits', 'sv', 'Källor', 'OpenStreetMap'],
    'credits in English' => ['legal.credits', 'en', 'Credits', 'OpenStreetMap'],
    'credits of the landing picture in Swedish' => ['legal.credits', 'sv', 'Källor', 'Wood Table Worn'],
    'credits of the landing picture in English' => ['legal.credits', 'en', 'Credits', 'Wood Table Worn'],
    'credits of the felt in Swedish' => ['legal.credits', 'sv', 'Källor', 'Caban'],
    'credits of the felt in English' => ['legal.credits', 'en', 'Credits', 'Caban'],
    'credits of the paper in Swedish' => ['legal.credits', 'sv', 'Källor', 'Paper 001'],
    'credits of the paper in English' => ['legal.credits', 'en', 'Credits', 'Paper 001'],
    'credits of the card drawings in Swedish' => ['legal.credits', 'sv', 'Källor', 'OpenAI'],
    'credits of the card drawings in English' => ['legal.credits', 'en', 'Credits', 'OpenAI'],
]);

it('ends the credits with those of the landing picture, from the files of its game', function (string $locale) {
    $credits = Str::markdown(File::get(resource_path("games/destination-goteborg/landing/credits.{$locale}.md")));

    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route('legal.credits'))
        ->assertInertia(fn (Assert $page) => $page->where('content', fn (string $content) => str_ends_with($content, $credits)));
})->with(['sv', 'en']);

it('names the controller, the mail processor and every kind of data in the privacy notice', function (string $locale) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route('legal.privacy'))
        ->assertInertia(fn (Assert $page) => $page->where('content', function (string $content) {
            foreach (['Nathanael Björkgård', 'nathanael.bjorkgard@natcraft.studio', 'Postmark', 'Laravel Forge', 'DigitalOcean', 'Frankfurt', 'CC0', 'guest', 'locale', 'appearance', 'XSRF-TOKEN'] as $text) {
                expect($content)->toContain($text);
            }

            // The settings no longer have a sidebar, so the cookie is gone.
            expect($content)->not->toContain('sidebar_state');

            return true;
        }));
})->with(['sv', 'en']);

it('names every field an account needs and every browser storage key', function (string $locale, string $required) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route('legal.privacy'))
        ->assertInertia(fn (Assert $page) => $page->where('content', fn (string $content) => str_contains($content, $required)
            && str_contains($content, 'guide-offered')
            && str_contains($content, 'flight-seen')));
})->with([
    'Swedish' => ['sv', 'ange ett namn, en e-postadress, ett användarnamn, en avatar och ett lösenord'],
    'English' => ['en', 'give a name, an email address, a handle, an avatar and a password'],
]);

it('says what the chat stores, for how long, and what stays in the browser', function (string $locale, string $deletion) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route('legal.privacy'))
        ->assertInertia(fn (Assert $page) => $page->where('content', fn (string $content) => str_contains($content, $deletion)
            && str_contains($content, '<code>chat</code>')));
})->with([
    'Swedish' => ['sv', '24 timmar efter att partiet är slut'],
    'English' => ['en', '24 hours after the match ends'],
]);

it('carries the full Copernicus notice on the credits page', function (string $locale) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route('legal.credits'))
        ->assertInertia(fn (Assert $page) => $page->where('content', fn (string $content) => str_contains($content, 'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved')
            && str_contains($content, 'The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30')
            && str_contains($content, 'https://www.openstreetmap.org/copyright')));
})->with(['sv', 'en']);

it('links the terms to the privacy notice', function (string $locale) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route('legal.terms'))
        ->assertInertia(fn (Assert $page) => $page->where('content', fn (string $content) => str_contains($content, 'href="'.route('legal.privacy', absolute: false).'"')));
})->with(['sv', 'en']);

it('names no transport operator', function (string $route, string $locale) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route($route))
        ->assertInertia(fn (Assert $page) => $page->where('content', fn (string $content) => ! str_contains(mb_strtolower($content), 'västtrafik')
            && ! str_contains(mb_strtolower($content), 'vasttrafik')));
})->with(['legal.privacy', 'legal.terms', 'legal.credits'])->with(['sv', 'en']);
