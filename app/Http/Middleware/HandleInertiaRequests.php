<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;
use Symfony\Component\HttpFoundation\Response;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * The profile. Only the browser knows which games' parts it could fetch, so the server must not draw them first.
     *
     * @var array<int, string>
     */
    protected $withoutSsr = ['profile', 'players/*'];

    /**
     * Every page holds the player's name and email, so the browser keeps a signed-in player's pages encrypted in its
     * history, and no cache keeps them at all.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        // Read first, so the answer to a log out still counts as the player's.
        $isPlayer = $request->user() !== null;

        // Set on every request, because Inertia keeps it until it is set again.
        Inertia::encryptHistory($isPlayer);

        $response = parent::handle($request, $next);

        if ($isPlayer) {
            $response->headers->addCacheControlDirective('no-store');
        }

        return $response;
    }

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'version' => config('app.version'),
            'auth' => [
                'user' => $request->user(),
            ],
            // The page's own appearance, which goes before the player's choice. By route name, because the page is not
            // chosen yet when this is built. Pages that ask a visitor to log in, or for the shared password, follow a
            // player who chose Light.
            'pageAppearance' => fn (): ?string => match (true) {
                $request->routeIs('home') => 'dark',
                $request->routeIs('login', 'register', 'password.request', 'password.reset', 'password.confirm', 'two-factor.login', 'site-password.show') => 'dark-unless-light',
                default => null,
            },
            'locale' => app()->getLocale(),
            // Sent once per language, not with every visit. Inertia fills in a left-out prop with the one
            // from the current page, so the texts carry their language and the client picks by it.
            'translations' => Inertia::once(fn () => [
                'locale' => app()->getLocale(),
                'texts' => app('translator')->getLoader()->load(app()->getLocale(), '*', '*'),
            ])
                ->as('translations.'.app()->getLocale()),
        ];
    }
}
