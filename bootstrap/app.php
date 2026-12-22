<?php

use App\Http\Contracts\AnswersLimitedVisits;
use App\Http\Contracts\ChecksOwnMatch;
use App\Http\Controllers\SitePasswordController;
use App\Http\Middleware\EnsureGameIsVisible;
use App\Http\Middleware\EnsureHasHandle;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\HandleLocale;
use App\Http\Middleware\IdentifyGuest;
use App\Http\Middleware\RequireSitePassword;
use App\Http\Middleware\SetReferrerPolicy;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;
use Inertia\Middleware\EncryptHistory;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
        // Nginx asks here before it opens a socket. Outside the web group, so it starts no session and sets no cookie.
        then: function (): void {
            Route::get('site-password/check', [SitePasswordController::class, 'check'])
                ->middleware([EncryptCookies::class, HandleLocale::class])
                ->name('site-password.check');
            // shortcut: the old address Nginx asks today, kept for one release; remove once Nginx asks /site-password/check.
            Route::get('losenord/kontroll', [SitePasswordController::class, 'check'])
                ->middleware([EncryptCookies::class, HandleLocale::class])
                ->name('site-password.check-legacy');
        },
    )
    // Each game module's commands. Command names are app-wide, so they must stay unique.
    ->withCommands(glob(app_path('Games/*/Console'), GLOB_ONLYDIR) ?: [])
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance']);

        // Reset links are built from the Host of the request. Nginx also turns other hosts away; this holds without it.
        $middleware->trustHosts(subdomains: false);

        $middleware->append(SetReferrerPolicy::class);

        // Laravel would look for a route named dashboard, and then send a signed-in player to the landing page.
        $middleware->redirectUsersTo(fn () => config('fortify.home'));

        $middleware->web(append: [
            RequireSitePassword::class,
            HandleAppearance::class,
            HandleLocale::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        // Other people's emails: the browser keeps them encrypted in its history, and no cache keeps them at all.
        $middleware->group('admin', ['auth', 'verified', EnsureHasHandle::class, 'can:admin', EncryptHistory::class, 'cache.headers:no_store']);

        // The password comes before everything that could answer, such as a login redirect or a missing room.
        $middleware->appendToPriorityList(after: ShareErrorsFromSession::class, append: RequireSitePassword::class);

        // A hidden game does not exist, so nothing else may answer for it first: no 419, login redirect, 429 or missing room.
        $middleware->appendToPriorityList(after: RequireSitePassword::class, append: EnsureGameIsVisible::class);
        $middleware->appendToPriorityList(after: EnsureGameIsVisible::class, append: PreventRequestForgery::class);

        // A match of another game is answered where an unknown one is, before the language and Inertia touch the answer.
        // HandleLocale is listed too, because the list only orders the middleware that are in it.
        $middleware->appendToPriorityList(after: SubstituteBindings::class, append: ChecksOwnMatch::class);
        $middleware->appendToPriorityList(after: ChecksOwnMatch::class, append: HandleLocale::class);

        // The limits and the policies need to know the guest.
        $middleware->prependToPriorityList(before: ThrottleRequests::class, prepend: IdentifyGuest::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // A limited visit may get a page that says so, from a controller that has one. Requests that expect JSON keep the usual answer.
        // The class is checked first, so no other controller is built here.
        $exceptions->render(fn (ThrottleRequestsException $exception, Request $request) => $request->isMethod('GET') && ! $request->expectsJson()
            && is_a($request->route()?->getControllerClass(), AnswersLimitedVisits::class, true)
            ? $request->route()->getController()->limited($request)
            : null);
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
        // Answers to errors do not pass the middleware on their way out.
        $exceptions->respond(function (SymfonyResponse $response) {
            if (RequireSitePassword::password() !== '') {
                $response->headers->set('X-Robots-Tag', 'noindex, nofollow');
            }

            return $response;
        });
    })->create();
