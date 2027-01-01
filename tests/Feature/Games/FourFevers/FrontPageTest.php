<?php

use App\Games\FourFevers\FourFevers;
use App\Http\Middleware\HandleLocale;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Fixtures\Games\FourFevers\PublicFourFevers;

/** The address that the page and a shared link must have for one of the pictures. */
function frontPictureAddress(string $file): string
{
    return "/games/four-fevers/map/{$file}?v=".substr(hash('xxh128', projectFile("resources/games/four-fevers/{$file}")), 0, 8);
}

// Unlike Destination Göteborg, which TestCase plays as released, Four Fevers runs here as the beta game it is.

it('answers a guest with 404', function () {
    $this->get(route('four-fevers.show'))->assertNotFound();
});

it('answers a user without beta access with 404', function () {
    $this->actingAs(User::factory()->create())->get(route('four-fevers.show'))->assertNotFound();
});

it('shows the front page to a user with beta access, in their language', function (string $locale, string $description) {
    $this->actingAs(User::factory()->betaTester()->create())->get(route('four-fevers.show'), ['Accept-Language' => $locale])
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('four-fevers/pages/front')
            ->where('description', $description)
            ->where('minPlayers', 2)
            ->where('maxPlayers', 4)
            ->where('gameVersion', app(FourFevers::class)->version())
            // Game Room's own, which the page must not replace with the game's.
            ->where('version', config('app.version')));
})->with([
    'English' => ['en', 'Hold back four diseases together. The whole team wins or loses against the game.'],
    'Swedish' => ['sv', 'Håll tillbaka fyra sjukdomar tillsammans. Hela laget vinner eller förlorar mot spelet.'],
]);

it('is listed in the lobby for a user with beta access', function () {
    $this->artisan('games:sync')->assertSuccessful();

    $this->actingAs(User::factory()->betaTester()->create())->get(route('lobby'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('games', fn ($games) => collect($games)->pluck('name')->contains('Four Fevers')));
});

it('is not listed in the lobby without beta access', function (bool $signedIn) {
    $this->artisan('games:sync')->assertSuccessful();

    if ($signedIn) {
        $this->actingAs(User::factory()->create());
    }

    $this->get(route('lobby'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('games', fn ($games) => ! collect($games)->pluck('name')->contains('Four Fevers')));
})->with(['a guest' => false, 'a signed-in user without access' => true]);

it('gives the page its picture in both shapes, by addresses that change with the files', function () {
    $pictures = $this->actingAs(User::factory()->betaTester()->create())->get(route('four-fevers.show'))->assertOk()->inertiaProps('pictures');

    expect($pictures)->toBe([
        'wide' => [
            'avif' => [1280 => frontPictureAddress('front-wide-1280.avif'), 2560 => frontPictureAddress('front-wide-2560.avif')],
            'webp' => [1280 => frontPictureAddress('front-wide-1280.webp'), 2560 => frontPictureAddress('front-wide-2560.webp')],
        ],
        'tall' => [
            'avif' => [720 => frontPictureAddress('front-tall-720.avif'), 1080 => frontPictureAddress('front-tall-1080.avif')],
            'webp' => [720 => frontPictureAddress('front-tall-720.webp'), 1080 => frontPictureAddress('front-tall-1080.webp')],
        ],
    ]);
});

it('is dark from the server on, also for a player who chose Light', function () {
    $response = $this->actingAs(User::factory()->betaTester()->create())
        ->withUnencryptedCookies(['appearance' => 'light'])
        ->get(route('four-fevers.show'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('pageAppearance', 'dark'));

    expect($response->getContent())->toMatch('/<html[^>]* class="dark"/');
});

it('describes itself to a shared link in its language, with its own picture, which a guest gets once it is released', function (string $locale, string $description) {
    $picture = frontPictureAddress('front-wide-1280.webp');

    $this->playAsGuest()->withCookie(HandleLocale::COOKIE, $locale)->get(route('four-fevers.show'))
        ->assertOk()
        ->assertSeeInOrder([
            '<meta property="og:title" content="Four Fevers - '.config('app.name').'">',
            '<meta property="og:image" content="'.url($picture).'">',
            '<meta property="og:image:width" content="1280">',
            '<meta property="og:image:height" content="720">',
            '<meta name="description" content="'.$description.'">',
            '<meta property="og:description" content="'.$description.'">',
            '<meta property="og:url" content="'.route('four-fevers.show').'">',
        ], false);
    $this->get($picture)->assertOk()->assertHeader('Content-Type', 'image/webp');
})->with([
    'English' => ['en', 'Hold back four diseases together. The whole team wins or loses against the game.'],
    'Swedish' => ['sv', 'Håll tillbaka fyra sjukdomar tillsammans. Hela laget vinner eller förlorar mot spelet.'],
]);

it('stores nothing and sets no guest cookie for a guest, once it is released', function () {
    // Not playAsGuest(), which sends the cookie.
    $this->app->bind(FourFevers::class, PublicFourFevers::class);
    $writes = [];
    DB::listen(function ($query) use (&$writes) {
        if (! str_starts_with(strtolower(ltrim($query->sql)), 'select')) {
            $writes[] = $query->sql;
        }
    });

    $this->get(route('four-fevers.show'))->assertOk()->assertCookieMissing('guest');

    expect($writes)->toBe([]);
});

it('leads a guest to a match with bots and to a new room, once it is released', function (string $route, string $page) {
    $this->playAsGuest()->get(route($route))
        ->assertOk()
        ->assertInertia(fn (Assert $inertia) => $inertia->component($page));
})->with([
    'Play with bots' => ['four-fevers.play.create', 'four-fevers/pages/play'],
    'Create a room' => ['four-fevers.rooms.create', 'four-fevers/pages/rooms/create'],
]);

it('leads a guest with the code of a friend to that room, once it is released', function () {
    $this->createRoom(['Eva']);
    $room = $this->createRoom(['Anna', 'Bo']);

    $this->playAsGuest('Cia')->get("/games/four-fevers/rooms/{$room->code}")
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('four-fevers/pages/rooms/show')
            ->where('status', 'open')
            ->where('code', $room->code)
            ->where('room.seats.0.name', 'Anna')
            ->where('room.seats.1.name', 'Bo'));
});

it('leads a guest with a code that no room has to the page to try again, once it is released', function () {
    $this->playAsGuest()->get('/games/four-fevers/rooms/ABC234')
        ->assertNotFound()
        ->assertInertia(fn (Assert $page) => $page
            ->component('four-fevers/pages/rooms/show')
            ->where('status', 'unknown')
            ->where('code', 'ABC234'));
});
