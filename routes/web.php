<?php

use App\Games\GameRegistry;
use App\Http\Controllers\Admin\BetaAccessController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\CityPositionsController;
use App\Http\Controllers\Games\AttachGamesController;
use App\Http\Controllers\Games\ChatController;
use App\Http\Controllers\Games\ChatTypingController;
use App\Http\Controllers\LandingController;
use App\Http\Controllers\LegalController;
use App\Http\Controllers\LobbyController;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\PlayAsGuestController;
use App\Http\Controllers\Players\PlayerController;
use App\Http\Controllers\SitePasswordController;
use App\Http\LandingScenes;
use App\Http\Middleware\EnsureChallengeMatchesPassword;
use App\Http\Middleware\EnsureHasHandle;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\HandleLocale;
use App\Http\Middleware\IdentifyGuest;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Illuminate\Routing\RedirectController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', LandingController::class)->name('home');

Route::get('city/positions', [CityPositionsController::class, 'show'])->name('city.positions');

Route::get('site-password', [SitePasswordController::class, 'show'])->name('site-password.show');
Route::post('site-password', [SitePasswordController::class, 'store'])->name('site-password.store');

Route::put('language', [LocaleController::class, 'update'])->name('locale.update');

Route::get('privacy', [LegalController::class, 'privacy'])->name('legal.privacy');
Route::get('terms', [LegalController::class, 'terms'])->name('legal.terms');
Route::get('credits', [LegalController::class, 'credits'])->name('legal.credits');

Route::get('play-as-guest', PlayAsGuestController::class)->middleware(IdentifyGuest::class)->name('play-as-guest');
Route::get('lobby', LobbyController::class)->middleware([EnsureHasHandle::class, 'throttle:lobby'])->name('lobby');

Route::middleware(['auth', 'verified', EnsureHasHandle::class])->group(function () {
    Route::get('profile', [PlayerController::class, 'own'])->name('profile');
});

// The profile's former address, where logging in used to lead.
Route::get('dashboard', '\\'.RedirectController::class)->defaults('destination', '/lobby')->defaults('status', 301);

Route::get('players/{handle}', [PlayerController::class, 'show'])->middleware('throttle:public-pages')->name('players.show');

// Not behind EnsureHasHandle, which would forget the page that was asked for. The page sends a player without a handle on.
Route::middleware(['auth', IdentifyGuest::class])->group(function () {
    Route::get('attach-games', [AttachGamesController::class, 'create'])->name('attach-games.create');
    Route::post('attach-games', [AttachGamesController::class, 'store'])->name('attach-games.store');
});

// The chat of a match, for every game that has one. An unknown match is 404 too.
Route::middleware([IdentifyGuest::class, EnsureHasHandle::class, 'can:chat,game'])->missing(fn () => throw (new AuthorizationException)->asNotFound())->group(function () {
    Route::get('matches/{game}/chat', [ChatController::class, 'index'])->middleware('throttle:chat-fetches')->name('matches.chat.index');
    Route::post('matches/{game}/chat', [ChatController::class, 'store'])->middleware('throttle:chat-messages')->name('matches.chat.store');
    Route::post('matches/{game}/chat/typing', [ChatTypingController::class, 'store'])->middleware('throttle:chat-typing')->name('matches.chat.typing.store');
});

Route::middleware('admin')->prefix('admin')->name('admin.')->group(function () {
    Route::get('users', [UserController::class, 'index'])->name('users.index');
    Route::patch('users/{user}/beta-access', [BetaAccessController::class, 'update'])->whereNumber('user')->name('users.beta-access.update');
});

// The Swedish addresses before T09, for links people already shared. GET only: an old form post gets 405, not a visit.
Route::get('spelare/{handle}', '\\'.RedirectController::class)->where('handle', '[a-zA-Z0-9åäöÅÄÖ-]{3,20}')
    ->defaults('destination', '/players/{handle}')->defaults('status', 301);
Route::get('integritet', '\\'.RedirectController::class)->defaults('destination', '/privacy')->defaults('status', 301);
Route::get('villkor', '\\'.RedirectController::class)->defaults('destination', '/terms')->defaults('status', 301);
Route::get('kallor', '\\'.RedirectController::class)->defaults('destination', '/credits')->defaults('status', 301);

// The former address of the landing page's picture in link previews that people already shared. Here and not with the game's
// routes, which answer 404 until the game is released.
Route::get('landing/table-wide-1280.webp', '\\'.RedirectController::class)
    ->defaults('destination', '/landing/destination-goteborg/table-wide-1280.webp')->defaults('status', 301);

// The previews of the table and its parts, of the lobby and of the landing page's picture, for those who build them. No page links to them.
if (app()->environment('local', 'testing')) {
    Route::get('dev/table', fn () => Inertia::render('dev/table'))->name('dev.table');
    Route::get('dev/lobby', fn () => Inertia::render('dev/lobby'))->name('dev.lobby');
    // Evening, as the landing page is. A language in the address goes before the visitor's own, so what the middleware shared is shared again in it.
    Route::get('dev/landing', function (Request $request, GameRegistry $registry, LandingScenes $landingScenes) {
        if (in_array($request->query('language'), HandleLocale::LOCALES, true)) {
            app()->setLocale($request->query('language'));
            Inertia::share(app(HandleInertiaRequests::class)->share($request));
        }

        // A game in the address goes first, also a hidden one: it is for those who build that game.
        $slugs = array_filter([$request->query('game'), ...$registry->publicGames()->pluck('slug')], is_string(...));

        return Inertia::render('dev/landing', [
            'pageAppearance' => 'dark',
            'scene' => $landingScenes->props($landingScenes->of($slugs)[0]),
        ]);
    })->name('dev.landing');
}

// Each game's own routes, from its manifest.
app(GameRegistry::class)->registerRoutes();

// Fortify has registered its routes by now but takes no limiter for the first two, and a waiting two-factor login needs a check on the last two. A cached route list keeps them.
Route::getRoutes()->refreshNameLookups();
Route::getRoutes()->getByName('register.store')->middleware('throttle:register');
Route::getRoutes()->getByName('password.email')->middleware('throttle:password-email');
Route::getRoutes()->getByName('two-factor.login')->middleware(EnsureChallengeMatchesPassword::class);
Route::getRoutes()->getByName('two-factor.login.store')->middleware(EnsureChallengeMatchesPassword::class);

require __DIR__.'/settings.php';
