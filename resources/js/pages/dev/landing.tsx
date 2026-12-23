import { Head, Link, router, usePage } from '@inertiajs/react';
import { Fragment } from 'react';
import { PreviewButton } from '@/components/table/preview-button';
import { TableSurface } from '@/components/table/table-surface';
import { TactileButton } from '@/components/table/tactile-button';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import AppLayout from '@/layouts/app-layout';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { login, register } from '@/routes';
import { create } from '@/routes/destination-goteborg/play';
import crops from '../../../art/landing/crops.json';

/** The choices of the page and of its address, the first of each when the address has none. */
const CHOICES = {
    language: ['sv', 'en'],
    heading: ['one', 'two'],
    picture: ['normal', 'not-loaded', 'failed'],
    labels: ['normal', 'long'],
    zones: ['off', 'on'],
} as const;

type Name = keyof typeof CHOICES;

const NAMES = Object.keys(CHOICES) as Name[];

/** As long as a handle can be. */
const LONGEST_HANDLE = 'Kungsportsavenyn2026';

/** The layouts of T17, for the picture and the CSS alike. Where both match, tall wins. Where none does, the picture is a band. */
const TALL =
    '(max-aspect-ratio: 7/10) and (min-width: 22em) and (min-height: 35em)';
const WIDE =
    '(min-aspect-ratio: 7/10) and (min-width: 40em) and (min-height: 22em)';

const [left, top, right, bottom] = crops.wide.objects;

/** The least height of the picture and the width its whole still is drawn at, for a bar of that height. */
function sizesUnder(bar: string) {
    const tall = `max(100svh - ${bar}, 133vw)`;
    const wide = `clamp(37.5vw, 100svh - ${bar}, 66.7vw)`;
    // The band leaves 12rem for the text. All objects of the still show in it, and it is never too low to fill its width.
    const fullBand = `${((bottom - top) / (right - left)) * (900 / 16)}vw`;
    const band = `clamp(max(${(bottom - top) * (900 / 16)}vw, min(${fullBand}, 210px)), 100svh - ${bar} - 12rem, ${fullBand})`;

    return {
        tall: { height: tall, still: `max(100vw, (${tall}) * 9 / 16)` },
        wide: { height: wide, still: `max(100vw, (${wide}) * 16 / 9)` },
        band: {
            height: band,
            still: `calc((${band}) * 16 / 9 / ${bottom - top})`,
        },
    };
}

const drawn = sizesUnder('var(--bar)');
const phone = sizesUnder('3.5rem');
const desktop = sizesUnder('4rem');

function place([x1, y1, x2, y2]: number[]): string {
    return `inset: ${y1 * 100}% ${(1 - x2) * 100}% ${(1 - y2) * 100}% ${x1 * 100}%;`;
}

/** A style element and not classes, so that the picture and the CSS share each query. The bar's heights are those of PlatformBar. */
const LAYOUT = `
.landing-hero {
    --bar: 3.5rem;
    --height: ${drawn.band.height};
    --still: ${drawn.band.still};
}
.landing-art { height: var(--height); }
.landing-still {
    width: var(--still);
    aspect-ratio: 16 / 9;
    left: max(100% - var(--still), 50% - var(--still) * ${(left + right) / 2});
    top: calc(50% - var(--still) * 9 / 16 * ${(top + bottom) / 2});
}
.landing-objects { ${place(crops.wide.objects)} }
.landing-text { ${place(crops.wide.text)} }

@media (min-width: 40rem) {
    .landing-hero { --bar: 4rem; }
}
@media ${WIDE} {
    .landing-hero {
        --height: ${drawn.wide.height};
        --still: ${drawn.wide.still};
        min-height: var(--height);
        align-items: center;
    }
    .landing-art { position: absolute; inset: 0; height: auto; }
    .landing-still {
        left: 0;
        top: min(0px, 50% - var(--still) * 9 / 32);
    }
    /* From the edge of the bar's column to the end of the text's zone, less a focus ring. */
    .landing-words {
        max-width: calc(var(--still) * ${crops.wide.text[2]} - max(0px, (100vw - 69rem) / 2) - 3rem);
    }
}
@media ${TALL} {
    .landing-hero {
        --height: ${drawn.tall.height};
        --still: ${drawn.tall.still};
        min-height: var(--height);
        align-items: flex-end;
        padding-top: calc(var(--still) * 16 / 9 * ${crops.tall.text[1]});
    }
    .landing-art { position: absolute; inset: 0; height: auto; }
    .landing-still {
        aspect-ratio: 9 / 16;
        left: calc(50% - var(--still) / 2);
        top: 0;
    }
    .landing-words { max-width: none; }
    .landing-objects { ${place(crops.tall.objects)} }
    .landing-text { ${place(crops.tall.text)} }
}

/* The lamp comes on once. The picture is there all the time, under the cover. */
@media (prefers-reduced-motion: no-preference) {
    .landing-art::after {
        content: '';
        position: absolute;
        inset: 0;
        background: var(--color-room);
        animation: landing-arrival var(--time-light) ease-in-out both;
    }
}
@keyframes landing-arrival {
    to { opacity: 0; visibility: hidden; }
}
`;

