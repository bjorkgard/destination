<?php

namespace App\Games\DestinationGoteborg\Http\Middleware;

use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Http\Contracts\ChecksOwnMatch;
use App\Models\Game;
use App\Models\SharedFlight;
use Closure;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets only rooms, matches and shared flights of Destination Göteborg reach its routes. One of any other game,
 * registered, beta or gone, is missing here just like a wrong code, before a policy or controller sees it.
 */
class EnsureOwnMatch implements ChecksOwnMatch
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
            $game = $this->gameOf($parameter);

            if ($game !== null && $game->board_game_key !== app(DestinationGoteborg::class)->key()) {
                $route->setParameter($name, $route->originalParameter($name));
                // The value from the address, as route binding names it, never the id of the row.
                $exception = (new ModelNotFoundException)->setModel($parameter::class, [$route->originalParameter($name)]);

                return ($missing = $route->getMissing()) ? $missing($request, $exception) : throw $exception;
            }
        }

        return $next($request);
    }

    /**
     * Get the room or match that a route parameter stands for: itself, or the match of a shared flight.
     */
    private function gameOf(mixed $parameter): ?Game
    {
        return match (true) {
            $parameter instanceof Game => $parameter,
            $parameter instanceof SharedFlight => $parameter->seat->game,
            default => null,
        };
    }
}
