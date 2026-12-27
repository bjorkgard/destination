<?php

use App\Games\Contracts\GameManifest;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\GameRegistry;
use App\Games\UnknownGame;
use App\Http\Middleware\EnsureGameIsVisible;
use App\Models\BoardGame;
use Illuminate\Http\Request;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Routing\RouteCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Tests\Fixtures\Games\ChatGame;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\Fixtures\Games\KeylessGame;
use Tests\Fixtures\Games\NotAGame;
use Tests\Fixtures\Games\SharedResultGame;
use Tests\Fixtures\Games\UnbuildableGame;
use Tests\Fixtures\Games\UnroutableGame;

/**
 * The catalog row of the configurable game, which is registered with this slug.
 */
function configurableRow(string $slug = 'configurable-game'): BoardGame
{
    app()->instance(ConfigurableGame::class, new ConfigurableGame(slug: $slug));
    config(['games.manifests' => [ConfigurableGame::class]]);

    return BoardGame::factory()->make(['key' => 'configurable-game', 'slug' => $slug]);
}

it('finds a game by key while other manifests are broken, and logs each broken one', function () {
    Log::spy();
    config(['games.manifests' => [UnbuildableGame::class, KeylessGame::class, DestinationGoteborg::class]]);

    expect(app(GameRegistry::class)->forKey('destination-goteborg'))->toBeInstanceOf(DestinationGoteborg::class);

    foreach ([UnbuildableGame::class, KeylessGame::class] as $class) {
        Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => $context['class'] === $class
            && $context['exception'] instanceof RuntimeException)->once();
    }
});

it('logs a broken manifest once in a request, however often the games are asked for', function () {
    Log::spy();
    config(['games.manifests' => ['Tests\Fixtures\Games\MissingGame', UnbuildableGame::class, KeylessGame::class]]);

    app(GameRegistry::class)->visibleKeys(null);
    (new GameRegistry(app()))->visibleKeys(null);

    Log::shouldHaveReceived('warning')->times(3);
});

it('tells whether the team of a game shares the result, also while other manifests are broken', function () {
    config(['games.manifests' => [UnbuildableGame::class, KeylessGame::class, DestinationGoteborg::class, SharedResultGame::class]]);

    expect(app(GameRegistry::class)->hasSharedResult(SharedResultGame::KEY))->toBeTrue()
        ->and(app(GameRegistry::class)->hasSharedResult('destination-goteborg'))->toBeFalse()
        ->and(app(GameRegistry::class)->hasSharedResult('gone-game'))->toBeFalse()
        // The key of the game whose manifest throws.
        ->and(app(GameRegistry::class)->hasSharedResult('configurable-game'))->toBeFalse();
});

it('tells whether a game has a chat, also while other manifests are broken', function () {
    config(['games.manifests' => [UnbuildableGame::class, KeylessGame::class, DestinationGoteborg::class, ChatGame::class]]);

    expect(app(GameRegistry::class)->hasChat(ChatGame::KEY))->toBeTrue()
        ->and(app(GameRegistry::class)->hasChat('destination-goteborg'))->toBeFalse()
        ->and(app(GameRegistry::class)->hasChat('gone-game'))->toBeFalse();
});

it('names the key and the fix when no game has the key', function () {
    expect(fn () => app(GameRegistry::class)->forKey('gone-game'))->toThrow(function (UnknownGame $exception) {
        expect($exception->key)->toBe('gone-game')
            ->and($exception->getMessage())->toBe('No game registered for board_game_key `gone-game`: add its manifest class to `games.manifests` in config/games.php, then run `php artisan config:cache`, `php artisan route:cache` and `php artisan games:sync`');
    });
});

it('answers a request for a game that is not registered with not found, and logs the key', function () {
    Log::spy();
    Route::get('test/unknown-game', fn () => app(GameRegistry::class)->forKey('gone-game'));

    $this->get('test/unknown-game')->assertNotFound();

    Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => $context === ['board_game_key' => 'gone-game'])->once();
});

