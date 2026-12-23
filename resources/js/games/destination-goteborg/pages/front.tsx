import { Head, Link, usePage } from '@inertiajs/react';
import { TriangleAlert } from 'lucide-react';
import { CityBackdrop } from '@/components/city/city-backdrop';
import { CityCorner } from '@/components/city/city-corner';
import { VisitErrorBanner } from '@/components/game/banner';
import InputError from '@/components/input-error';
import { LegalLinks } from '@/components/legal-links';
import {
    PAGE_HEADING_ID,
    focusPageHeading,
} from '@/components/rooms/page-heading';
import { pageLinks } from '@/components/shell/page-links';
import { PlatformBar, SHELL_COLUMN } from '@/components/shell/platform-bar';
import { PaperPanel } from '@/components/table/paper-panel';
import { TactileButton } from '@/components/table/tactile-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGuideHref } from '@/games/destination-goteborg/components/game/guide-links';
import {
    findRoomErrors,
    useFindRoom,
} from '@/games/destination-goteborg/components/rooms/use-find-room';
import { useArrival } from '@/hooks/use-arrival';
import { useCity } from '@/hooks/use-city';
import type { LightPhase } from '@/lib/city/sun';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { create as playBots } from '@/routes/destination-goteborg/play';
import { create as createRoom } from '@/routes/destination-goteborg/rooms';

/**
 * The page's own navy behind all its text, as the scrim of the backdrop stands still and fades out upwards. Up to 1023 px
 * it is behind each part that has text, from edge to edge. From 1024 px it is one layer, solid to the end of the text
 * column (SHELL_COLUMN's edge and 36rem) and gone 10rem further to the right.
 */
const GROUND = 'max-lg:bg-game-navy/75';
const WIDE_GROUND =
    'lg:bg-linear-to-r lg:from-game-navy/75 lg:from-[max(38.5rem,50%+4rem)] lg:to-transparent lg:to-[max(48.5rem,50%+14rem)]';

const COLUMN = 'lg:max-w-xl';

