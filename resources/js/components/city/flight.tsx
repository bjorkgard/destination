import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { focusRing } from '@/components/game/controls';
import { LineMap } from '@/components/players/line-map';
import { useFlightScene } from '@/hooks/use-flight';
import type { FlightView } from '@/hooks/use-flight';
import type { Flight } from '@/lib/city/flight';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { ProfileMap } from '@/types/profile';

/** As often as LineMap draws a route lit with a glow. */
const LIT = 4;

const barButton = cn(
    'inline-flex min-h-11 items-center gap-2 rounded-md px-3 font-medium text-white hover:bg-white/10',
    focusRing,
    'focus-visible:ring-white focus-visible:ring-offset-game-navy',
);

/** The still of a flight: the map of Göteborg with only the flight's route lit. */
export function FlightPoster({
    map,
    flight,
    name,
    className,
}: {
    map: ProfileMap;
    flight: Flight;
    /** Whose flight it is, for the label. */
    name: string;
    className?: string;
}) {
    return (
        <LineMap
            map={map}
            claims={Object.fromEntries(
                flight.routes.map(({ id }) => [id, LIT]),
            )}
            label={t("Map of Göteborg with the route of :name's flight.", {
                name,
            })}
            className={className}
        />
    );
}

/** The canvas of a flight, which fades in over whatever is behind it once its first frame is drawn. */
export function FlightCanvas({
    container,
    isReady,
}: {
    container: RefObject<HTMLDivElement | null>;
    isReady: boolean;
}) {
    return (
        // MapLibre's own CSS makes its container relative, so the size comes from this wrapper.
        <div
            aria-hidden
            className={cn(
                'absolute inset-0 transition-opacity duration-600',
                !isReady && 'opacity-0',
            )}
        >
            <div ref={container} className="size-full" />
        </div>
    );
}

/** Pause and play, labelled with what it does and pressed while paused. */
export function PauseButton({
    isPaused,
    onToggle,
    ref,
}: {
    isPaused: boolean;
    onToggle: () => void;
    ref?: RefObject<HTMLButtonElement | null>;
}) {
    return (
        <button
            ref={ref}
            type="button"
            aria-pressed={isPaused}
            onClick={onToggle}
            className={barButton}
        >
            {isPaused ? (
                <Play className="size-5" aria-hidden />
            ) : (
                <Pause className="size-5" aria-hidden />
            )}
            {isPaused ? t('Resume') : t('Pause')}
        </button>
    );
}

/**
 * The flight over the whole screen. Space pauses, Escape and Skip close it, and the focus goes back to the button that
 * opened it. Once the camera holds over the whole route, `after` joins the controls.
 */
export function FlightOverlay({
    view,
    cars,
    poster,
    after,
    returnFocus,
    onClose,
    onFail,
}: {
    view: FlightView;
    cars: number;
    /** Shown until the city is ready. */
    poster: ReactNode;
    after?: ReactNode;
    returnFocus: RefObject<HTMLElement | null>;
    onClose: () => void;
    onFail: () => void;
}) {
    const scene = useFlightScene(view, cars, onFail);
    const pause = useRef<HTMLButtonElement>(null);

    return (
        <DialogPrimitive.Root
            open
            onOpenChange={(isOpen) => !isOpen && onClose()}
        >
            <DialogPrimitive.Portal>
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    className="game fixed inset-0 z-50 bg-game-navy text-white"
                    onOpenAutoFocus={(event) => {
                        event.preventDefault();
                        pause.current?.focus();
                    }}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault();
                        returnFocus.current?.focus();
                    }}
                    onKeyDown={(event) => {
                        // A focused button answers Space itself.
                        if (
                            event.key === ' ' &&
                            !(event.target instanceof HTMLButtonElement) &&
                            !(event.target instanceof HTMLAnchorElement) &&
                            !(event.target instanceof HTMLInputElement)
                        ) {
                            event.preventDefault();
                            scene.togglePause();
                        }
                    }}
                >
                    <DialogPrimitive.Title className="sr-only">
                        {t('Flight along your longest route')}
                    </DialogPrimitive.Title>
                    {!scene.isReady && (
                        <div className="absolute inset-0 flex items-center justify-center p-4">
                            {poster}
                        </div>
                    )}
                    <FlightCanvas
                        container={scene.container}
                        isReady={scene.isReady}
                    />
                    <a
                        href="https://www.openstreetmap.org/copyright"
                        className={cn(
                            'absolute end-2 top-2 inline-flex min-h-11 items-center rounded-sm bg-game-navy/70 px-2 text-xs text-white underline underline-offset-2',
                            focusRing,
                            'focus-visible:ring-white focus-visible:ring-offset-game-navy',
                        )}
                    >
                        {t('© OpenStreetMap contributors')}
                    </a>
                    <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 bg-game-navy/80 px-4 py-3">
                        <PauseButton
                            ref={pause}
                            isPaused={scene.isPaused}
                            onToggle={scene.togglePause}
                        />
                        <button
                            type="button"
                            onClick={scene.replay}
                            className={barButton}
                        >
                            <RotateCcw className="size-5" aria-hidden />
                            {t('Replay')}
                        </button>
                        <DialogPrimitive.Close className={barButton}>
                            <SkipForward className="size-5" aria-hidden />
                            {t('Skip')}
                        </DialogPrimitive.Close>
                        {scene.hasEnded && after !== undefined && (
                            <div className="ms-auto">{after}</div>
                        )}
                    </div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}
