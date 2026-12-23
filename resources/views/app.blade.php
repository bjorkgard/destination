@php
    $appearance ??= 'system';
    $pageAppearance = $page['props']['pageAppearance'] ?? null;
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

        @viteReactRefresh
        {{-- A game's pages are named <slug>/pages/...; resources/js/app.tsx resolves them and leaves out the platform layout by the same pattern. --}}
        @vite(['resources/css/app.css', 'resources/js/app.tsx', preg_match('#^[a-z0-9-]+/pages/#', $page['component']) ? "resources/js/games/{$page['component']}.tsx" : "resources/js/pages/{$page['component']}.tsx"])
        <x-inertia::head>
            <title>{{ config('app.name', 'Game Room') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
    </body>
</html>