it('registers the routes of every readable game, and logs and skips each game whose file it cannot give', function () {
    Log::spy();
    Route::setRoutes(new RouteCollection);
    app()->instance(ConfigurableGame::class, new ConfigurableGame(routesFile: '/nowhere/routes.php'));
    config(['games.manifests' => [
        'Tests\Fixtures\Games\MissingGame',
        NotAGame::class,
        UnbuildableGame::class,
        UnroutableGame::class,
        ConfigurableGame::class,
        DestinationGoteborg::class,
    ]]);

    app(GameRegistry::class)->registerRoutes();

    $middleware = collect(Route::getRoutes()->getRoutes())->map(fn (RouteDefinition $route) => $route->gatherMiddleware()[0]);
    expect($middleware->unique()->all())->toBe([EnsureGameIsVisible::class.':destination-goteborg'])
        ->and(Route::getRoutes()->match(Request::create('games/destination-goteborg/play'))->getName())->toBe('destination-goteborg.play.create');

    foreach ([
        'Tests\Fixtures\Games\MissingGame' => '[class.missing]',
        NotAGame::class => '[class.contract]',
        UnbuildableGame::class => '[class.unresolvable]',
        UnroutableGame::class => '[manifest.error]',
        ConfigurableGame::class => '[routes.missing]',
    ] as $class => $code) {
        Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => str_starts_with($message, "{$code} {$class}: ")
            && str_ends_with($message, 'games:sync rejects this deploy.')
            && $context['class'] === $class)->once();
    }

    Log::shouldHaveReceived('warning')->withArgs(fn (string $message) => str_contains($message, ' is not a file. Fix: create the file. '))->once();
});

it('gives every game of config/games.php a front page', function () {
    $registry = app(GameRegistry::class);

    $failures = collect($registry->manifests())
        ->filter(fn (GameManifest $manifest) => $registry->frontPage(BoardGame::factory()->make(['key' => $manifest->key(), 'slug' => $manifest->slug()])) === null)
        ->map(fn (GameManifest $manifest) => $manifest::class." has no front page \"{$manifest->slug()}.show\" at GET games/{$manifest->slug()}. Add to the group in its routes file: Route::get('/', [PlayController::class, 'show'])->name('show');");

    expect($failures->implode("\n"))->toBe('');
});

it('gives the address of a front page, also with cached routes', function () {
    $game = configurableRow();
    Route::get('games/configurable-game', fn () => 'front')->name('configurable-game.show');
    Route::getRoutes()->refreshNameLookups();

    expect(app(GameRegistry::class)->frontPage($game))->toBe(url('games/configurable-game'));

    Route::setCompiledRoutes(Route::getRoutes()->compile());

    expect(app(GameRegistry::class)->frontPage($game))->toBe(url('games/configurable-game'));
});

it('gives no front page and logs why when the route is wrong', function (string $slug, ?Closure $register) {
    Log::spy();
    $game = configurableRow($slug);
    $register?->__invoke();
    Route::getRoutes()->refreshNameLookups();

    expect(app(GameRegistry::class)->frontPage($game))->toBeNull();

    Log::shouldHaveReceived('warning')->once()->with(
        '[routes.show] '.ConfigurableGame::class.": no GET route \"{$slug}.show\" without parameters. Fix: add it to the game's routes file, see docs/adding-a-game.md",
        ['class' => ConfigurableGame::class],
    );
})->with([
    'missing' => ['configurable-game', null],
    'POST only' => ['configurable-game', fn () => Route::post('games/configurable-game', fn () => 'front')->name('configurable-game.show')],
    'a required parameter' => ['configurable-game', fn () => Route::get('games/configurable-game/{level}', fn () => 'front')->name('configurable-game.show')],
    'a platform route of the same name' => ['site-password', null],
]);

