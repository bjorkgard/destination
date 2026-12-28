{{--
    The first screen of the landing page, to see and to use before the scripts have run. React clears it when it draws the
    page in the same places (resources/js/components/landing/hero.tsx). The classes and the scene are shared with it, and
    tests/Fixtures/landing/first-screen.json holds the ways in that both must have.
--}}
@php
    use Illuminate\Support\Facades\File;

    $classes = File::json(resource_path('js/components/landing/classes.json'), JSON_THROW_ON_ERROR);
    $scene = $page['props']['scene'];
    $user = $page['props']['auth']['user'];
    $name = $user === null ? null : $user['handle'] ?? $user['name'];
@endphp
<div id="first-screen" class="{{ $classes['frame'] }}">
    {{-- The room of the bar: its words at their sizes, unseen, so that it breaks into as many lines, also with large text. --}}
    <div aria-hidden="true" class="{{ $classes['bar'] }} invisible">
        <span class="flex items-center gap-2 py-2 text-heading"><span class="size-7 shrink-0"></span>{{ $page['props']['name'] }}</span>
        <span class="ms-auto flex flex-wrap items-center justify-end gap-2">
            <span class="hidden px-3 text-label sm:inline-flex">{{ __('Lobby') }}</span>
            <span class="hidden items-center gap-1.5 px-2 text-label sm:inline-flex"><span class="size-4"></span>{{ app()->getLocale() === 'sv' ? 'English' : 'Svenska' }}</span>
            @if ($name === null)
            <span class="hidden px-2 text-label sm:inline-flex">{{ __('Log in') }}</span>
            @endif
            <span class="inline-flex min-h-11 items-center gap-2 px-1.5 text-label">
                @if ($name === null)
                {{ __('Playing as guest') }}
                @else
                <span class="size-8 shrink-0"></span>
                <span class="hidden max-w-48 truncate sm:inline">{{ $name }}</span>
                @endif
                <span class="size-4 shrink-0"></span>
            </span>
        </span>
    </div>
    <main>
        <div class="{{ $classes['hero'] }}" style="@foreach ($scene['places'] as $place => $share){{ $place }}:{{ $share }};@endforeach">
            <div aria-hidden="true" class="{{ $classes['art'] }}">
                <div class="{{ $classes['still'] }}">
                    <picture>
                        @foreach ($scene['sources'] as $source)
                        <source @if ($source['media'] !== null) media="{{ $source['media'] }}" @endif type="{{ $source['type'] }}" srcset="{{ $source['srcset'] }}" sizes="{{ $source['sizes'] }}">
                        @endforeach
                        <img src="{{ $scene['image'] }}" alt="" fetchpriority="high" onerror="this.hidden = true" class="{{ $classes['image'] }}">
                    </picture>
                </div>
            </div>
            <div class="{{ $classes['column'] }}">
                <div class="{{ $classes['words'] }}">
                    <h1 class="{{ $classes['heading'] }}">{{ __('Play board games online') }}</h1>
                    <noscript>
                        {{-- The ways in lead to pages that are blank without scripts. --}}
                        <style>.landing-way { display: none }</style>
                        <div class="{{ $classes['needsScripts'] }}">
                            <p>{{ $page['props']['games'] === []
                                ? __('Board games in your browser. Play against bots, or send a link to your friends and play together.')
                                : __('Board games in your browser. Play against bots, or send a link to your friends and play together. You can play as a guest, without an account.') }}</p>
                            <p>{{ __('Game Room needs JavaScript to play. Turn it on and reload the page.') }}</p>
                        </div>
                    </noscript>
                    @if ($page['props']['playAddress'] === null)
                    <p class="{{ $classes['noGames'] }}">{{ __('There are no games to play right now.') }}</p>
                    @endif
                    <div class="{{ $classes['buttons'] }}">
                        @if ($page['props']['playAddress'] !== null)
                        <a href="{{ $page['props']['playAddress'] }}" class="{{ $classes['plate'] }}"><span class="{{ $classes['plateLabel'] }}"><span @if ($name !== null) class="{{ $classes['playLabel'] }}" @endif>{{ match (true) {
                            $name !== null => __('Play as :handle', ['handle' => $name]),
                            $page['props']['isReturningGuest'] => __('Continue as guest'),
                            default => __('Play as guest'),
                        } }}</span></span></a>
                        @endif
                        @if ($name === null)
                        <a href="{{ route('login', absolute: false) }}" class="{{ $classes['login'] }}">{{ __('Log in') }}</a>
                        @endif
                    </div>
                    @if ($name === null)
                    <p class="{{ $classes['signUp'] }}">
                        {{ __("Don't have an account?") }}
                        <a href="{{ route('register', absolute: false) }}" class="{{ $classes['signUpLink'] }}">{{ __('Sign up') }}</a>
                    </p>
                    @endif
                </div>
            </div>
        </div>
    </main>
</div>