/**
 * The preview of the landing page's picture with the real bar, heading and buttons on it, for those who build it. Its
 * controls are in plain English, and it is only where the site is developed or tested.
 */
export default function Landing() {
    const { url, props } = usePage();
    const address = new URL(url, 'http://localhost').searchParams;
    const chosen = (name: Name): string =>
        CHOICES[name].find((option) => option === address.get(name)) ??
        (name === 'language' ? props.locale : CHOICES[name][0]);

    return (
        <AppLayout>
            <Head title="Landing preview" />
            <style>{LAYOUT}</style>
            <TableSurface
                material="plain"
                className="landing-hero flex flex-wrap"
            >
                <Art
                    picture={chosen('picture')}
                    hasZones={chosen('zones') === 'on'}
                />
                <div className={cn(SHELL_COLUMN, 'relative pt-4 pb-6')}>
                    <Words
                        heading={chosen('heading')}
                        isLong={chosen('labels') === 'long'}
                    />
                </div>
            </TableSurface>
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
                    Reload to see the lamp come on again. In Chrome, reduced
                    motion, forced colours, more contrast and no JavaScript are
                    in the developer tools. Without server rendering the page is
                    blank with no JavaScript. For large text, set the
                    browser&apos;s own font size to very large.
                </p>
            </section>
        </AppLayout>
    );
}

/** The widths of the files. */
const WIDTHS = { wide: [1280, 2560], tall: [720, 1080] };

/** Only for the eye. A picture that is missing leaves the plain table. */
function Art({ picture, hasZones }: { picture: string; hasZones: boolean }) {
    const file = `/landing/table${picture === 'failed' ? '-missing' : ''}`;
    const srcSet = (still: keyof typeof WIDTHS, format: string) =>
        WIDTHS[still]
            .map((width) => `${file}-${still}-${width}.${format} ${width}w`)
            .join(', ');

    return (
        <div
            aria-hidden
            className="landing-art relative w-full shrink-0 overflow-clip"
        >
            <div className="landing-still absolute">
                {picture !== 'not-loaded' && (
                    <picture>
                        {['avif', 'webp'].map((format) => (
                            <Fragment key={format}>
                                <source
                                    media={TALL}
                                    type={`image/${format}`}
                                    srcSet={srcSet('tall', format)}
                                    sizes={`(min-width: 40rem) ${desktop.tall.still}, ${phone.tall.still}`}
                                />
                                <source
                                    media={WIDE}
                                    type={`image/${format}`}
                                    srcSet={srcSet('wide', format)}
                                    sizes={desktop.wide.still}
                                />
                                <source
                                    type={`image/${format}`}
                                    srcSet={srcSet('wide', format)}
                                    sizes={`(min-width: 40rem) ${desktop.band.still}, ${phone.band.still}`}
                                />
                            </Fragment>
                        ))}
                        <img
                            key={file}
                            src={`${file}-wide-1280.webp`}
                            alt=""
                            fetchPriority="high"
                            className="size-full max-w-none"
                        />
                    </picture>
                )}
                {hasZones && (
                    <>
                        <div className="landing-objects absolute outline-2 -outline-offset-2 outline-white outline-dashed" />
                        <div className="landing-text absolute outline-2 -outline-offset-2 outline-brass outline-dashed" />
                    </>
                )}
            </div>
        </div>
    );
}

/** The long labels are for a player who is known, and come with the way to an account, on a sheet since it is small text. */
function Words({ heading, isLong }: { heading: string; isLong: boolean }) {
    return (
        <div className="landing-words grid w-fit justify-items-start gap-4 wrap-anywhere contrast-more:bg-table contrast-more:shadow-[0_0_0_0.5rem_var(--color-table)] lg:gap-6 forced-colors:-m-2 forced-colors:box-content forced-colors:bg-[Canvas] forced-colors:p-2">
            <h1 className="text-display text-balance hyphens-auto">
                {heading === 'two'
                    ? t('Play board games online')
                    : t('Lay the table for a game')}
            </h1>
            <div className="flex flex-wrap gap-4">
                <TactileButton href={create()}>
                    {isLong
                        ? t('Play as :handle', { handle: LONGEST_HANDLE })
                        : t('Play as guest')}
                </TactileButton>
                {/* A sheet and not an enamel plate, so that playing is what the eye finds first. */}
                <Link
                    href={login()}
                    className="inline-flex min-h-12 min-w-11 touch-manipulation items-center justify-center rounded-sheet border border-line bg-sheet px-6 py-2.5 text-center text-label text-ink shadow-rest transition-transform duration-(--time-press) ease-out hover:bg-sheet-soft focus-visible:focus-table active:translate-x-px active:translate-y-0.5 active:shadow-none"
                >
                    {isLong ? t('Log in to your account') : t('Log in')}
                </Link>
            </div>
            {isLong && (
                <p className="flex flex-wrap items-center gap-x-2 rounded-sheet border border-line bg-sheet px-3 text-small shadow-rest">
                    {t("Don't have an account?")}
                    <Link
                        href={register()}
                        className="inline-flex min-h-11 items-center rounded-sheet text-link underline underline-offset-4 focus-visible:focus-table"
                    >
                        {t('Sign up')}
                    </Link>
                </p>
            )}
        </div>
    );
}
