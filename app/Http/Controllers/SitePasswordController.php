<?php

namespace App\Http\Controllers;

use App\Http\Middleware\RequireSitePassword;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class SitePasswordController extends Controller
{
    private const int WRONG_TRIES_PER_MINUTE = 5;

    /**
     * Show the page that asks for the password, unless there is none to ask for.
     */
    public function show(): Response|RedirectResponse
    {
        return RequireSitePassword::password() === '' ? to_route('home') : Inertia::render('site-password');
    }

    /**
     * Check the password. Only wrong ones count against the limit for the address.
     */
    public function store(Request $request): RedirectResponse
    {
        $key = self::limitKey((string) $request->ip());

        if (RateLimiter::tooManyAttempts($key, self::WRONG_TRIES_PER_MINUTE)) {
            throw new ThrottleRequestsException(headers: ['Retry-After' => RateLimiter::availableIn($key)]);
        }

        $password = RequireSitePassword::password();

        if ($password === '' || ! hash_equals($password, $request->string('password')->toString())) {
            RateLimiter::hit($key, 60);

            throw ValidationException::withMessages(['password' => __('That password is not right.')]);
        }

        Cookie::queue(Cookie::make(RequireSitePassword::COOKIE, RequireSitePassword::token(), RequireSitePassword::LIFETIME_MINUTES, httpOnly: true, sameSite: 'lax'));

        return redirect()->intended(route('home'));
    }

    /**
     * Tell Nginx whether to open a socket: no content when the gate would let the request in, 401 otherwise. Never a
     * redirect, and no session or cookie, since every socket connection asks.
     */
    public function check(Request $request): HttpResponse
    {
        $hasAccess = RequireSitePassword::password() === '' || RequireSitePassword::hasAccess($request);

        return response()->noContent($hasAccess ? HttpResponse::HTTP_NO_CONTENT : HttpResponse::HTTP_UNAUTHORIZED);
    }

    public static function limitKey(string $ip): string
    {
        return 'site-password:'.$ip;
    }
}
