<?php

use App\Games\Contracts\GameManifest;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Http\Middleware\HandleLocale;
use App\Http\Middleware\IdentifyGuest;
use App\Models\BoardGame;
use App\Models\User;
use Dom\Element;
use Dom\HTMLDocument;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Vite;
use Illuminate\Testing\TestResponse;
use Inertia\Ssr\Gateway;
use Inertia\Ssr\Response;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Fixtures\Games\BrokenGame;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\Fixtures\Games\CounterGame;
use Tests\Fixtures\Games\PublicCounterGame;

beforeEach(function () {
    landingGames(DestinationGoteborg::class);
});

/**
 * Register the games and put each in the catalog, as games:sync does. The broken one cannot give its name.
 *
 * @param  class-string<GameManifest>  ...$classes
 */
function landingGames(string ...$classes): void
{
    config(['games.manifests' => $classes]);

    foreach ($classes as $class) {
        $manifest = app($class);
        BoardGame::query()->updateOrCreate(['key' => $manifest->key()], [
            'slug' => $manifest->slug(), 'name' => $manifest instanceof BrokenGame ? 'Broken Game' : $manifest->name(),
            'description' => $manifest->description(), 'version' => $manifest->version(), 'is_beta' => $manifest->isBeta(),
        ]);
    }
}

/** Give the games with these slugs a front page, so that they can be opened. */
function landingFrontPages(string ...$slugs): void
{
    foreach ($slugs as $slug) {
        Route::get("games/{$slug}", fn () => 'front')->name("{$slug}.show");
    }

    Route::getRoutes()->refreshNameLookups();
}

/** A second public game that can be opened. */
function secondLandingGame(): void
{
    landingGames(DestinationGoteborg::class, PublicCounterGame::class);
    landingFrontPages('public-counter');
}

/** The value of the cookie of a browser that has played as a guest. */
function landingToken(): string
{
    return str_repeat('a1', 32);
}

/** @return list<Element> What the selector finds in the HTML that the server sent. */
function inFirstScreen(TestResponse $response, string $selector): array
{
    return iterator_to_array(HTMLDocument::createFromString((string) $response->getContent(), LIBXML_NOERROR)->querySelectorAll("#app {$selector}"));
}

/** @return list<array{text: string, address: string}> The links of the first screen. */
function waysIn(TestResponse $response): array
{
    return array_map(
        fn (Element $link) => ['text' => trim($link->textContent), 'address' => (string) parse_url((string) $link->getAttribute('href'), PHP_URL_PATH)],
        inFirstScreen($response, 'a'),
    );
}

it('shows a new visitor the public games, and leaves the browser without a cookie', function () {
    $this->withHeader('Accept-Language', 'en')->get(route('home'))
        ->assertOk()
        ->assertCookieMissing(IdentifyGuest::COOKIE)
        ->assertInertia(fn (Assert $page) => $page
            ->component('landing')
            ->where('games', [[
                'slug' => 'destination-goteborg',
                'name' => 'Destination Göteborg',
                'description' => 'Claim tram and ferry lines across Göteborg and link the stations on your trips.',
                'address' => url('games/destination-goteborg'),
            ]])
            ->where('isReturningGuest', false)
            ->where('playAddress', url('games/destination-goteborg'))
            ->where('pageAppearance', 'dark')
            ->missing('lightPhase'));
});

it('describes a public game in the language of the visitor', function () {
    $this->withHeader('Accept-Language', 'sv')->get(route('home'))
        ->assertInertia(fn (Assert $page) => $page
            ->where('games.0.description', 'Ta spårvagns- och färjelinjer över Göteborg och knyt ihop stationerna på dina resor.'));
});

it('knows a browser that has played as a guest, without saying its hash', function () {
    $this->withCookie(IdentifyGuest::COOKIE, landingToken())->get(route('home'))
        ->assertOk()
        ->assertCookieMissing(IdentifyGuest::COOKIE)
        ->assertInertia(fn (Assert $page) => $page->where('isReturningGuest', true)->where('playAddress', route('lobby')))
        ->assertDontSee(hash('sha256', landingToken()))
        ->assertDontSee(landingToken());
});

it('takes a cookie that is not a token for a new visitor', function () {
    $this->withCookie(IdentifyGuest::COOKIE, 'not-a-token')->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('isReturningGuest', false)->where('playAddress', url('games/destination-goteborg')));
});

it('sends a signed-in player to the lobby, also in a browser that has played as a guest', function (bool $hasCookie) {
    $this->actingAs(User::factory()->create());

    if ($hasCookie) {
        $this->withCookie(IdentifyGuest::COOKIE, landingToken());
    }

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('isReturningGuest', false)->where('playAddress', route('lobby')));
})->with(['without a cookie' => [false], 'with a cookie' => [true]]);

it('sends a new visitor to the lobby when there is not exactly one game to play', function (Closure $arrange, int $count) {
    $arrange();

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('games', $count)->where('playAddress', route('lobby')));
})->with([
    'none' => [fn () => landingGames(), 0],
    'two' => [fn () => secondLandingGame(), 2],
]);

