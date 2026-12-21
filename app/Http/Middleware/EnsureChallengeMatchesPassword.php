<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Turns away a login that waits at the two-factor challenge when the password has changed since the password step.
 */
class EnsureChallengeMatchesPassword
{
    public const string KEY = 'login.password_hash';

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $session = $request->session();
        $user = $session->has('login.id') ? User::query()->where('id', $session->get('login.id'))->first() : null;
        $stored = $session->get(self::KEY);

        if ($user && (! is_string($stored) || ! hash_equals(self::fingerprint($user), $stored))) {
            $session->forget('login');
        }

        return $next($request);
    }

    /**
     * Get what the session may hold in place of the password hash.
     */
    public static function fingerprint(User $user): string
    {
        return hash_hmac('sha256', $user->getAuthPassword(), config()->string('app.key'));
    }
}
