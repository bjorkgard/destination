<?php

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Http\Middleware\IdentifyGuest;
use App\Models\BoardGame;
use App\Models\User;
use Illuminate\Support\Facades\Route;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\Fixtures\Games\CounterGame;
use Tests\Fixtures\Games\PublicCounterGame;

/**
 * Register the games, put each in the catalog as games:sync does, and give those with these slugs a front page.
 *
 * @param  list<class-string<GameManifest>>  $classes
 * @param  list<string>  $frontPages
 */
function gamesToPlay(array $classes, array $frontPages = []): void
{
    config(['games.manifests' => $classes]);

    foreach ($classes as $class) {
        $manifest = app($class);
        BoardGame::query()->updateOrCreate(['key' => $manifest->key()], [
            'slug' => $manifest->slug(), 'name' => $manifest->name(), 'description' => $manifest->description(),
            'version' => $manifest->version(), 'is_beta' => $manifest->stage() !== GameStage::Released,
        ]);
    }

    foreach ($frontPages as $slug) {
        Route::get("games/{$slug}", fn () => 'front')->name("{$slug}.show");
    }

    Route::getRoutes()->refreshNameLookups();
}

it('makes a new visitor a guest and opens the only public game', function () {
    gamesToPlay([DestinationGoteborg::class]);

    $response = $this->get('/play-as-guest');

    $response->assertRedirect(route('destination-goteborg.show'));
    expect($response->getCookie(IdentifyGuest::COOKIE)?->getValue())->toMatch('/^[0-9a-f]{64}$/D');
});

it('keeps the token of a browser that is a guest already', function () {
    gamesToPlay([DestinationGoteborg::class]);
    $token = str_repeat('a1', 32);

    $this->withCookie(IdentifyGuest::COOKIE, $token)->get(route('play-as-guest'))
        ->assertRedirect(route('destination-goteborg.show'))
        ->assertCookie(IdentifyGuest::COOKIE, $token);
});

it('makes the visitor a guest and opens the lobby when there is not exactly one game to open', function (Closure $arrange) {
    $arrange();

    $response = $this->get(route('play-as-guest'));

    $response->assertRedirect(route('lobby'))->assertCookie(IdentifyGuest::COOKIE);
})->with([
    'no game' => [fn () => gamesToPlay([])],
    'two games' => [fn () => gamesToPlay([DestinationGoteborg::class, PublicCounterGame::class], ['public-counter'])],
    'one game without a front page' => [fn () => gamesToPlay([ConfigurableGame::class])],
    'only a beta game' => [fn () => gamesToPlay([CounterGame::class], ['counter-game'])],
]);

it('counts neither a beta game nor one without a front page beside the public game', function () {
    gamesToPlay([DestinationGoteborg::class, CounterGame::class, ConfigurableGame::class], ['counter-game']);

    $this->get(route('play-as-guest'))->assertRedirect(route('destination-goteborg.show'));
});

it('opens the lobby for a signed-in player', function () {
    gamesToPlay([DestinationGoteborg::class]);

    $this->actingAs(User::factory()->create())->get(route('play-as-guest'))->assertRedirect(route('lobby'));
});