it('gives the address of a match or a room, also with cached routes', function () {
    $game = configurableRow();
    Route::get('games/configurable-game/rooms/{room:code}', fn () => 'room')->name('configurable-game.rooms.show');
    Route::getRoutes()->refreshNameLookups();

    expect(app(GameRegistry::class)->pageFor($game, 'rooms.show', 'ABC234'))->toBe(url('games/configurable-game/rooms/ABC234'));

    Route::setCompiledRoutes(Route::getRoutes()->compile());

    expect(app(GameRegistry::class)->pageFor($game, 'rooms.show', 'ABC234'))->toBe(url('games/configurable-game/rooms/ABC234'));
});

it('gives no address of a match and logs why when the route is wrong', function (?string $method, string $uri) {
    Log::spy();
    $game = configurableRow();

    if ($method !== null) {
        Route::match($method, $uri, fn () => 'match')->name('configurable-game.matches.show');
        Route::getRoutes()->refreshNameLookups();
    }

    expect(app(GameRegistry::class)->pageFor($game, 'matches.show', 'an-id'))->toBeNull();

    Log::shouldHaveReceived('warning')->once()->with(
        '[routes.matches.show] '.ConfigurableGame::class.": no GET route \"configurable-game.matches.show\" under \"games/configurable-game/\" with exactly one parameter. Fix: add it to the game's routes file, see docs/adding-a-game.md",
        ['class' => ConfigurableGame::class],
    );
})->with([
    'missing' => [null, ''],
    'POST only' => ['POST', 'games/configurable-game/matches/{game}'],
    'no parameter' => ['GET', 'games/configurable-game/matches'],
    'two parameters' => ['GET', 'games/configurable-game/matches/{game}/{seat}'],
    'outside the game' => ['GET', 'games/configurable-game-2/matches/{game}'],
]);

it('gives no address and logs why when the value does not fill the route', function (string $uri, string $value) {
    Log::spy();
    $game = configurableRow();
    Route::get($uri, fn () => 'match')->name('configurable-game.matches.show');
    Route::getRoutes()->refreshNameLookups();

    expect(app(GameRegistry::class)->pageFor($game, 'matches.show', $value))->toBeNull();

    Log::shouldHaveReceived('warning')->once()->with(
        '[routes.matches.show] '.ConfigurableGame::class.': GET route "configurable-game.matches.show" gives no address for the value. Fix: give it one parameter and no optional one, and a value that is not empty, see docs/adding-a-game.md',
        ['class' => ConfigurableGame::class],
    );
})->with([
    'an optional parameter before the required one' => ['games/configurable-game/{season?}/matches/{game}', 'an-id'],
    'an empty value' => ['games/configurable-game/matches/{game}', ''],
]);

it('gives no address of a game whose manifest throws, and still gives that of the next game', function (string $class) {
    Log::spy();
    config(['games.manifests' => [$class, DestinationGoteborg::class]]);
    Route::get('games/configurable-game', fn () => 'front')->name('configurable-game.show');
    Route::getRoutes()->refreshNameLookups();
    $broken = BoardGame::factory()->make(['key' => 'configurable-game', 'slug' => 'configurable-game']);
    $next = BoardGame::factory()->make(['key' => 'destination-goteborg', 'slug' => 'destination-goteborg']);

    expect(app(GameRegistry::class)->frontPage($broken))->toBeNull()
        ->and(app(GameRegistry::class)->frontPage($next))->toBe(url('games/destination-goteborg'));

    Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $message) => str_starts_with($message, '[routes.show] configurable-game: '));
})->with([KeylessGame::class, UnbuildableGame::class]);

it('logs a wrong route once for each game and route name, whichever registry is asked', function () {
    Log::spy();
    $game = configurableRow();

    foreach ([app(GameRegistry::class), app(GameRegistry::class)] as $registry) {
        $registry->frontPage($game);
        $registry->pageFor($game, 'matches.show', 'an-id');
        $registry->pageFor($game, 'matches.show', 'another-id');
    }

    foreach (['[routes.show]', '[routes.matches.show]'] as $code) {
        Log::shouldHaveReceived('warning')->withArgs(fn (string $message) => str_starts_with($message, $code))->once();
    }
});
