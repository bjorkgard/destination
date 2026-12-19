<?php

namespace App\Games;

use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * No configured game has the key, for example because its manifest was removed from config/games.php.
 */
class UnknownGame extends RuntimeException
{
    public function __construct(public readonly string $key)
    {
        parent::__construct("No game registered for board_game_key `{$key}`: add its manifest class to `games.manifests` in config/games.php, then run `php artisan config:cache`, `php artisan route:cache` and `php artisan games:sync`");
    }

    public function report(): void
    {
        Log::warning($this->getMessage(), ['board_game_key' => $this->key]);
    }

    /**
     * A match whose game is gone is not found.
     */
    public function render(Request $request): Response
    {
        return app(ExceptionHandler::class)->render($request, new NotFoundHttpException(previous: $this));
    }
}
