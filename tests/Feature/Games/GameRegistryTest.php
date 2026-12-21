<?php

use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\GameRegistry;
use App\Games\UnknownGame;
use App\Http\Middleware\EnsureGameIsVisible;
use Illuminate\Http\Request;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Routing\RouteCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\Fixtures\Games\KeylessGame;
use Tests\Fixtures\Games\NotAGame;
use Tests\Fixtures\Games\UnbuildableGame;
use Tests\Fixtures\Games\UnroutableGame;

it('finds a game by key while other manifests are broken, and logs each broken one', function () {
    Log::spy();
    config(['games.manifests' => [UnbuildableGame::class, KeylessGame::class, DestinationGoteborg::class]]);

    expect(app(GameRegistry::class)->forKey('destination-goteborg'))->toBeInstanceOf(DestinationGoteborg::class);

    foreach ([UnbuildableGame::class, KeylessGame::class] as $class) {
        Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => $context['class'] === $class
            && $context['exception'] instanceof RuntimeException)->once();
    }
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
});
