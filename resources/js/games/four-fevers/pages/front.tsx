import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { LegalLinks } from '@/components/legal-links';
import {
    PAGE_HEADING_ID,
    focusPageHeading,
} from '@/components/rooms/page-heading';
import { pageLinks } from '@/components/shell/page-links';
import { PlatformBar, SHELL_COLUMN } from '@/components/shell/platform-bar';
import { PaperPanel } from '@/components/table/paper-panel';
import { SheetError, SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { useArrival } from '@/hooks/use-arrival';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { howToPlay } from '@/routes/four-fevers';
import { create as playBots } from '@/routes/four-fevers/play';
import { create as createRoom } from '@/routes/four-fevers/rooms';
import { findRoomErrors, useFindRoom } from '../components/rooms/use-find-room';

/** The addresses of a picture by format and width in pixels. */
type Picture = Record<'avif' | 'webp', Record<string, string>>;

type Pictures = { wide: Picture; tall: Picture };

/** The window under the bar, whose heights are those of PlatformBar. */
const FIRST_SCREEN = 'min-h-[calc(100svh-3.5rem)] sm:min-h-[calc(100svh-4rem)]';

const COLUMN = 'lg:landscape:max-w-md';

/**
 * The ground behind all text is dark, and 75 % of it lies over the picture there, so that white text has 4.5:1 on any
 * picture. An upright window shows the tall picture and has the text below its objects. From 1024 px, a window that is
 * not upright has the text on the left of the wide one.
 */
export default function Front({
    pictures,
    description,
    minPlayers,
    maxPlayers,
    gameVersion,
}: {
    pictures: Pictures;
    description: string;
    minPlayers: number;
    maxPlayers: number;
    gameVersion: string;
}) {
    const { auth } = usePage().props;

    useArrival(focusPageHeading);

    return (
        <div className="flex min-h-dvh flex-col bg-(--ground) text-white [--ground:#14100d]">
            <Head title="Four Fevers" />
            <a
                href="#main"
                className="sr-only rounded-sheet bg-room px-3 py-2 text-label text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus-visible:focus-table"
            >
                {t('Skip to content')}
            </a>
            <PlatformBar user={auth.user} links={pageLinks()}>
                <div className="relative isolate flex grow flex-col [--focus-gap:var(--ground)]">
                    <Backdrop pictures={pictures} />
                    <main
                        id="main"
                        tabIndex={-1}
                        className="flex grow flex-col gap-6 pb-6 outline-none lg:landscape:justify-center lg:landscape:gap-8 lg:landscape:py-8"
                    >
                        <div
                            className={cn(
                                FIRST_SCREEN,
                                'flex flex-col justify-end lg:landscape:min-h-0',
                            )}
                        >
                            <div className="relative bg-(--ground)/75 py-4 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-12 before:bg-linear-to-t before:from-(--ground)/75 before:to-transparent lg:landscape:bg-transparent lg:landscape:py-0 lg:landscape:before:hidden">
                                <div className={SHELL_COLUMN}>
                                    <div
                                        className={cn(
                                            COLUMN,
                                            'flex flex-col gap-4 lg:gap-6',
                                        )}
                                    >
                                        <h1
                                            id={PAGE_HEADING_ID}
                                            tabIndex={-1}
                                            className="rounded-sheet text-display wrap-anywhere outline-none focus-visible:focus-table"
                                        >
                                            Four Fevers
                                        </h1>
                                        <div className="text-body">
                                            <p>{description}</p>
                                            <p>
                                                {t(
                                                    ':min–:max players. No account needed.',
                                                    {
                                                        min: minPlayers,
                                                        max: maxPlayers,
                                                    },
                                                )}
                                            </p>
                                        </div>
                                        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                                            <TactileButton href={playBots()}>
                                                {t('Play with bots')}
                                            </TactileButton>
                                            <TactileButton
                                                href={createRoom()}
                                                variant="white"
                                            >
                                                {t('Create a room')}
                                            </TactileButton>
                                            <Link
                                                href={howToPlay()}
                                                className="inline-flex min-h-11 items-center self-center rounded-sm px-2 text-label underline underline-offset-4 focus-visible:focus-table"
                                            >
                                                {t('How to play')}
                                            </Link>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className={SHELL_COLUMN}>
                            <RoomCode />
                        </div>
                    </main>
                    <footer className={cn(SHELL_COLUMN, 'pb-6')}>
                        <div className={COLUMN}>
                            <p className="text-small">
                                Four Fevers {gameVersion}
                            </p>
                            <LegalLinks linkClassName="text-small focus-visible:focus-table" />
                        </div>
                    </footer>
                </div>
            </PlatformBar>
        </div>
    );
}

const srcSet = (addresses: Record<string, string>) =>
    Object.entries(addresses)
        .map(([width, address]) => `${address} ${width}w`)
        .join(', ');

/** Only for the eye. It fills the first screen and lies outside the flow, so nothing moves when it comes late or never. */
function Backdrop({ pictures: { wide, tall } }: { pictures: Pictures }) {
    const shapes = [
        {
            picture: tall,
            media: '(orientation: portrait)',
            sizes: 'max(100vw, (100svh - 3.5rem) * 9 / 16)',
        },
        {
            picture: wide,
            media: undefined,
            sizes: 'max(100vw, (100svh - 3.5rem) * 16 / 9)',
        },
    ];

    return (
        <div
            aria-hidden
            className={cn(
                FIRST_SCREEN,
                'pointer-events-none absolute inset-x-0 top-0 -z-1 overflow-clip forced-colors:hidden',
            )}
        >
            <picture>
                {shapes.flatMap(({ picture, media, sizes }) =>
                    (['avif', 'webp'] as const).map((format) => (
                        <source
                            key={sizes + format}
                            media={media}
                            type={`image/${format}`}
                            srcSet={srcSet(picture[format])}
                            sizes={sizes}
                        />
                    )),
                )}
                {/* No src: React sets it before the <img> is in its <picture>, and Safari then downloads that file too. The last source fits every window. */}
                <img
                    alt=""
                    fetchPriority="high"
                    // Safari draws a question mark for a picture that is missing.
                    onError={({ currentTarget }) => {
                        currentTarget.hidden = true;
                    }}
                    className="absolute inset-0 size-full object-cover object-top landscape:object-center"
                />
            </picture>
            {/* Solid to the end of COLUMN: the edge of SHELL_COLUMN and 28rem. */}
            <div className="absolute inset-0 hidden bg-linear-to-r from-(--ground)/75 from-[max(30.5rem,50%-4rem)] to-transparent to-[max(40.5rem,50%+6rem)] lg:landscape:block" />
            {/* The page may go on below the picture. */}
            <div className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-(--ground) to-transparent" />
        </div>
    );
}

/** The way into a friend's room. Not TextField, whose help and error have colours for a white card only. */
function RoomCode() {
    const { field, fieldError, error, isBusy, handleSubmit } = useFindRoom();
    const [attempt, setAttempt] = useState(0);
    const helpId = `${field.id}-help`;
    const errorId = `${field.id}-error`;

    return (
        <PaperPanel className="flex max-w-lg flex-col gap-4 p-4 sm:p-6 lg:landscape:max-w-md">
            <h2 className="text-heading">{t('Got a room code?')}</h2>
            <form
                onSubmit={(event: FormEvent) => {
                    setAttempt(attempt + 1);
                    handleSubmit(event);
                }}
                className="flex flex-col gap-4"
            >
                <SheetField
                    id={field.id}
                    label={t('Room code')}
                    help={t(
                        '6 letters and digits. You get it from the person who made the room.',
                    )}
                >
                    {(control) => (
                        <>
                            <input
                                {...control}
                                {...field}
                                aria-describedby={
                                    fieldError === null
                                        ? helpId
                                        : `${helpId} ${errorId}`
                                }
                                aria-invalid={fieldError !== null || undefined}
                                className={cn(
                                    control.className,
                                    'tracking-widest uppercase tabular-nums',
                                )}
                            />
                            {/* Not the error of SheetField, which is not read out while the focus stays in the field. A new one each time, or the same error is silent. */}
                            {fieldError !== null && (
                                <SheetError
                                    key={attempt}
                                    id={errorId}
                                    role="alert"
                                >
                                    {fieldError}
                                </SheetError>
                            )}
                        </>
                    )}
                </SheetField>
                {error !== null && (
                    <VisitErrorBanner error={error} texts={findRoomErrors()} />
                )}
                <TactileButton type="submit" variant="white" isBusy={isBusy}>
                    {isBusy ? t('Looking…') : t('Find room')}
                </TactileButton>
            </form>
        </PaperPanel>
    );
}
