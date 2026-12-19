import { Head, Link, usePage } from '@inertiajs/react';
import { CityBackdrop } from '@/components/city/city-backdrop';
import { CityCorner } from '@/components/city/city-corner';
import { LinkButton, focusRing } from '@/components/game/controls';
import { LanguageSwitch } from '@/components/language-switch';
import { LegalLinks } from '@/components/legal-links';
import { useCity } from '@/hooks/use-city';
import type { LightPhase } from '@/lib/city/sun';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { dashboard, login } from '@/routes';
import { create } from '@/routes/destination-goteborg/play';
import { howToPlay as guide } from '@/routes/destination-goteborg';

const whiteRing = cn(
    focusRing,
    'focus-visible:ring-white focus-visible:ring-offset-game-navy',
);

export default function Welcome({
    lightPhase,
    still,
    top,
}: {
    lightPhase: LightPhase;
    /** Only on an address map:stills signed: the bare scene, frozen in that light. */
    still: LightPhase | null;
    /** Only with a still: west, south, east, north of the box map:stills --preview looks straight down on. */
    top: [number, number, number, number] | null;
}) {
    const { auth } = usePage().props;
    const city = useCity(still ?? undefined, top ?? undefined);

    if (still !== null) {
        return (
            <main className="game" data-city={city.state} data-still={still}>
                <CityBackdrop
                    phase={still}
                    state={city.state}
                    container={city.container}
                    isRender
                />
            </main>
        );
    }

    return (
        <main
            className="game relative isolate flex min-h-dvh flex-col text-white"
            data-city={city.state}
        >
            <Head title={t('Göteborg is your board')} />
            <CityBackdrop
                phase={lightPhase}
                state={city.state}
                container={city.container}
            />
            <header className="relative flex items-center justify-end gap-2 px-4 py-3 lg:px-10">
                {/* The top of the city is sky, bright by day, so the links carry their own backing like the corner's chips. */}
                <LanguageSwitch className="bg-game-navy/70 text-white focus-visible:ring-white" />
                <Link
                    href={auth.user ? dashboard() : login()}
                    className={cn(
                        'inline-flex min-h-11 items-center rounded-md bg-game-navy/70 px-2 text-sm font-medium text-white underline-offset-4 hover:underline',
                        whiteRing,
                    )}
                >
                    {auth.user ? t('Your profile') : t('Log in')}
                </Link>
            </header>
            {city.isLive && (
                <div className="relative flex justify-end px-4 lg:px-10">
                    <p className="inline-flex items-center gap-2 rounded-md bg-game-navy/70 px-2 py-1 text-sm text-white">
                        <span
                            aria-hidden
                            className="size-2 rounded-full bg-game-sky"
                        />
                        {t('Live')}
                    </p>
                </div>
            )}
            <div className="relative mt-auto w-full px-4 lg:max-w-xl lg:ps-10 lg:pe-0 lg:pb-16">
                <h1 className="text-4xl font-semibold text-white lg:text-7xl">
                    {t('Göteborg is your board')}
                </h1>
                <p className="mt-4 text-lg text-game-on-navy-muted">
                    {t(
                        'Claim tram and ferry routes across the city. Play friends or bots, right in your browser.',
                    )}
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                    <LinkButton
                        href={create()}
                        className="focus-visible:ring-offset-game-navy"
                    >
                        {t('Play')}
                    </LinkButton>
                    <LinkButton
                        href={guide()}
                        className="border border-white bg-transparent text-white hover:bg-white/10 focus-visible:ring-offset-game-navy"
                    >
                        {t('How to play')}
                    </LinkButton>
                </div>
                <LegalLinks className="mt-4" linkClassName={whiteRing} />
            </div>
            <CityCorner
                isRunning={city.state === 'showing' || city.state === 'running'}
                isPaused={city.isPaused}
                onTogglePause={city.togglePause}
            />
        </main>
    );
}
