<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;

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
            'auth' => [
                'user' => $request->user(),
            ],
            // The page's own appearance, which goes before the player's choice. By route name, because the page is not
            // chosen yet when this is built. Pages that ask a visitor to log in follow a player who chose Light.
            'pageAppearance' => fn (): ?string => match (true) {
                $request->routeIs('home') => 'dark',
                $request->routeIs('login', 'register', 'password.request', 'password.reset', 'password.confirm', 'two-factor.login') => 'dark-unless-light',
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
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
