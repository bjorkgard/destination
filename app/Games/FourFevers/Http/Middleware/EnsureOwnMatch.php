<?php

namespace App\Games\FourFevers\Http\Middleware;

use App\Games\FourFevers\FourFevers;
use App\Http\Contracts\ChecksOwnMatch;
use App\Models\Game;
use Closure;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets only matches of Four Fevers reach its routes. One of any other game is missing here just like an unknown one,
 * before a policy or controller sees it.
 */
class EnsureOwnMatch implements ChecksOwnMatch
{
    public function __construct(private FourFevers $manifest) {}

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $route = $request->route();
        $game = $route->parameter('game');

        if ($game instanceof Game && $game->board_game_key !== $this->manifest->key()) {
            $exception = (new ModelNotFoundException)->setModel(Game::class, [$route->originalParameter('game')]);

            return ($missing = $route->getMissing()) ? $missing($request, $exception) : throw $exception;
        }

        return $next($request);
    }
}
