<?php

use App\Games\DestinationGoteborg\Http\Controllers\RoomController;
use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;

it('answers a limited visit to a closure route with the usual 429', function () {
    Route::middleware(['web', 'throttle:1,1'])->get('limited-closure', fn () => 'ok');

    $this->get('limited-closure')->assertOk();
    $this->get('limited-closure')->assertTooManyRequests()->assertSee('<title>Too Many Requests</title>', false);
});

it('answers a limited visit to a controller that does not answer limited visits with the usual 429', function () {
    RateLimiter::for('public-pages', fn () => Limit::perMinute(1));
    $player = User::factory()->create(['profile_is_public' => true]);

    $this->get(route('players.show', $player->handle))->assertOk();
    $this->get(route('players.show', $player->handle))->assertTooManyRequests()->assertSee('<title>Too Many Requests</title>', false);
});

it('answers with the usual 429 when the controller has no page for that limited visit', function () {
    Route::middleware(['web', 'throttle:1,1'])->get('limited-room-action', [RoomController::class, 'create']);

    $this->get('limited-room-action')->assertOk();
    $this->get('limited-room-action')->assertTooManyRequests()->assertSee('<title>Too Many Requests</title>', false);
});
