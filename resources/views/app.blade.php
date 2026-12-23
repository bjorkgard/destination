@php
    $appearance ??= 'system';
    $pageAppearance = $page['props']['pageAppearance'] ?? null;
    $isLanding = $page['component'] === 'landing';
    request()->attributes->set('holdsScripts', $isLanding);
@endphp
<!DOCTYPE html>
{{-- Evening or day is decided here, in the script below and in resources/js/hooks/use-appearance.tsx, by the same rule. --}}
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" @class(['dark' => $pageAppearance === 'dark' || $appearance === 'dark' || ($appearance === 'system' && $pageAppearance !== null)])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        @isset($noindex)
        <meta name="robots" content="noindex, nofollow">
        @endisset
        @isset($og)
        <meta property="og:title" content="{{ $og['title'] }}">
        <meta property="og:image" content="{{ $og['image'] }}">
        <meta property="og:image:width" content="{{ $og['width'] }}">
        <meta property="og:image:height" content="{{ $og['height'] }}">
        {{-- A public page (PublicPage::og), not a shared flight. --}}
        @isset($og['url'])
        <meta name="description" content="{{ $og['description'] }}">
        <meta property="og:description" content="{{ $og['description'] }}">
        <meta property="og:type" content="website">
        <meta property="og:url" content="{{ $og['url'] }}">
        @endisset
        @endisset

        {{-- Before the first paint: the choice stored in the browser wins over the cookie, which can expire alone. --}}
        <script>
            (function() {
                const pageAppearance = '{{ $pageAppearance }}';
                let appearance = '{{ $appearance }}';

                try {
                    const stored = localStorage.getItem('appearance');

                    if (['light', 'dark', 'system'].includes(stored)) {
                        appearance = stored;
                    }
                } catch {
                    // The browser refuses storage, so the cookie decides.
                }

                const isDark = pageAppearance === 'dark' || appearance === 'dark'
                    || (appearance === 'system' && (pageAppearance !== '' || window.matchMedia('(prefers-color-scheme: dark)').matches));

                document.documentElement.classList.toggle('dark', isDark);
                document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
            })();
        </script>

        {{-- The page background before the CSS loads: --room of app.css, in day and evening. --}}
        <style>
            html {
                background-color: #d5dee2;
            }

            html.dark {
                background-color: #0f1b26;
            }
        </style>

        <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
        <link rel="icon" href="/favicon.svg" sizes="any" type="image/svg+xml">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">
        <link rel="manifest" href="/site.webmanifest">

        @fonts

        @isset($page['props']['lightPhase'])
        {{-- lightPhase means that the page shows the still of the city. It is the largest paint there, so it loads before the scripts. --}}
        <link rel="preload" as="image" href="/city/{{ $page['props']['lightPhase'] }}-wide.avif" type="image/avif" media="(orientation: landscape)" fetchpriority="high">
        <link rel="preload" as="image" href="/city/{{ $page['props']['lightPhase'] }}-tall.avif" type="image/avif" media="(orientation: portrait)" fetchpriority="high">
        @endisset

        @if ($isLanding)
        {{-- The picture of the first screen gets the line to itself: the scripts start when it has loaded or failed, or after two seconds. AppServiceProvider holds them back. They also wait for the end of the HTML, as every module does. --}}
        <script>
            (function() {
                const waiting = new AbortController();

                function start() {
                    waiting.abort();

                    if (document.readyState === 'loading') {
                        document.addEventListener('DOMContentLoaded', start, { once: true });

                        return;
                    }

                    document.querySelectorAll('script[data-held]').forEach(function(held) {
                        const script = document.createElement('script');

                        script.type = 'module';
                        script.async = false;
                        script.src = held.src;
                        held.replaceWith(script);
                    });
                }

                function startAfterPicture(event) {
                    if (event.target instanceof HTMLImageElement) {
                        start();
                    }
                }

                // These events do not bubble, so they are caught on their way down.
                document.addEventListener('load', startAfterPicture, { capture: true, signal: waiting.signal });
                document.addEventListener('error', startAfterPicture, { capture: true, signal: waiting.signal });
                setTimeout(start, 2000);
            })();
        </script>
        @endif

        @viteReactRefresh
        {{-- A game's pages are named <slug>/pages/...; resources/js/app.tsx resolves them and leaves out the platform layout by the same pattern. --}}
        @vite(['resources/css/app.css', 'resources/js/app.tsx', preg_match('#^[a-z0-9-]+/pages/#', $page['component']) ? "resources/js/games/{$page['component']}.tsx" : "resources/js/pages/{$page['component']}.tsx"])
        <x-inertia::head>
            <title>{{ config('app.name', 'Game Room') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        {{-- A page that the server rendered, as the dev server does, holds its first screen already. --}}
        @if ($isLanding && app(\Inertia\Ssr\SsrState::class)->dispatch() === null)
        <script data-page="app" type="application/json">{!! json_encode($page, JSON_HEX_TAG) !!}</script>
        <div id="app">@include('landing')</div>
        @else
        <x-inertia::app />
        @endif
    </body>
</html>
