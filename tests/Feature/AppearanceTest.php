<?php

use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->withoutVite();
});

/**
 * The page's own appearance, as the server shares it for a route. Null as the name is a request without a route.
 */
function pageAppearanceOf(?string $routeName): ?string
{
    $request = Request::create('/');
    $request->setLaravelSession(session()->driver());

    if ($routeName !== null) {
        $route = Route::getRoutes()->getByName($routeName) ?? throw new InvalidArgumentException("No route is named {$routeName}.");
        $request->setRouteResolver(fn () => $route);
    }

    return value(app(HandleInertiaRequests::class)->share($request)['pageAppearance']);
}

it('takes the appearance from the cookie', function (string $appearance) {
    $this->withUnencryptedCookie('appearance', $appearance)->get(route('legal.privacy'))
        ->assertOk()
        ->assertSee("let appearance = '{$appearance}';", escape: false);
})->with(['light', 'dark', 'system']);

it('ignores any other appearance cookie, which the visitor can write', function (string $appearance) {
    $html = $this->withUnencryptedCookie('appearance', $appearance)->get(route('legal.privacy'))->assertOk()->getContent();

    expect($html)->toContain("let appearance = 'system';")
        ->not->toContain('alert');
})->with([
    'script' => ["dark';alert(1);'"],
    'unknown' => ['alert'],
]);

it('gives a page its own appearance by its route', function (?string $routeName, ?string $pageAppearance) {
    expect(pageAppearanceOf($routeName))->toBe($pageAppearance);
})->with([
    'landing page' => ['home', 'dark'],
    'site password page' => ['site-password.show', 'dark-unless-light'],
    'a page without its own' => ['legal.privacy', null],
    'no route' => [null, null],
]);

it('gives every page in pages/auth the appearance decided for it', function () {
    $middleware = 'app/Http/Middleware/HandleInertiaRequests.php';
    // Page => route and appearance. A page that keeps the player's own choice has null, and the reason why.
    $decided = [
        'login' => ['login', 'dark-unless-light'],
        'register' => ['register', 'dark-unless-light'],
        'forgot-password' => ['password.request', 'dark-unless-light'],
        'reset-password' => ['password.reset', 'dark-unless-light'],
        'confirm-password' => ['password.confirm', 'dark-unless-light'],
        'two-factor-challenge' => ['two-factor.login', 'dark-unless-light'],
        'verify-email' => ['verification.notice', null, 'the player is logged in and has a choice of their own'],
        'choose-handle' => ['handle.create', null, 'the player is logged in and has a choice of their own'],
        'attach-games' => ['attach-games.create', null, 'the player is logged in and has a choice of their own'],
    ];
    $problems = [];

    foreach (File::files(resource_path('js/pages/auth')) as $file) {
        $page = $file->getBasename('.tsx');

        if (! isset($decided[$page])) {
            $problems[] = "resources/js/pages/auth/{$page}.tsx has no decided appearance. Add it to the table in tests/Feature/AppearanceTest.php, and its route to {$middleware} unless it keeps the player's choice.";

            continue;
        }

        [$routeName, $pageAppearance] = $decided[$page];
        $answer = pageAppearanceOf($routeName);

        if ($answer !== $pageAppearance) {
            $problems[] = "resources/js/pages/auth/{$page}.tsx (route {$routeName}) should have ".json_encode($pageAppearance).' but the server answers '.json_encode($answer).". Change {$middleware}.";
        }
    }

    expect($problems)->toBe([]);
});

it('paints the page in its own appearance from the server on', function (string $routeName, ?string $cookie, bool $isDark) {
    $response = $this->withUnencryptedCookies(array_filter(['appearance' => $cookie]))->get(route($routeName))->assertOk();

    expect(preg_match('/<html[^>]* class="dark"/', $response->getContent()))->toBe((int) $isDark);
})->with([
    'landing page, Light chosen' => ['home', 'light', true],
    'landing page, nothing chosen' => ['home', null, true],
    'log in, Light chosen' => ['login', 'light', false],
    'log in, nothing chosen' => ['login', null, true],
    'log in, Dark chosen' => ['login', 'dark', true],
    'another page, Dark chosen' => ['legal.privacy', 'dark', true],
    'another page, Light chosen' => ['legal.privacy', 'light', false],
    'another page, nothing chosen' => ['legal.privacy', null, false],
]);

it('sends the appearance of the page with the first load', function () {
    $this->get(route('home'))->assertInertia(fn (Assert $page) => $page->where('pageAppearance', 'dark'));
});
