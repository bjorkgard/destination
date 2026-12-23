<?php

use App\Games\DestinationGoteborg\Http\Controllers\FlightController;
use App\Games\DestinationGoteborg\Http\Controllers\FrontPageController;
use App\Games\DestinationGoteborg\Http\Controllers\GameActionController;
use App\Games\DestinationGoteborg\Http\Controllers\GameController;
use App\Games\DestinationGoteborg\Http\Controllers\GameSeatController;
use App\Games\DestinationGoteborg\Http\Controllers\GameStateController;
use App\Games\DestinationGoteborg\Http\Controllers\GuideController;
use App\Games\DestinationGoteborg\Http\Controllers\RoomController;
use App\Games\DestinationGoteborg\Http\Controllers\RoomSeatController;
use App\Games\DestinationGoteborg\Http\Middleware\EnsureOwnMatch;
use App\Http\Middleware\EnsureHasHandle;
use App\Http\Middleware\IdentifyGuest;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Routing\RedirectController;
use Illuminate\Support\Facades\Route;

// Loaded by GameRegistry::registerRoutes(), inside the web middleware group. Controller actions only, for route:cache.
Route::prefix('games/destination-goteborg')->name('destination-goteborg.')->group(function () {
    // It knows no guest and stores nothing. No rate limit, as / has none: a whole school shares one address.
    Route::get('/', [FrontPageController::class, 'show'])->name('show');

    // It knows no guest and stores nothing.
    Route::get('how-to-play', [GuideController::class, 'show'])->middleware('throttle:public-pages')->name('how-to-play');

    Route::middleware(EnsureOwnMatch::class)->group(function () {
        Route::get('flights/{flight}', [FlightController::class, 'show'])->middleware('throttle:public-pages')->name('flights.show');
        Route::delete('flights/{flight}', [FlightController::class, 'destroy'])->middleware('auth')->can('delete', 'flight')->name('flights.destroy');
    });

    Route::middleware([IdentifyGuest::class, EnsureHasHandle::class])->group(function () {
        Route::get('play', [GameController::class, 'create'])->name('play.create');
        Route::post('play', [GameController::class, 'store'])->middleware('throttle:new-games')->name('play.store');

        Route::get('rooms', [RoomController::class, 'create'])->name('rooms.create');
        Route::post('rooms', [RoomController::class, 'store'])->middleware('throttle:new-rooms')->name('rooms.store');

        Route::middleware(['throttle:room-codes', EnsureOwnMatch::class])->missing(RoomController::unknown(...))->group(function () {
            Route::get('rooms/{room:code}', [RoomController::class, 'show'])->name('rooms.show');
            Route::post('rooms/{room:code}/seats', [RoomSeatController::class, 'store'])->name('rooms.seats.store');
            Route::delete('rooms/{room:code}/seats/{seat}', [RoomSeatController::class, 'destroy'])->name('rooms.seats.destroy');
            Route::post('rooms/{room:code}/start', [RoomController::class, 'start'])->can('host', 'room')->name('rooms.start');
        });

        // An unknown game answers exactly as the policy does for a game that belongs to someone else.
        Route::middleware([EnsureOwnMatch::class, 'can:play,game'])->missing(fn () => throw (new AuthorizationException)->asNotFound())->group(function () {
            Route::get('matches/{game}', [GameController::class, 'show'])->name('matches.show');
            Route::get('matches/{game}/state', [GameStateController::class, 'show'])->middleware('throttle:game-state')->name('matches.state.show');
            Route::post('matches/{game}/actions', [GameActionController::class, 'store'])->name('matches.actions.store');
            Route::post('matches/{game}/seat', [GameSeatController::class, 'store'])->name('matches.seat.store');
            Route::delete('matches/{game}/seat', [GameSeatController::class, 'destroy'])->name('matches.seat.destroy');
            Route::post('matches/{game}/flight', [FlightController::class, 'store'])->can('shareFlight', 'game')->middleware('throttle:new-flight-links')->name('matches.flight.store');
            Route::get('matches/{game}/flight/register', [FlightController::class, 'register'])->name('matches.flight.register');
        });
    });
});

// The Swedish addresses before T09, for links people already shared. GET only: an old form post gets 405, not a visit.
Route::get('flyg/{flight}', '\\'.RedirectController::class)->where('flight', '[A-Za-z0-9]{22}')
    ->defaults('destination', '/games/destination-goteborg/flights/{flight}')->defaults('status', 301);
Route::get('spel', '\\'.RedirectController::class)
    ->defaults('destination', '/games/destination-goteborg/play')->defaults('status', 301);
Route::get('spel/rum', '\\'.RedirectController::class)
    ->defaults('destination', '/games/destination-goteborg/rooms')->defaults('status', 301);
Route::get('spel/sa-spelar-du', '\\'.RedirectController::class)
    ->defaults('destination', '/games/destination-goteborg/how-to-play')->defaults('status', 301);
Route::get('spel/rum/{code}', '\\'.RedirectController::class)->where('code', '[A-Za-z2-9]{6}')
    ->defaults('destination', '/games/destination-goteborg/rooms/{code}')->defaults('status', 301);
Route::get('spel/{game}', '\\'.RedirectController::class)->whereUuid('game')
    ->defaults('destination', '/games/destination-goteborg/matches/{game}')->defaults('status', 301);
