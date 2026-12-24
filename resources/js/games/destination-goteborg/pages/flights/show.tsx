import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { CityCorner } from '@/components/city/city-corner';
import {
    FlightCanvas,
    FlightPoster,
    PauseButton,
} from '@/components/city/flight';
import { LinkButton, focusRing } from '@/components/game/controls';
import { DeleteFlight } from '@/games/destination-goteborg/components/game/your-flight';
import { SLUG } from '@/games/destination-goteborg/lib/slug';
import { PlayerAvatar } from '@/components/players/avatar';
import { profilePath } from '@/components/players/visibility';
import { PageHeading } from '@/components/rooms/page-heading';
import { useFlightScene, useFlightView } from '@/hooks/use-flight';
import type { FlightView } from '@/hooks/use-flight';
import { useVisit } from '@/hooks/use-visit';
import type { Flight } from '@/lib/city/flight';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { destroy } from '@/routes/destination-goteborg/flights';
import { create } from '@/routes/destination-goteborg/play';
import type { ProfileMap } from '@/types/profile';

/**
 * A shared flight, for anyone with the link: only the owner's handle, score and route. The 3D flight plays over the
 * poster when every gate passes.
 */
export default function Show({
    token,
    player,
    isOwner,
    isPublic,
    score,
    date,
    flight,
    map,
}: {
    token: string;
    player: { handle: string; avatar: string | null };
    isOwner: boolean;
    isPublic: boolean;
    score: number;
    date: string;
    flight: Flight;
    map: ProfileMap;
}) {
    const { view, fallBack } = useFlightView(flight);

    return (
        <main className="game relative isolate flex min-h-dvh flex-col text-white">
            <Head
                title={tc(
                    ':handle flew :count car through Göteborg|:handle flew :count cars through Göteborg',
                    flight.length,
                    { handle: player.handle },
                )}
            />
            <div className="fixed inset-0 flex h-dvh items-center justify-center bg-game-navy p-4">
                <FlightPoster
                    map={map}
                    flight={flight}
                    name={player.handle}
                    className="max-h-full"
                />
            </div>
            {view !== null && (
                <SharedFlightScene
                    view={view}
                    cars={flight.length}
                    onFail={fallBack}
                />
            )}
            <div className="relative mt-auto flex w-full flex-col gap-3 p-4 lg:max-w-md lg:ps-10 lg:pb-16">
                <section className="flex flex-col gap-1 rounded-lg bg-game-navy/80 p-4 text-white">
                    <div className="flex items-center gap-3">
                        <PlayerAvatar
                            handle={player.handle}
                            avatar={player.avatar}
                            className="size-12 text-xl"
                        />
                        <PageHeading>{player.handle}</PageHeading>
                    </div>
                    <p className="text-xl font-semibold">
                        {tc(':count point|:count points', score)}
                    </p>
                    <p>
                        {tc(
                            'Longest route :count car|Longest route :count cars',
                            flight.length,
                        )}
                    </p>
                    <p className="text-game-on-navy-muted">{date}</p>
                </section>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <LinkButton
                        href={create()}
                        className="focus-visible:ring-offset-game-navy"
                    >
                        {t('Play')}
                    </LinkButton>
                    {isPublic && (
                        <Link
                            href={profilePath(player.handle, SLUG)}
                            className={cn(
                                'inline-flex min-h-11 items-center rounded-md bg-game-navy/70 px-2 font-medium text-white underline-offset-4 hover:underline',
                                focusRing,
                                'focus-visible:ring-white focus-visible:ring-offset-game-navy',
                            )}
                        >
                            {t('View profile')}
                        </Link>
                    )}
                    {isOwner && <DeleteOwnFlight token={token} />}
                </div>
            </div>
        </main>
    );
}

/** The flight over the poster, its pause control at the top, and the map's sources in the corner. */
function SharedFlightScene({
    view,
    cars,
    onFail,
}: {
    view: FlightView;
    cars: number;
    onFail: () => void;
}) {
    const scene = useFlightScene(view, cars, onFail);

    return (
        <>
            <div aria-hidden className="fixed inset-0 h-dvh">
                <FlightCanvas
                    container={scene.container}
                    isReady={scene.isReady}
                />
            </div>
            {scene.isReady && (
                <div className="fixed end-2 top-2 z-20 rounded-md bg-game-navy/80">
                    <PauseButton
                        isPaused={scene.isPaused}
                        onToggle={scene.togglePause}
                    />
                </div>
            )}
            <CityCorner
                isRunning={false}
                isPaused={false}
                onTogglePause={() => {}}
            />
        </>
    );
}

/** The owner deletes the link after a question, and goes to the profile, which says it is done. */
function DeleteOwnFlight({ token }: { token: string }) {
    const [isOpen, setIsOpen] = useState(false);
    const { visit, pending, error, clearError } = useVisit();

    return (
        <div className="rounded-md bg-white">
            <DeleteFlight
                isOpen={isOpen}
                isBusy={pending !== null}
                error={
                    error === null
                        ? null
                        : t('Could not delete the link. Try again.')
                }
                onOpenChange={(next) => {
                    setIsOpen(next);
                    clearError();
                }}
                onDelete={() => visit('delete', destroy(token))}
            />
        </div>
    );
}
