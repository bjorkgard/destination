<?php

use App\Http\Middleware\IdentifyGuest;
use Illuminate\Routing\RedirectController;
use Illuminate\Support\Facades\Route;
use Tests\Fixtures\Games\Counter\Http\Controllers\CounterController;

// One address of every kind a game can have, each with something that would answer before the game does.
Route::prefix('games/counter-game')->name('counter-game.')->group(function () {
    Route::get('play', [CounterController::class, 'page'])->middleware('auth')->name('play.show');
    Route::get('rooms/{room:code}', [CounterController::class, 'room'])->middleware([IdentifyGuest::class, 'throttle:room-codes'])
        ->missing(fn () => response('No such counter room.', 404))->name('rooms.show');
    Route::get('matches/{game}', [CounterController::class, 'match'])->name('matches.show');
    Route::get('matches/{game}/state', [CounterController::class, 'match'])->name('matches.state.show');
    Route::post('matches/{game}/actions', [CounterController::class, 'act'])->name('matches.actions.store');
    Route::get('flights/{flight}', [CounterController::class, 'flight'])->name('flights.show');
});

Route::get('old-counter/{game}', '\\'.RedirectController::class)
    ->defaults('destination', '/games/counter-game/matches/{game}')->defaults('status', 301);