export default function Front({
    lightPhase,
    still,
    top,
    description,
    minPlayers,
    maxPlayers,
    gameVersion,
}: {
    lightPhase: LightPhase;
    /** Only on an address map:stills signed: the bare scene, frozen in that light. */
    still: LightPhase | null;
    /** Only with a still: west, south, east, north of the box map:stills --preview looks straight down on. */
    top: [number, number, number, number] | null;
    description: string;
    minPlayers: number;
    maxPlayers: number;
    gameVersion: string;
}) {
    const { auth } = usePage().props;
    const city = useCity(still ?? undefined, top ?? undefined);
    const guide = useGuideHref();

    useArrival(focusPageHeading);

    if (still !== null) {
        return (
            // map:stills (RenderCityStills::capture) waits for exactly these two attributes, and takes a picture of all
            // that is on the page.
            <main data-city={city.state} data-still={still}>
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
        <div className="relative isolate flex min-h-dvh flex-col text-white">
            <Head title="Destination Göteborg" />
            <a
                href="#main"
                className="sr-only rounded-sheet bg-room px-3 py-2 text-label text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus-visible:focus-table"
            >
                {t('Skip to content')}
            </a>
            <CityBackdrop
                phase={lightPhase}
                state={city.state}
                container={city.container}
            />
            <div className="relative flex grow flex-col">
                <PlatformBar user={auth.user} links={pageLinks()}>
                    <div
                        className={cn(
                            'flex grow flex-col [--focus-gap:var(--color-game-navy)]',
                            WIDE_GROUND,
                        )}
                    >
                        {/* Never data-still here: by it map:stills tells the bare scene from this page. */}
                        <main
                            id="main"
                            tabIndex={-1}
                            className="flex grow flex-col outline-none"
                            data-city={city.state}
                        >
                            {/* The first screen under the bar, whose heights are those of PlatformBar. */}
                            <div className="flex min-h-[calc(100svh-3.5rem)] flex-col sm:min-h-[calc(100svh-4rem)]">
                                {/* Open city. It gives way first, but always has room for the sign, so that no text moves. */}
                                <div
                                    className={cn(
                                        SHELL_COLUMN,
                                        'flex min-h-12 grow items-start justify-end pt-3',
                                    )}
                                >
                                    {city.isLive && (
                                        <p className="inline-flex items-center gap-2 rounded-sheet bg-game-navy/75 px-2 py-1 text-small">
                                            <span
                                                aria-hidden
                                                className="size-2 rounded-full bg-game-sky"
                                            />
                                            {t('Live')}
                                        </p>
                                    )}
                                </div>
                                <div
                                    className={cn(
                                        GROUND,
                                        'relative py-4 max-lg:before:pointer-events-none max-lg:before:absolute max-lg:before:inset-x-0 max-lg:before:bottom-full max-lg:before:h-12 max-lg:before:bg-linear-to-t max-lg:before:from-game-navy/75 max-lg:before:to-transparent lg:py-10',
                                    )}
                                >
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
                                                className="rounded-sheet text-display wrap-anywhere hyphens-auto outline-none focus-visible:focus-table"
                                            >
                                                Destination{' '}
                                                <span className="block">
                                                    Göteborg
                                                </span>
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
                                                <TactileButton
                                                    href={playBots()}
                                                >
                                                    {t('Play against bots')}
                                                </TactileButton>
                                                <TactileButton
                                                    href={createRoom()}
                                                    variant="white"
                                                >
                                                    {t('Create a room')}
                                                </TactileButton>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-3">
                                                <Link
                                                    href={guide}
                                                    className="inline-flex min-h-11 items-center rounded-sheet text-label underline underline-offset-4 focus-visible:focus-table"
                                                >
                                                    {t('How to play')}
                                                </Link>
                                                <p className="text-small">
                                                    {t(
                                                        'A short guided game, about three minutes.',
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div
                                className={cn(
                                    GROUND,
                                    'flex grow flex-col gap-4 pb-6',
                                )}
                            >
                                <CityCorner
                                    isRunning={
                                        city.state === 'showing' ||
                                        city.state === 'running'
                                    }
                                    isPaused={city.isPaused}
                                    onTogglePause={city.togglePause}
                                />
                                <div className={SHELL_COLUMN}>
                                    <RoomCode />
                                </div>
                            </div>
                        </main>
                        <footer className={GROUND}>
                            <div className={cn(SHELL_COLUMN, 'pb-6')}>
                                <p className="text-small">
                                    Destination Göteborg {gameVersion}
                                </p>
                                <LegalLinks linkClassName="text-small focus-visible:focus-table" />
                            </div>
                        </footer>
                    </div>
                </PlatformBar>
            </div>
        </div>
    );
}

/** The way into a friend's room. Not TextField, whose help and error have colours for a white card only. */
function RoomCode() {
    const { field, fieldError, error, isBusy, handleSubmit } = useFindRoom();
    const helpId = `${field.id}-help`;
    const errorId = `${field.id}-error`;

    return (
        <PaperPanel className={cn(COLUMN, 'flex flex-col gap-4 p-4 sm:p-6')}>
            <h2 className="text-heading">{t('Got a room code?')}</h2>
            <form
                onSubmit={handleSubmit}
                className="grid gap-x-4 gap-y-2 sm:grid-cols-[1fr_auto]"
            >
                <Label htmlFor={field.id} className="text-label sm:col-span-2">
                    {t('Room code')}
                </Label>
                <Input
                    {...field}
                    aria-describedby={
                        fieldError === null ? helpId : `${errorId} ${helpId}`
                    }
                    aria-invalid={fieldError !== null || undefined}
                    className="h-auto min-h-12 rounded-field text-body tracking-widest uppercase tabular-nums shadow-none aria-invalid:border-2 md:text-body"
                />
                <div className="flex flex-col gap-2 sm:col-span-2">
                    {fieldError !== null && (
                        <div className="flex gap-2 text-danger-text">
                            <TriangleAlert
                                aria-hidden
                                className="size-5 shrink-0"
                            />
                            <InputError
                                id={errorId}
                                role="alert"
                                message={fieldError}
                                className="text-small"
                            />
                        </div>
                    )}
                    <p id={helpId} className="text-small text-ink-soft">
                        {t(
                            '6 letters and digits. You get it from the person who made the room.',
                        )}
                    </p>
                    {error !== null && (
                        // Room for its focus ring.
                        <div className="py-1">
                            <VisitErrorBanner
                                error={error}
                                texts={findRoomErrors()}
                            />
                        </div>
                    )}
                </div>
                <TactileButton
                    type="submit"
                    isBusy={isBusy}
                    className="max-sm:mt-2 sm:col-start-2 sm:row-start-2"
                >
                    {/* Both labels take their place, so that the button keeps its size. */}
                    <span className="grid *:[grid-area:1/1]">
                        <span className={cn(isBusy && 'invisible')}>
                            {t('Find room')}
                        </span>
                        <span className={cn(!isBusy && 'invisible')}>
                            {t('Looking…')}
                        </span>
                    </span>
                </TactileButton>
            </form>
        </PaperPanel>
    );
}