it('never tells about a game that is not public or cannot be opened', function (?bool $hasBetaAccess) {
    app()->instance(ConfigurableGame::class, new ConfigurableGame(slug: 'no-front-page', name: 'No Front Page', description: 'Has no address.'));
    app()->instance(BrokenGame::class, new class(key: 'broken-game') extends BrokenGame
    {
        public function isBeta(): bool
        {
            throw new RuntimeException('The beta flag is not ready.');
        }
    });
    landingGames(DestinationGoteborg::class, CounterGame::class, ConfigurableGame::class);
    config(['games.manifests' => [...config('games.manifests'), BrokenGame::class, PublicCounterGame::class, 'Tests\Fixtures\Games\MissingGame']]);
    BoardGame::factory()->create(['key' => 'broken-game', 'slug' => 'broken-game', 'name' => 'Broken Game', 'description' => 'Throws when it is read.']);
    BoardGame::factory()->retired()->create(['key' => PublicCounterGame::KEY, 'slug' => 'retired-game', 'name' => 'Retired Game', 'description' => 'Gone since long.']);
    // Each can be opened, so that only the rule for its kind hides it.
    landingFrontPages('counter-game', 'broken-game', 'retired-game');

    if ($hasBetaAccess !== null) {
        $this->actingAs(User::factory()->create(['has_beta_access' => $hasBetaAccess]));
    }

    $response = $this->get(route('home'))->assertOk()->assertInertia(fn (Assert $page) => $page->has('games', 1));

    foreach ([
        'counter-game', 'Counter Game', 'Count together', 'no-front-page', 'No Front Page', 'Has no address',
        'broken-game', 'Broken Game', 'Throws when', 'retired-game', 'Retired Game', 'Gone since',
    ] as $hidden) {
        $response->assertDontSee($hidden);
    }
})->with(['a guest' => [null], 'a player with beta access' => [true]]);

it('writes the ways in for each kind of visitor, as the page itself does', function (string $visitor) {
    // resources/js/components/landing/hero.test.ts compares the page with the same file.
    ['handle' => $handle, 'isReturningGuest' => $isReturning, 'actions' => $actions] = File::json(base_path('tests/Fixtures/landing/first-screen.json'))[$visitor];

    if ($handle !== null) {
        $this->actingAs(User::factory()->create(['handle' => $handle]));
    }

    if ($isReturning) {
        $this->withCookie(IdentifyGuest::COOKIE, landingToken());
    }

    $response = $this->withHeader('Accept-Language', 'en')->get(route('home'))->assertOk();

    // The page finds the link that had the focus by its address, character by character (hero.tsx).
    expect(array_map(fn (Element $link) => $link->getAttribute('href'), inFirstScreen($response, 'a')))
        ->toBe([$response->inertiaProps('playAddress'), ...($handle === null ? ['/login', '/register'] : [])])
        ->and(waysIn($response))->toBe($actions)
        ->and(array_map(fn (Element $heading) => $heading->textContent, inFirstScreen($response, 'h1')))->toBe(['Play board games online']);
})->with(['new', 'returning', 'signed in']);

it('leaves a page that the server rendered as it is', function () {
    $this->mock(Gateway::class)->shouldReceive('dispatch')->andReturn(new Response('', '<div id="app"><p>Rendered by the server</p></div>'));

    $response = $this->get(route('home'))->assertOk()->assertSee('Rendered by the server')->assertDontSee('<noscript', false);

    expect(inFirstScreen($response, '.landing-hero'))->toBe([]);
});

it('writes the first screen in Swedish', function () {
    $response = $this->withHeader('Accept-Language', 'sv')->withCookie(IdentifyGuest::COOKIE, landingToken())->get(route('home'));

    expect(array_column(waysIn($response), 'text'))->toBe(['Fortsätt som gäst', 'Logga in', 'Skapa konto'])
        ->and(inFirstScreen($response, 'h1')[0]->textContent)->toBe('Spela brädspel online');
});

it('greets a player without a handle by the whole name of the account', function (string $name) {
    $this->actingAs(User::factory()->create(['handle' => null, 'name' => $name]));

    $response = $this->withHeader('Accept-Language', 'en')->get(route('home'))->assertOk();

    expect(waysIn($response))->toBe([['text' => "Play as {$name}", 'address' => '/lobby']]);
})->with(['Anna <b>Andersson</b>', 'of 255 characters' => [str_repeat('Anna-', 51)]]);

