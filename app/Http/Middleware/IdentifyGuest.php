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

        if (! self::isToken($token)) {
            $token = bin2hex(random_bytes(32));
        }

        Cookie::queue(Cookie::make(self::COOKIE, $token, self::LIFETIME_MINUTES, secure: config()->boolean('session.secure'), httpOnly: true, sameSite: 'lax'));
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

    /**
     * Get the hash of the token in the cookie on a request that this middleware did not handle, such as a login. Null
     * when the browser has none.
     */
    public static function hashOfCookie(Request $request): ?string
    {
        $token = $request->cookie(self::COOKIE);

        return self::isToken($token) ? hash('sha256', $token) : null;
    }

    /**
     * @phpstan-assert-if-true string $token
     */
    private static function isToken(mixed $token): bool
    {
        return is_string($token) && preg_match('/^[0-9a-f]{64}$/D', $token) === 1;
    }
}
