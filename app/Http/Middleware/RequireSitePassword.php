<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Keeps out everyone without the shared password, while one is set. The cookie holds an HMAC of the password, so a new
 * password signs everyone out.
 */
class RequireSitePassword
{
    public const string COOKIE = 'site_access';

    public const int LIFETIME_MINUTES = 30 * 24 * 60;

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (self::password() === '') {
            return $next($request);
        }

        // The language can change on the page that asks for the password, and a player whose access ran out can still log
        // out. Log out still needs its session and form token.
        if (! $request->routeIs('site-password.*', 'locale.update', 'logout') && ! self::hasAccess($request)) {
            $response = $this->turnAway($request);
        } else {
            $response = $next($request);
        }

        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }

    /**
     * Get the value that the cookie holds for the current password: the time it was issued, and an HMAC of that time and
     * the password.
     */
    public static function token(?int $issuedAt = null): string
    {
        $issuedAt ??= time();

        return $issuedAt.'.'.hash_hmac('sha256', $issuedAt.'|'.self::password(), config()->string('app.key'));
    }

    public static function password(): string
    {
        return (string) config('site.password');
    }

    public static function hasAccess(Request $request): bool
    {
        $token = $request->cookie(self::COOKIE);

        if (! is_string($token) || ! str_contains($token, '.')) {
            return false;
        }

        $issuedAt = (int) explode('.', $token)[0];

        return hash_equals(self::token($issuedAt), $token)
            && $issuedAt <= time()
            && $issuedAt > time() - self::LIFETIME_MINUTES * 60;
    }

    /**
     * A page is remembered, to go back to it after the password. For an action, the page of this site that it came from
     * is remembered instead. Requests for data are not.
     */
    private function turnAway(Request $request): Response
    {
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            abort(Response::HTTP_UNAUTHORIZED);
        }

        $referer = (string) $request->headers->get('referer');

        if ($request->isMethod('GET')) {
            $request->session()->put('url.intended', $request->fullUrl());
        } elseif (str_starts_with($referer, $request->getSchemeAndHttpHost().'/')) {
            $request->session()->put('url.intended', $referer);
        }

        return redirect()->route('site-password.show');
    }
}
