<?php

use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\GameRegistry;
use App\Games\UnknownGame;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Tests\Fixtures\Games\KeylessGame;
use Tests\Fixtures\Games\UnbuildableGame;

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
            ->and($exception->getMessage())->toBe('No game registered for board_game_key `gone-game`: add its manifest class to `games.manifests` in config/games.php, then run `php artisan config:cache` and `php artisan games:sync`');
    });
});

it('answers a request for a game that is not registered with not found, and logs the key', function () {
    Log::spy();
    Route::get('test/unknown-game', fn () => app(GameRegistry::class)->forKey('gone-game'));

    $this->get('test/unknown-game')->assertNotFound();

    Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => $context === ['board_game_key' => 'gone-game'])->once();
});
