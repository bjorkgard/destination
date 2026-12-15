<?php

use App\Http\Controllers\Games\RoomController;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\IdentifyGuest;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->web(append: [
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        // The limits and the policies need to know the guest.
        $middleware->prependToPriorityList(before: ThrottleRequests::class, prepend: IdentifyGuest::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // A limited visit to a room gets the page that says so. Requests that expect JSON keep the usual answer.
        $exceptions->render(fn (ThrottleRequestsException $exception, Request $request) => $request->isMethod('GET') && $request->routeIs('rooms.show') && ! $request->expectsJson()
            ? RoomController::limited($request)
            : null);
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