it('writes the picture of the shared file, once, and preloads no still', function () {
    ['version' => $version, 'sources' => $sources] = File::json(resource_path('art/landing/stills.json'));
    $expected = [];

    foreach ($sources as ['media' => $media, 'still' => $still, 'widths' => $widths, 'sizes' => $sizes]) {
        foreach (['avif', 'webp'] as $format) {
            $expected[] = [$media, "image/{$format}", implode(', ', array_map(fn (int $width) => "/landing/table-{$still}-{$width}.{$format}?v={$version} {$width}w", $widths)), $sizes];
        }
    }

    $response = $this->get(route('home'))->assertOk()->assertDontSee('as="image"', false)->assertDontSee('/city/', false);

    expect(array_map(fn (Element $source) => [$source->getAttribute('media'), $source->getAttribute('type'), $source->getAttribute('srcset'), $source->getAttribute('sizes')], inFirstScreen($response, 'picture source')))->toBe($expected)
        ->and(array_map(fn (Element $image) => [$image->getAttribute('src'), $image->getAttribute('alt'), $image->getAttribute('fetchpriority')], inFirstScreen($response, 'img')))
        ->toBe([["/landing/table-wide-1280.webp?v={$version}", '', 'high']]);
});

// resources/js/components/landing/stills.test.ts compares the style that the page itself has with the same file.
it('gives the CSS the places that the page itself gives it', function () {
    $places = File::json(base_path('tests/Fixtures/landing/places.json'));
    $style = implode(array_map(fn (string $name, string $share) => "{$name}:{$share};", array_keys($places), $places));

    expect(inFirstScreen($this->get(route('home'))->assertOk(), '.landing-hero')[0]->getAttribute('style'))->toBe($style);
});

it('holds the scripts back until the picture has come, in the tags and in the header', function () {
    $response = $this->get(route('home'))->assertOk();
    $html = HTMLDocument::createFromString((string) $response->getContent(), LIBXML_NOERROR);

    expect($html->querySelectorAll('link[rel=modulepreload], script[type=module]')->length)->toBe(0)
        ->and(array_map(fn (Element $script) => $script->getAttribute('src'), iterator_to_array($html->querySelectorAll('script[data-held]'))))
        ->toBe([Vite::asset('resources/js/app.tsx'), Vite::asset('resources/js/pages/landing.tsx')])
        ->and($html->querySelectorAll('link[rel=stylesheet]')->length)->toBeGreaterThan(0)
        ->and($response->headers->get('Link'))->toContain('as="style"', 'as="font"')->not->toContain('modulepreload', '.js');
});

it('holds the scripts of the dev server back too', function () {
    $hot = storage_path('framework/testing/landing.hot');
    File::ensureDirectoryExists(dirname($hot));
    File::put($hot, 'http://vite.test');
    Vite::useHotFile($hot);
    config(['inertia.ssr.enabled' => false]);

    $response = $this->get(route('home'));
    File::delete($hot);

    $response->assertSeeInOrder([
        '<script type="text/plain" src="http://vite.test/@vite/client" data-held>',
        '<script type="text/plain" src="http://vite.test/resources/js/app.tsx" data-held>',
        '<script type="text/plain" src="http://vite.test/resources/js/pages/landing.tsx" data-held>',
    ], false);
});

it('starts the scripts of every other page at once, also after the landing page', function () {
    $this->get(route('home'));
    Vite::flush();

    $response = $this->get(route('legal.privacy'))
        ->assertOk()
        ->assertDontSee('data-held', false)
        ->assertSee('<link rel="modulepreload" as="script" href="'.Vite::asset('resources/js/app.tsx').'" />', false)
        ->assertSee('<script type="module" src="'.Vite::asset('resources/js/app.tsx').'"></script>', false);

    expect($response->headers->get('Link'))->toContain('<'.Vite::asset('resources/js/app.tsx').'>; rel="modulepreload"; as="script"');
});

it('says without scripts what Game Room is and that it needs them', function (string $locale, string $about, string $needs) {
    $response = $this->withCookie(HandleLocale::COOKIE, $locale)->get(route('home'))->assertOk();
    // The parser reads the part as a browser without scripts does.
    $text = inFirstScreen($response, 'noscript')[0]->textContent;

    expect($text)->toContain($about, $needs)
        ->and(inFirstScreen($response, 'noscript a'))->toBe([])
        ->and(inFirstScreen($response, 'noscript style')[0]->textContent)->toBe('.landing-way { display: none }')
        ->and(inFirstScreen($response, 'a'))->not->toBe([])
        ->and(inFirstScreen($response, 'a:not(.landing-way, .landing-way *)'))->toBe([]);
})->with([
    'Swedish' => ['sv', 'Brädspel direkt i webbläsaren. Spela mot datorn, eller skicka en länk till vännerna och spela tillsammans. Du kan spela som gäst, utan konto.', 'Game Room behöver JavaScript för att spela. Slå på det och ladda om sidan.'],
    'English' => ['en', 'Board games in your browser. Play against bots, or send a link to your friends and play together. You can play as a guest, without an account.', 'Game Room needs JavaScript to play. Turn it on and reload the page.'],
]);

it('has the first screen on the landing page only', function () {
    $response = $this->get(route('legal.privacy'))->assertOk()->assertDontSee('<noscript', false)->assertDontSee('/landing/', false);

    expect(inFirstScreen($response, '*'))->toBe([]);
});
