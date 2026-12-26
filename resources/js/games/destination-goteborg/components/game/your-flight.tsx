import { Link, useHttp, usePage } from '@inertiajs/react';
import {
    Check,
    Copy,
    Plane,
    Share2,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import {
    useEffect,
    useId,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { FlightOverlay, FlightPoster } from '@/components/city/flight';
import { Banner } from '@/components/game/banner';
import {
    SheetDialog,
    SheetDialogClose,
    SheetDialogContent,
    SheetDialogTrigger,
} from '@/components/table/sheet-dialog';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { useClipboard } from '@/hooks/use-clipboard';
import { useFlightView } from '@/hooks/use-flight';
import type { Flight } from '@/lib/city/flight';
import { reloadIfGated } from '@/lib/gate';
import { t } from '@/lib/i18n';
import { destroy, show } from '@/routes/destination-goteborg/flights';
import { register, store } from '@/routes/destination-goteborg/matches/flight';
import type { Auth } from '@/types';
import type { GameData, GameMap } from '@/types/game';

/** How long after the results appear the flight opens by itself, once per game. */
export const AUTO_OPEN = 1500;

function subscribeToNothing() {
    return () => {};
}

/**
 * The seat's flight on the results screen: the poster, the 3D flight when it can play, and sharing for a player's seat.
 * A guest watches and is offered to register.
 */
export function YourFlight({
    game,
    flight,
    map,
    onToken,
}: {
    game: GameData;
    flight: Flight;
    map: GameMap;
    /** The link was made or deleted. The game of the page keeps it, because the result can be put away. */
    onToken: (token: string | null) => void;
}) {
    const { auth } = usePage<{ auth: Auth | { user: null } }>().props;
    const { view, fallBack } = useFlightView(flight);
    const [isOpen, setIsOpen] = useState(false);
    const watch = useRef<HTMLButtonElement>(null);
    const name = auth.user?.handle ?? game.seats[game.view.seat].name;
    const profileMap = {
        stations: map.stations,
        routes: map.routes.map((route) => ({ ...route, retired: false })),
    };
    const share = game.isAccountSeat ? (
        <ShareFlight
            gameId={game.id}
            token={game.flightToken}
            onToken={onToken}
        />
    ) : (
        <Link
            href={register(game.id)}
            className="inline-flex min-h-11 items-center self-start rounded-sheet text-label text-link underline underline-offset-4 outline-none focus-visible:focus-table"
        >
            {t('Register to share your flight')}
        </Link>
    );

    useEffect(() => {
        if (view === null) {
            return;
        }

        const key = `flight-seen:${game.id}`;

        try {
            if (sessionStorage.getItem(key) !== null) {
                return;
            }
        } catch {
            // Without storage it cannot open just once, so it does not open by itself.
            return;
        }

        const timer = setTimeout(() => {
            try {
                sessionStorage.setItem(key, '1');
            } catch {
                // Checked above.
            }

            setIsOpen(true);
        }, AUTO_OPEN);

        return () => clearTimeout(timer);
    }, [view, game.id]);

    return (
        <section className="flex flex-col gap-3" aria-labelledby="your-flight">
            <h3 id="your-flight" className="text-label">
                {t('Your flight')}
            </h3>
            <div className="dark-board rounded-sheet bg-game-navy p-2">
                <FlightPoster map={profileMap} flight={flight} name={name} />
            </div>
            {view !== null && (
                <TactileButton
                    ref={watch}
                    variant="white"
                    className="self-start"
                    onClick={() => setIsOpen(true)}
                >
                    <Plane className="size-5" aria-hidden />
                    {t('Watch flight')}
                </TactileButton>
            )}
            {share}
            {isOpen && view !== null && (
                <FlightOverlay
                    view={view}
                    cars={flight.length}
                    poster={
                        <FlightPoster
                            map={profileMap}
                            flight={flight}
                            name={name}
                            className="max-h-full"
                        />
                    }
                    after={
                        <div className="rounded-sheet bg-sheet p-2 text-ink">
                            {share}
                        </div>
                    }
                    returnFocus={watch}
                    onClose={() => setIsOpen(false)}
                    onFail={() => {
                        setIsOpen(false);
                        fallBack();
                    }}
                />
            )}
        </section>
    );
}

/**
 * Creates the seat's one link, or shows the one it has: the address to copy or share, and a way to delete it.
 */
export function ShareFlight({
    gameId,
    token,
    onToken,
}: {
    gameId: string;
    token: string | null;
    onToken: (token: string | null) => void;
}) {
    const http = useHttp<Record<string, never>, { token: string }>({});
    const [error, setError] = useState<string | null>(null);
    const [isAsking, setIsAsking] = useState(false);

    function create() {
        setError(null);
        http.post(store.url(gameId), {
            onSuccess: (answer) => onToken(answer.token),
            onHttpException: ({ status }) => {
                if (!reloadIfGated(status)) {
                    setError(t('Could not create the link. Try again.'));
                }
            },
            onNetworkError: () =>
                setError(t('Could not create the link. Try again.')),
        }).catch(() => {
            // Every failure is shown by the callbacks above.
        });
    }

    function remove() {
        if (token === null) {
            return;
        }

        setError(null);
        http.delete(destroy.url(token), {
            onSuccess: () => {
                setIsAsking(false);
                onToken(null);
            },
            onHttpException: ({ status }) => {
                if (!reloadIfGated(status)) {
                    setError(t('Could not delete the link. Try again.'));
                }
            },
            onNetworkError: () =>
                setError(t('Could not delete the link. Try again.')),
        }).catch(() => {
            // Every failure is shown by the callbacks above.
        });
    }

    return (
        <div className="flex flex-col gap-3">
            {error !== null && !isAsking && (
                <div className="overflow-hidden rounded-sheet">
                    <Banner tone="danger" icon={TriangleAlert}>
                        {error}
                    </Banner>
                </div>
            )}
            {token === null ? (
                <TactileButton
                    variant="white"
                    className="self-start"
                    isBusy={http.processing}
                    onClick={create}
                >
                    <Share2 className="size-5" aria-hidden />
                    {t('Share flight')}
                </TactileButton>
            ) : (
                <>
                    <FlightLink path={show.url(token)} />
                    <DeleteFlight
                        isOpen={isAsking}
                        isBusy={http.processing}
                        error={isAsking ? error : null}
                        onOpenChange={(next) => {
                            setIsAsking(next);
                            setError(null);
                        }}
                        onDelete={remove}
                    />
                </>
            )}
        </div>
    );
}

/** The address of a flight to copy, and to share where the browser can. Copying is announced. */
function FlightLink({ path }: { path: string }) {
    const id = useId();
    const url =
        typeof window === 'undefined' ? path : window.location.origin + path;
    const canShare = useSyncExternalStore(
        subscribeToNothing,
        () => 'share' in navigator,
        () => false,
    );
    const [, copy] = useClipboard();
    const [isCopied, setIsCopied] = useState(false);

    useEffect(() => {
        if (!isCopied) {
            return;
        }

        const timer = setTimeout(() => setIsCopied(false), 3000);

        return () => clearTimeout(timer);
    }, [isCopied]);

    return (
        <div className="flex flex-col gap-2">
            <SheetField id={id} label={t('Share flight')}>
                {(control) => (
                    <input
                        {...control}
                        readOnly
                        value={url}
                        onFocus={(event) => event.target.select()}
                    />
                )}
            </SheetField>
            <div className="flex flex-wrap gap-2">
                <TactileButton
                    variant="white"
                    className="self-start"
                    onClick={() => void copy(url).then(setIsCopied)}
                >
                    {isCopied ? (
                        <Check className="size-5" aria-hidden />
                    ) : (
                        <Copy className="size-5" aria-hidden />
                    )}
                    {t('Copy link')}
                </TactileButton>
                {canShare && (
                    <TactileButton
                        variant="white"
                        className="self-start"
                        onClick={() =>
                            void navigator.share({ url }).catch(() => {
                                // The person closed the sheet.
                            })
                        }
                    >
                        <Share2 className="size-5" aria-hidden />
                        {t('Share…')}
                    </TactileButton>
                )}
            </div>
            <p aria-live="polite" className="text-small">
                {isCopied ? t('Link copied') : ''}
            </p>
        </div>
    );
}

/** "Delete link", and the question that follows it. */
export function DeleteFlight({
    isOpen,
    isBusy,
    error,
    onOpenChange,
    onDelete,
}: {
    isOpen: boolean;
    isBusy: boolean;
    error: string | null;
    onOpenChange: (isOpen: boolean) => void;
    onDelete: () => void;
}) {
    return (
        <SheetDialog
            open={isOpen}
            onOpenChange={(next) => !isBusy && onOpenChange(next)}
        >
            <SheetDialogTrigger asChild>
                <TactileButton variant="white" className="self-start">
                    <Trash2 className="size-5" aria-hidden />
                    {t('Delete link')}
                </TactileButton>
            </SheetDialogTrigger>
            <SheetDialogContent
                title={t('Delete link')}
                description={t(
                    'Delete this flight link? The link stops working for everyone.',
                )}
            >
                {error !== null && (
                    <div className="overflow-hidden rounded-sheet">
                        <Banner tone="danger" icon={TriangleAlert}>
                            {error}
                        </Banner>
                    </div>
                )}
                <div className="flex flex-wrap gap-3">
                    <SheetDialogClose asChild>
                        <TactileButton variant="white" isDisabled={isBusy}>
                            {t('Cancel')}
                        </TactileButton>
                    </SheetDialogClose>
                    <TactileButton
                        variant="red"
                        isBusy={isBusy}
                        onClick={onDelete}
                    >
                        {t('Delete')}
                    </TactileButton>
                </div>
            </SheetDialogContent>
        </SheetDialog>
    );
}
