<?php

namespace App\Games\DestinationGoteborg\Http\Middleware;

use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\Game;
use Closure;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets only rooms and matches of Destination Göteborg reach its routes. One of any other game, registered, beta or
 * gone, is missing here just like a wrong code, before a policy or controller sees it.
 */
class EnsureOwnMatch
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $route = $request->route();

        foreach ($route->parameters() as $name => $parameter) {
            if ($parameter instanceof Game && $parameter->board_game_key !== app(DestinationGoteborg::class)->key()) {
                $route->setParameter($name, $route->originalParameter($name));
                $exception = (new ModelNotFoundException)->setModel(Game::class, [$parameter->getKey()]);

                return ($missing = $route->getMissing()) ? $missing($request, $exception) : throw $exception;
            }
        }

        return $next($request);
    }
}
