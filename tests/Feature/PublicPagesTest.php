<?php

use App\Http\Middleware\HandleLocale;

beforeEach(function () {
    $this->withoutVite();
});

it('opens the landing page to everyone and to search engines while the password is empty', function () {
    config(['site.password' => '']);

    $this->get(route('home'))
        ->assertOk()
        ->assertHeaderMissing('X-Robots-Tag')
        ->assertDontSee('<meta name="robots"', false)
        ->assertSee('<meta name="description" content="Claim tram and ferry routes across the city. Play friends or bots, right in your browser.">', false)
        ->assertSee('<meta property="og:title" content="Göteborg is your board - '.config('app.name').'">', false);
});

it('describes each public page in its language, with the still of the city at dusk', function (string $route, string $locale, string $title, string $description) {
    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route($route))
        ->assertOk()
        ->assertDontSee('<meta name="robots"', false)
        ->assertSeeInOrder([
            '<meta property="og:title" content="'.$title.' - '.config('app.name').'">',
            '<meta property="og:image" content="'.url('/city/dusk-wide.webp').'">',
            '<meta property="og:image:width" content="1600">',
            '<meta property="og:image:height" content="900">',
            '<meta name="description" content="'.$description.'">',
            '<meta property="og:description" content="'.$description.'">',
            '<meta property="og:type" content="website">',
            '<meta property="og:url" content="'.route($route).'">',
        ], false);
})->with(function () {
    $swedish = 'Ta spårvagns- och båtlinjer genom hela stan. Spela mot vänner eller botar, direkt i webbläsaren.';
    $english = 'Claim tram and ferry routes across the city. Play friends or bots, right in your browser.';

    return [
        'landing page in Swedish' => ['home', 'sv', 'Göteborg är ditt spelbräde', $swedish],
        'landing page in English' => ['home', 'en', 'Göteborg is your board', $english],
        'guide in Swedish' => ['guide.show', 'sv', 'Så spelar du', $swedish],
        'guide in English' => ['guide.show', 'en', 'How to play', $english],
        'privacy notice' => ['legal.privacy', 'en', 'Privacy notice', $english],
        'terms' => ['legal.terms', 'sv', 'Villkor', $swedish],
        'credits' => ['legal.credits', 'en', 'Credits', $english],
    ];
});

it('lets search engines crawl the public pages only, and names no sitemap', function () {
    $lines = file(public_path('robots.txt'), FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);

    expect($lines)->toBe([
        'User-agent: *',
        'Allow: /',
        'Allow: /spel/sa-spelar-du',
        'Disallow: /spel/',
        'Disallow: /settings',
        'Disallow: /dashboard',
        'Disallow: /handle',
        'Disallow: /attach-games',
        'Disallow: /losenord',
        'Disallow: /stad/',
        'Disallow: /login',
        'Disallow: /register',
        'Disallow: /forgot-password',
        'Disallow: /reset-password',
        'Disallow: /two-factor-challenge',
        'Disallow: /user/',
        'Disallow: /email/',
        'Disallow: /passkeys/',
    ]);
});
