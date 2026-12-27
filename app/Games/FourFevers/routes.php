<?php

use App\Games\FourFevers\Http\Controllers\FrontPageController;
use Illuminate\Support\Facades\Route;

// Loaded by GameRegistry::registerRoutes(), inside the web middleware group. Controller actions only, for route:cache.
Route::prefix('games/four-fevers')->name('four-fevers.')->group(function () {
    Route::get('/', [FrontPageController::class, 'show'])->name('show');
});
