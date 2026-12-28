import { Head, router, usePage } from '@inertiajs/react';
import { LandingHero } from '@/components/landing/hero';
import type { LandingScene } from '@/components/landing/hero';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { PreviewButton } from '@/components/table/preview-button';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { lobby } from '@/routes';

/** The choices of the page and of its address, the first of each when the address has none. */
const CHOICES = {
    language: ['sv', 'en'],
    visitor: ['new', 'returning', 'player'],
    games: ['public', 'none'],
    picture: ['normal', 'not-loaded', 'failed'],
    zones: ['off', 'on'],
} as const;

type Name = keyof typeof CHOICES;

const NAMES = Object.keys(CHOICES) as Name[];

/** As long as a handle can be. */
const LONGEST_HANDLE = 'Kungsportsavenyn2026';

/**
 * The preview of the landing page's picture with the real bar, heading and buttons on it, for those who build it. Its
 * controls are in plain English, and it is only where the site is developed or tested.
 */
export default function Landing({ scene }: { scene: LandingScene }) {
    const { url, props } = usePage();
    const address = new URL(url, 'http://localhost').searchParams;
    const chosen = <N extends Name>(name: N): (typeof CHOICES)[N][number] =>
        CHOICES[name].find((option) => option === address.get(name)) ??
        (name === 'language' ? props.locale : CHOICES[name][0]);

    return (
        <AppLayout>
            <Head title="Landing preview" />
            <LandingHero
                scene={scene}
                name={chosen('visitor') === 'player' ? LONGEST_HANDLE : null}
                isReturningGuest={chosen('visitor') === 'returning'}
                playAddress={
                    chosen('games') === 'none' && chosen('visitor') !== 'player'
                        ? null
                        : lobby.url()
                }
                picture={chosen('picture')}
                hasZones={chosen('zones') === 'on'}
            />
            <section
                aria-label="How the page is shown"
                className={cn(SHELL_COLUMN, 'flex flex-wrap gap-6 py-6')}
            >
                {NAMES.map((name) => (
                    <div key={name} role="group" aria-labelledby={name}>
                        <p
                            id={name}
                            className="text-small first-letter:uppercase"
                        >
                            {name}
                        </p>
                        <div className="flex flex-wrap gap-2 *:min-w-11">
                            {CHOICES[name].map((option) => (
                                <PreviewButton
                                    key={option}
                                    isPressed={option === chosen(name)}
                                    onClick={() =>
                                        // Not the route function: production has none for this page, and still builds it.
                                        router.visit(
                                            `?${new URLSearchParams({ ...Object.fromEntries(address), [name]: option })}`,
                                            {
                                                preserveScroll: true,
                                                preserveState: true,
                                                replace: true,
                                            },
                                        )
                                    }
                                >
                                    {option}
                                </PreviewButton>
                            ))}
                        </div>
                    </div>
                ))}
                <p className="max-w-[68ch] text-small">
                    A language in the address goes before the one of the bar.
                    The table is the first one of the start page, or that of the
                    game in the address: ?game=its-slug. In Chrome, reduced
                    motion, forced colours and more contrast are in the
                    developer tools. For large text, set the browser&apos;s own
                    font size to very large.
                </p>
            </section>
        </AppLayout>
    );
}
