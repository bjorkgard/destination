<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Chooses the language: the one saved on the account, else the one in the cookie, else the browser's if the site has
 * it. Swedish otherwise.
 */
class HandleLocale
{
    public const string COOKIE = 'locale';

    /** The first is the one for a browser that asks for neither. */
    public const array LOCALES = ['sv', 'en'];

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        app()->setLocale(self::resolve($request));

        return $next($request);
    }

    public static function resolve(Request $request): string
    {
        // The socket check runs without a session, so it has no account to ask.
        $chosen = [$request->hasSession() ? $request->user()?->locale : null, $request->cookie(self::COOKIE)];

        foreach ($chosen as $locale) {
            if (in_array($locale, self::LOCALES, true)) {
                return $locale;
            }
        }

        return $request->getPreferredLanguage(self::LOCALES) ?? self::LOCALES[0];
    }
}
