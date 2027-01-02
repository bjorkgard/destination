<?php

use App\Games\FourFevers\Http\Controllers\FrontPageController;
use App\Games\FourFevers\Http\Controllers\GuideController;
use App\Games\FourFevers\Http\Controllers\MapPictureController;
use App\Games\FourFevers\Http\Controllers\MatchActionController;
use App\Games\FourFevers\Http\Controllers\MatchController;
use App\Games\FourFevers\Http\Controllers\MatchForecastController;
use App\Games\FourFevers\Http\Controllers\MatchPauseController;
use App\Games\FourFevers\Http\Controllers\MatchSeatController;
use App\Games\FourFevers\Http\Controllers\MatchStateController;
use App\Games\FourFevers\Http\Controllers\RoomController;
use App\Games\FourFevers\Http\Controllers\RoomSeatController;
use App\Games\FourFevers\Http\Middleware\EnsureOwnMatch;
use App\Http\Middleware\EnsureHasHandle;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\IdentifyGuest;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\Route;

// Loaded by GameRegistry::registerRoutes(), inside the web middleware group. Controller actions only, for route:cache.
Route::prefix('games/four-fevers')->name('four-fevers.')->group(function () {
    Route::get('/', [FrontPageController::class, 'show'])->name('show');

    // They know no guest and store nothing.
    Route::middleware('throttle:public-pages')->group(function () {
        Route::get('how-to-play', [GuideController::class, 'show'])->name('how-to-play');
        Route::get('how-to-play/match', [GuideController::class, 'match'])->name('how-to-play.match');
    });

    // HandleInertiaRequests forbids the browser to keep what a player gets, because a page holds their name. A picture does not.
    Route::get('map/{file}', [MapPictureController::class, 'show'])
        ->withoutMiddleware(HandleInertiaRequests::class)
        ->where('file', '(map-(small|large)|objects|cards|front-(wide-(1280|2560)|tall-(720|1080)))\.(avif|webp)')
        ->name('map-pictures.show');

    Route::middleware([IdentifyGuest::class, EnsureHasHandle::class])->group(function () {
        Route::get('play', [MatchController::class, 'create'])->name('play.create');
        Route::post('play', [MatchController::class, 'store'])->middleware('throttle:new-games')->name('play.store');

        Route::get('rooms', [RoomController::class, 'create'])->name('rooms.create');
        Route::post('rooms', [RoomController::class, 'store'])->middleware('throttle:new-rooms')->name('rooms.store');

        Route::middleware(['throttle:room-codes', EnsureOwnMatch::class])->missing(RoomController::unknown(...))->group(function () {
            Route::get('rooms/{room:code}', [RoomController::class, 'show'])->name('rooms.show');
            Route::patch('rooms/{room:code}', [RoomController::class, 'update'])->can('host', 'room')->name('rooms.update');
            Route::post('rooms/{room:code}/seats', [RoomSeatController::class, 'store'])->name('rooms.seats.store');
            Route::delete('rooms/{room:code}/seats/{seat}', [RoomSeatController::class, 'destroy'])->name('rooms.seats.destroy');
            Route::post('rooms/{room:code}/start', [RoomController::class, 'start'])->can('host', 'room')->name('rooms.start');
        });

        // An unknown match answers exactly as the policy does for a match that belongs to someone else.
        Route::middleware([EnsureOwnMatch::class, 'can:play,game'])->missing(fn () => throw (new AuthorizationException)->asNotFound())->group(function () {
            Route::get('matches/{game}', [MatchController::class, 'show'])->name('matches.show');
            Route::get('matches/{game}/state', [MatchStateController::class, 'show'])->middleware('throttle:game-state')->name('matches.state.show');
            Route::post('matches/{game}/actions', [MatchActionController::class, 'store'])->name('matches.actions.store');
            Route::post('matches/{game}/pause', [MatchPauseController::class, 'store'])->name('matches.pause.store');
            Route::put('matches/{game}/forecast', [MatchForecastController::class, 'update'])->name('matches.forecast.update');
            Route::post('matches/{game}/seat', [MatchSeatController::class, 'store'])->name('matches.seat.store');
            Route::delete('matches/{game}/seat', [MatchSeatController::class, 'destroy'])->name('matches.seat.destroy');
        });
    });
});
