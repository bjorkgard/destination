<?php

use App\Http\Middleware\HandleLocale;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;

beforeEach(function () {
    $this->withoutVite();
});

it('opens the landing page to everyone and to search engines while the password is empty', function () {
    config(['site.password' => '']);
    // Without a game in the catalog, the page would say that there are none to play.
    $this->artisan('games:sync')->assertSuccessful();

    $this->get(route('home'))
        ->assertOk()
        ->assertHeaderMissing('X-Robots-Tag')
        ->assertDontSee('<meta name="robots"', false)
        ->assertSee('<meta name="description" content="Play board games in your browser, with friends or against bots. No account needed.">', false)
        ->assertSee('<meta property="og:title" content="Play board games online - '.config('app.name').'">', false);
});

it('describes the landing page in its language, with its own still', function (string $locale, string $title, string $description) {
    $this->artisan('games:sync')->assertSuccessful();
    $version = File::json(resource_path('games/destination-goteborg/landing/stills.json'))['version'];

    $this->withCookie(HandleLocale::COOKIE, $locale)
        ->get(route('home'))
        ->assertOk()
        ->assertSeeInOrder([
            '<meta property="og:title" content="'.$title.' - '.config('app.name').'">',
            '<meta property="og:image" content="'.url('/landing/destination-goteborg/table-wide-1280.webp')."?v={$version}\">",
            '<meta property="og:image:width" content="1280">',
            '<meta property="og:image:height" content="720">',
            '<meta name="description" content="'.$description.'">',
            '<meta property="og:description" content="'.$description.'">',
            '<meta property="og:url" content="'.route('home').'">',
        ], false);
})->with([
    'Swedish' => ['sv', 'Spela brädspel online', 'Spela brädspel i webbläsaren, med vänner eller mot datorn. Inget konto behövs.'],
    'English' => ['en', 'Play board games online', 'Play board games in your browser, with friends or against bots. No account needed.'],
]);

it('leads the former address of the shared picture to the picture', function () {
    $this->get('/landing/table-wide-1280.webp?v=d1a53595')
        ->assertStatus(301)
        ->assertRedirect('/landing/destination-goteborg/table-wide-1280.webp');

    expect(public_path('landing/destination-goteborg/table-wide-1280.webp'))->toBeFile()
        // The web server would answer with the file, and never ask for the redirect.
        ->and(public_path('landing/table-wide-1280.webp'))->not->toBeFile();
});

it('describes every other public page in its language, with the still of the city at dusk', function (string $route, string $locale, string $title, string $description) {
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
        'front page of the game in Swedish' => ['destination-goteborg.show', 'sv', 'Destination Göteborg', 'Ta spårvagns- och färjelinjer över Göteborg och knyt ihop stationerna på dina resor.'],
        'front page of the game in English' => ['destination-goteborg.show', 'en', 'Destination Göteborg', 'Claim tram and ferry lines across Göteborg and link the stations on your trips.'],
        'guide in Swedish' => ['destination-goteborg.how-to-play', 'sv', 'Så spelar du', $swedish],
        'guide in English' => ['destination-goteborg.how-to-play', 'en', 'How to play', $english],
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
        'Allow: /games/destination-goteborg$',
        'Allow: /games/destination-goteborg/how-to-play',
        'Allow: /games/destination-goteborg/flights/',
        'Disallow: /games/',
        'Disallow: /play-as-guest',
        'Disallow: /lobby',
        'Disallow: /settings',
        'Disallow: /dashboard',
        'Disallow: /profile',
        'Disallow: /handle',
        'Disallow: /attach-games',
        'Disallow: /site-password',
        'Disallow: /city/positions',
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

/*
 * Generated by /gstack-ship test coverage audit.
 * Value: protects=every robots.txt Allow/Disallow path names a real route; fails_when=a route is renamed and robots.txt
 * keeps the old path (the guide falls under Disallow: /games/); why_new=the test above pins the lines, not the routes;
 * seam=none; no_claim=how a crawler reads the rules
 */
it('names only addresses that exist in robots.txt', function () {
    $uris = collect(Route::getRoutes()->getRoutes())->map(fn ($route) => '/'.ltrim($route->uri(), '/'));
    $paths = collect(file(public_path('robots.txt'), FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES))
        ->filter(fn (string $line) => preg_match('/^(Allow|Disallow): \/./', $line))
        ->map(fn (string $line) => explode(': ', $line, 2)[1]);

    // A path that ends with $ is that address alone.
    $unrouted = $paths->reject(fn (string $path) => $uris->contains(
        fn (string $uri) => str_ends_with($path, '$') ? "{$uri}$" === $path : str_starts_with($uri, $path),
    ))->values()->all();

    expect($unrouted)->toBe([], 'robots.txt paths with no route: '.implode(', ', $unrouted));
});
