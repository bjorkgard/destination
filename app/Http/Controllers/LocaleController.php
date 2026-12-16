<?php

namespace App\Http\Controllers;

use App\Http\Middleware\HandleLocale;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

class LocaleController extends Controller
{
    private const int COOKIE_MINUTES = 5 * 365 * 24 * 60;

    /**
     * Save the language in the cookie, and on the account when someone is logged in. The page loads again in full, since
     * every text on it changes.
     */
    public function update(Request $request): Response
    {
        $locale = $request->validate(['locale' => ['required', Rule::in(HandleLocale::LOCALES)]])['locale'];

        Cookie::queue(Cookie::make(HandleLocale::COOKIE, $locale, self::COOKIE_MINUTES, httpOnly: true, sameSite: 'lax'));
        $request->user()?->forceFill(['locale' => $locale])->save();

        $previous = url()->previous();

        return Inertia::location(str_starts_with($previous, $request->getSchemeAndHttpHost().'/') ? $previous : route('home'));
    }
}
