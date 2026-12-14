<?php

use App\Http\Controllers\Games\GameActionController;
use App\Http\Controllers\Games\GameController;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

Route::get('spel', [GameController::class, 'create'])->name('games.create');
Route::post('spel', [GameController::class, 'store'])->name('games.store');

// An unknown game answers exactly as the policy does for a game that belongs to someone else.
Route::middleware('can:play,game')->missing(fn () => throw (new AuthorizationException)->asNotFound())->group(function () {
    Route::get('spel/{game}', [GameController::class, 'show'])->name('games.show');
    Route::post('spel/{game}/actions', [GameActionController::class, 'store'])->name('games.actions.store');
});

require __DIR__.'/settings.php';
