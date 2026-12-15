<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Symfony\Component\HttpFoundation\Response;

/**
 * Knows a browser by a random token in a cookie. Everything else gets only the hash of the token.
 */
class IdentifyGuest
{
    public const string COOKIE = 'guest';

    private const int LIFETIME_MINUTES = 90 * 24 * 60;

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->cookie(self::COOKIE);

        if (! is_string($token) || preg_match('/^[0-9a-f]{64}$/D', $token) !== 1) {
            $token = bin2hex(random_bytes(32));
        }

        Cookie::queue(Cookie::make(self::COOKIE, $token, self::LIFETIME_MINUTES, httpOnly: true, sameSite: 'lax'));
        $request->attributes->set(self::class, hash('sha256', $token));

        return $next($request);
    }

    /**
     * Get the hash that the seats of this browser hold.
     */
    public static function hash(Request $request): string
    {
        return $request->attributes->getString(self::class);
    }
}
