<?php

namespace App\Http\Middleware;

use App\Models\BoardGame;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Answers for a game that the visitor may not see as the router answers for an address that does not exist.
 * GameRegistry::registerRoutes() puts it on every route of every game.
 */
class EnsureGameIsVisible
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, string $key): Response
    {
        if (Gate::denies('view', new BoardGame(['key' => $key]))) {
            // The words of Illuminate\Routing\AbstractRouteCollection, which a JSON answer repeats.
            throw new NotFoundHttpException("The route {$request->path()} could not be found.");
        }

        return $next($request);
    }
}
