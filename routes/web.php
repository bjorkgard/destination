<?php

use App\Enums\LightPhase;
use App\Games\GameRegistry;
use App\Http\Controllers\Admin\BetaAccessController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\CityPositionsController;
use App\Http\Controllers\Games\AttachGamesController;
use App\Http\Controllers\LegalController;
use App\Http\Controllers\LobbyController;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\Players\PlayerController;
use App\Http\Controllers\SitePasswordController;
use App\Http\Middleware\EnsureChallengeMatchesPassword;
use App\Http\Middleware\EnsureHasHandle;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\HandleLocale;
use App\Http\Middleware\IdentifyGuest;
use App\Http\PublicPage;
use Illuminate\Http\Request;
use Illuminate\Routing\RedirectController;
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

Route::get('city/positions', [CityPositionsController::class, 'show'])->name('city.positions');

Route::get('site-password', [SitePasswordController::class, 'show'])->name('site-password.show');
Route::post('site-password', [SitePasswordController::class, 'store'])->name('site-password.store');

Route::put('language', [LocaleController::class, 'update'])->name('locale.update');

Route::get('privacy', [LegalController::class, 'privacy'])->name('legal.privacy');
Route::get('terms', [LegalController::class, 'terms'])->name('legal.terms');
Route::get('credits', [LegalController::class, 'credits'])->name('legal.credits');

Route::get('lobby', LobbyController::class)->middleware([EnsureHasHandle::class, 'throttle:lobby'])->name('lobby');

Route::middleware(['auth', 'verified', EnsureHasHandle::class])->group(function () {
    Route::get('profile', [PlayerController::class, 'own'])->name('profile');
});

// The profile's former address. 302, as T19 will send it to the lobby and a browser keeps a 301.
Route::get('dashboard', fn (Request $request) => to_route('profile', $request->query()));

Route::get('players/{handle}', [PlayerController::class, 'show'])->middleware('throttle:public-pages')->name('players.show');

// Not behind EnsureHasHandle, which would forget the page that was asked for. The page sends a player without a handle on.
Route::middleware(['auth', IdentifyGuest::class])->group(function () {
    Route::get('attach-games', [AttachGamesController::class, 'create'])->name('attach-games.create');
    Route::post('attach-games', [AttachGamesController::class, 'store'])->name('attach-games.store');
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

// The previews of the table and its parts, of the lobby and of the landing page's picture, for those who build them. No page links to them.
if (app()->environment('local', 'testing')) {
    Route::get('dev/table', fn () => Inertia::render('dev/table'))->name('dev.table');
    Route::get('dev/lobby', fn () => Inertia::render('dev/lobby'))->name('dev.lobby');
    // Evening, as the landing page is. A language in the address goes before the visitor's own, so what the middleware shared is shared again in it.
    Route::get('dev/landing', function (Request $request) {
        if (in_array($request->query('language'), HandleLocale::LOCALES, true)) {
            app()->setLocale($request->query('language'));
            Inertia::share(app(HandleInertiaRequests::class)->share($request));
        }

        return Inertia::render('dev/landing', ['pageAppearance' => 'dark']);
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
