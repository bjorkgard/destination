<?php

use App\Enums\GameStatus;
use App\Games\Contracts\GameManifest;
use App\Games\GameRegistry;
use App\Http\Middleware\EnsureGameIsVisible;
use App\Http\Middleware\EnsureHasHandle;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\HandleLocale;
use App\Http\Middleware\IdentifyGuest;
use App\Http\Middleware\RequireSitePassword;
use App\Models\Game;
use App\Models\SharedFlight;
use App\Models\User;
use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Auth\Middleware\Authorize;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\RouteCollection;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\Fixtures\Games\CounterGame;

/*
 * The counter game is beta and has an address of every kind. The games of config/games.php are registered beside it, with
 * the routes that routes/web.php gave them.
 */

beforeEach(function () {
    $registered = config('games.manifests');
    config(['games.manifests' => [CounterGame::class]]);
    Route::middleware('web')->group(fn () => app(GameRegistry::class)->registerRoutes());
    Route::getRoutes()->refreshNameLookups();
    config(['games.manifests' => [...$registered, CounterGame::class]]);
});

/**
 * A match of the counter game with a shared flight, and the path with its id, code or token filled in.
 *
 * @return array{Game, string}
 */
function counterAddress(string $path): array
{
    $game = CounterGame::createMatch(GameStatus::Playing, ['code' => 'ABC234']);
    $flight = SharedFlight::factory()->for($game->seats[0], 'seat')->create();

    return [$game, str_replace(['ID', 'TOKEN'], [$game->id, $flight->token], $path)];
}

dataset('beta addresses', [
    'the game page' => ['GET', '/games/counter-game/play', 200],
    'a match' => ['GET', '/games/counter-game/matches/ID', 200],
    'the state' => ['GET', '/games/counter-game/matches/ID/state', 200],
    'an action' => ['POST', '/games/counter-game/matches/ID/actions', 200],
    'a room code' => ['GET', '/games/counter-game/rooms/ABC234', 200],
    'an unknown room code' => ['GET', '/games/counter-game/rooms/ZZZZZZ', 404],
    'a share link' => ['GET', '/games/counter-game/flights/TOKEN', 200],
    'an old address' => ['GET', '/old-counter/ID', 301],
]);

it('answers a guest and a user without beta access with 404 on every address of a beta game', function (string $method, string $path) {
    [$game, $address] = counterAddress($path);

    $guest = $this->call($method, $address)->assertNotFound();
    $user = $this->actingAs(User::factory()->create())->call($method, $address)->assertNotFound();

    expect($guest->getContent())->not->toContain('No such counter room.')
        ->and($user->getContent())->not->toContain('No such counter room.')
        ->and($game->refresh()->state)->toBe(['count' => 0]);
})->with('beta addresses');

it('lets a user with beta access through to every address of a beta game', function (string $method, string $path, int $status) {
    [$game, $address] = counterAddress($path);

    $response = $this->actingAs(User::factory()->betaTester()->create())->call($method, $address)->assertStatus($status);

    if ($status === 404) {
        expect($response->getContent())->toBe('No such counter room.');
    }

    expect($game->refresh()->state)->toBe(['count' => $method === 'POST' ? 1 : 0]);
})->with('beta addresses');

it('answers 404 to the next poll and action once beta access is gone', function () {
    [$game, $match] = counterAddress('/games/counter-game/matches/ID');
    $tester = User::factory()->betaTester()->create();
    $this->actingAs($tester)->getJson("{$match}/state")->assertOk();

    $tester->forceFill(['has_beta_access' => false])->save();

    $this->getJson("{$match}/state")->assertNotFound();
    $this->postJson("{$match}/actions")->assertNotFound();
    expect($game->refresh()->state)->toBe(['count' => 0]);
});

it('answers a hidden page as it answers an address that does not exist', function () {
    config(['app.debug' => false]);
    $headers = ['Accept-Language' => 'sv'];

    // The page is for signed-in users, so without the check a guest would be sent to log in.
    $hidden = $this->get('/games/counter-game/play', $headers)->assertNotFound();
    $unknown = $this->get('/games/counter-game/nothing', $headers)->assertNotFound();

    expect(str_replace('counter-game/play', 'counter-game/nothing', $hidden->getContent()))->toBe($unknown->getContent());
});

it('answers a hidden JSON request as it answers an address that does not exist', function () {
    config(['app.debug' => false]);
    [, $state] = counterAddress('/games/counter-game/matches/ID/state');

    $hidden = $this->getJson($state)->assertNotFound();
    $unknown = $this->getJson('/games/counter-game/nothing')->assertNotFound();

    expect($hidden->getContent())->toBe(str_replace('games/counter-game/nothing', ltrim($state, '/'), $unknown->getContent()));
});

it('checks the access to its own game on every module route, before anything that could answer first', function () {
    // The kernel gives the router the order. Laravel skips the form-token check in tests, so only the order proves it.
    app(Kernel::class);
    $registered = Route::getRoutes();
    $manifests = array_filter(app(GameRegistry::class)->manifests(), fn (GameManifest $manifest) => $manifest->routesFile() !== null);

    foreach ($manifests as $manifest) {
        Route::setRoutes(new RouteCollection);
        require $manifest->routesFile();
        $moduleRoutes = Route::getRoutes()->getRoutes();

        expect($moduleRoutes)->not->toBeEmpty();

        foreach ($moduleRoutes as $moduleRoute) {
            $middleware = Route::gatherRouteMiddleware($registered->get($moduleRoute->methods()[0])[$moduleRoute->uri()]);
            $classes = array_map(fn (string $name) => Str::before($name, ':'), $middleware);
            $check = array_search(EnsureGameIsVisible::class.':'.$manifest->key(), $middleware, true);

            expect($check)->toBeInt("{$moduleRoute->uri()} does not check the access to {$manifest->key()}");

            $before = array_slice($classes, 0, $check);

            expect($before)->toContain(StartSession::class, RequireSitePassword::class)
                ->and(array_slice($classes, $check))->toContain(PreventRequestForgery::class, SubstituteBindings::class)
                ->and(array_intersect($before, [
                    HandleLocale::class, HandleInertiaRequests::class, IdentifyGuest::class, EnsureHasHandle::class,
                    Authenticate::class, ThrottleRequests::class, Authorize::class,
                ]))->toBe([], $moduleRoute->uri());
        }
    }
});

it('never tells the browser about beta access', function (string $routeName) {
    $this->withoutVite();

    $this->actingAs(User::factory()->betaTester()->create())->get(route($routeName))
        ->assertInertia(fn ($page) => $page->has('auth.user.email')->missing('auth.user.has_beta_access'));
})->with(['dashboard', 'profile.edit']);
