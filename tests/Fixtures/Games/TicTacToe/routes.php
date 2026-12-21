<?php

use Illuminate\Support\Facades\Route;
use Tests\Fixtures\Games\TicTacToe\Http\Controllers\PlayController;

// Loaded from the manifest inside the web middleware group. Controller actions only, for route:cache.
Route::prefix('games/tic-tac-toe')->name('tic-tac-toe.')->group(function () {
    Route::get('play', [PlayController::class, 'show'])->name('play.show');
});
