<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" @class(['dark' => ($appearance ?? 'system') == 'dark'])>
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

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        <script>
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: oklch(1 0 0);
            }

            html.dark {
                background-color: oklch(0.145 0 0);
            }
        </style>

        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" href="/favicon.svg" type="image/svg+xml">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">

        @fonts

        @if ($page['component'] === 'welcome')
        {{-- The still of the city is the largest paint of the landing page, so it loads before the scripts. --}}
        <link rel="preload" as="image" href="/city/{{ $page['props']['lightPhase'] }}-wide.avif" type="image/avif" media="(orientation: landscape)" fetchpriority="high">
        <link rel="preload" as="image" href="/city/{{ $page['props']['lightPhase'] }}-tall.avif" type="image/avif" media="(orientation: portrait)" fetchpriority="high">
        @endif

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
