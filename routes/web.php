<?php

use App\Enums\LightPhase;
use App\Games\DestinationGoteborg\Http\Controllers\FlightController;
use App\Games\DestinationGoteborg\Http\Controllers\GameActionController;
use App\Games\DestinationGoteborg\Http\Controllers\GameController;
use App\Games\DestinationGoteborg\Http\Controllers\GameSeatController;
use App\Games\DestinationGoteborg\Http\Controllers\GameStateController;
use App\Games\DestinationGoteborg\Http\Controllers\GuideController;
use App\Games\DestinationGoteborg\Http\Controllers\RoomController;
use App\Games\DestinationGoteborg\Http\Controllers\RoomSeatController;
use App\Games\DestinationGoteborg\Http\Middleware\EnsureOwnMatch;
use App\Http\Controllers\CityPositionsController;
use App\Http\Controllers\Games\AttachGamesController;
use App\Http\Controllers\LegalController;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\Players\PlayerController;
use App\Http\Controllers\SitePasswordController;
use App\Http\Middleware\EnsureHasHandle;
use App\Http\Middleware\IdentifyGuest;
use App\Http\PublicPage;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

// The still of the city shows the light Göteborg has now. A signed ?still= is map:stills asking for the bare scene, and
// a signed ?top=west,south,east,north for it seen straight down on that box.
// A closure action, not Route::inertia with closure props: route:cache cannot export closures in route defaults.
Route::get('/', fn () => Inertia::render('welcome', [
    'lightPhase' => LightPhase::at(now())->value,
    'still' => request()->hasValidSignature() ? LightPhase::tryFrom((string) request('still'))?->value : null,
    'top' => request()->hasValidSignature() && request()->filled('top') ? array_map(floatval(...), explode(',', (string) request('top'))) : null,
])->withViewData(['og' => PublicPage::og(__('Göteborg is your board'))]))->name('home');

Route::get('stad/positioner', [CityPositionsController::class, 'show'])->name('city.positions');

Route::get('losenord', [SitePasswordController::class, 'show'])->name('site-password.show');
Route::post('losenord', [SitePasswordController::class, 'store'])->name('site-password.store');

Route::put('sprak', [LocaleController::class, 'update'])->name('locale.update');

Route::get('integritet', [LegalController::class, 'privacy'])->name('legal.privacy');
Route::get('villkor', [LegalController::class, 'terms'])->name('legal.terms');
Route::get('kallor', [LegalController::class, 'credits'])->name('legal.credits');

Route::middleware(['auth', 'verified', EnsureHasHandle::class])->group(function () {
    Route::get('dashboard', [PlayerController::class, 'own'])->name('dashboard');
});

Route::get('spelare/{handle}', [PlayerController::class, 'show'])->middleware('throttle:public-pages')->name('players.show');

Route::get('flyg/{flight}', [FlightController::class, 'show'])->middleware('throttle:public-pages')->name('flights.show');
Route::delete('flyg/{flight}', [FlightController::class, 'destroy'])->middleware('auth')->can('delete', 'flight')->name('flights.destroy');

// Before the game routes, whose {game} would take the address. It knows no guest and stores nothing.
Route::get('spel/sa-spelar-du', [GuideController::class, 'show'])->middleware('throttle:public-pages')->name('guide.show');

// Not behind EnsureHasHandle, which would forget the page that was asked for. The page sends a player without a handle on.
Route::middleware(['auth', IdentifyGuest::class])->group(function () {
    Route::get('attach-games', [AttachGamesController::class, 'create'])->name('attach-games.create');
    Route::post('attach-games', [AttachGamesController::class, 'store'])->name('attach-games.store');
});

Route::middleware([IdentifyGuest::class, EnsureHasHandle::class])->group(function () {
    Route::get('spel', [GameController::class, 'create'])->name('games.create');
    Route::post('spel', [GameController::class, 'store'])->middleware('throttle:new-games')->name('games.store');

    Route::get('spel/rum', [RoomController::class, 'create'])->name('rooms.create');
    Route::post('spel/rum', [RoomController::class, 'store'])->middleware('throttle:new-rooms')->name('rooms.store');

    Route::middleware(['throttle:room-codes', EnsureOwnMatch::class])->missing(RoomController::unknown(...))->group(function () {
        Route::get('spel/rum/{room:code}', [RoomController::class, 'show'])->name('rooms.show');
        Route::post('spel/rum/{room:code}/platser', [RoomSeatController::class, 'store'])->name('rooms.seats.store');
        Route::delete('spel/rum/{room:code}/platser/{seat}', [RoomSeatController::class, 'destroy'])->name('rooms.seats.destroy');
        Route::post('spel/rum/{room:code}/start', [RoomController::class, 'start'])->can('host', 'room')->name('rooms.start');
    });

    // An unknown game answers exactly as the policy does for a game that belongs to someone else.
    Route::middleware([EnsureOwnMatch::class, 'can:play,game'])->missing(fn () => throw (new AuthorizationException)->asNotFound())->group(function () {
        Route::get('spel/{game}', [GameController::class, 'show'])->name('games.show');
        Route::get('spel/{game}/lage', [GameStateController::class, 'show'])->middleware('throttle:game-state')->name('games.state.show');
        Route::post('spel/{game}/actions', [GameActionController::class, 'store'])->name('games.actions.store');
        Route::post('spel/{game}/plats', [GameSeatController::class, 'store'])->name('games.seat.store');
        Route::delete('spel/{game}/plats', [GameSeatController::class, 'destroy'])->name('games.seat.destroy');
        Route::post('spel/{game}/flyg', [FlightController::class, 'store'])->can('shareFlight', 'game')->middleware('throttle:new-flight-links')->name('games.flight.store');
        Route::get('spel/{game}/flyg/registrera', [FlightController::class, 'register'])->name('games.flight.register');
    });
});

// Fortify has registered its routes by now but takes no limiter for these two. A cached route list keeps them.
Route::getRoutes()->refreshNameLookups();
Route::getRoutes()->getByName('register.store')->middleware('throttle:register');
Route::getRoutes()->getByName('password.email')->middleware('throttle:password-email');

require __DIR__.'/settings.php';
