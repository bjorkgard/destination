<?php

use App\Games\FourFevers\Http\Controllers\FrontPageController;
use App\Games\FourFevers\Http\Controllers\MatchActionController;
use App\Games\FourFevers\Http\Controllers\MatchController;
use App\Games\FourFevers\Http\Controllers\MatchStateController;
use App\Games\FourFevers\Http\Middleware\EnsureOwnMatch;
use App\Http\Middleware\EnsureHasHandle;
use App\Http\Middleware\IdentifyGuest;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\Route;

// Loaded by GameRegistry::registerRoutes(), inside the web middleware group. Controller actions only, for route:cache.
Route::prefix('games/four-fevers')->name('four-fevers.')->group(function () {
    Route::get('/', [FrontPageController::class, 'show'])->name('show');

    Route::middleware([IdentifyGuest::class, EnsureHasHandle::class])->group(function () {
        Route::get('play', [MatchController::class, 'create'])->name('play.create');
        Route::post('play', [MatchController::class, 'store'])->middleware('throttle:new-games')->name('play.store');

        // An unknown match answers exactly as the policy does for a match that belongs to someone else.
        Route::middleware([EnsureOwnMatch::class, 'can:play,game'])->missing(fn () => throw (new AuthorizationException)->asNotFound())->group(function () {
            Route::get('matches/{game}', [MatchController::class, 'show'])->name('matches.show');
            Route::get('matches/{game}/state', [MatchStateController::class, 'show'])->middleware('throttle:game-state')->name('matches.state.show');
            Route::post('matches/{game}/actions', [MatchActionController::class, 'store'])->name('matches.actions.store');
        });
    });
});
