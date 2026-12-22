import { Check, Plane, TramFront, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { FlightOverlay, FlightPoster } from '@/components/city/flight';
import { TypeBadge } from '@/components/game/badges';
import { rowNameClass } from '@/components/game/controls';
import { LineMap, LineMapLegend } from '@/components/players/line-map';
import { ProfilePart } from '@/components/players/profile-part';
import { TactileButton } from '@/components/table/tactile-button';
import TextLink from '@/components/text-link';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { useFlightView } from '@/hooks/use-flight';
import type { Flight } from '@/lib/city/flight';
import { endsLabel, typeName } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { claimedRoutes, tripShare } from '@/lib/profile';
import { cn } from '@/lib/utils';
import { create } from '@/routes/destination-goteborg/play';
import { create as createRoom } from '@/routes/destination-goteborg/rooms';
import type { RouteType } from '@/types/game';
import type { GamePartProps, ProfileMap, Split } from '@/types/profile';

/** The top routes before the rest is opened. */
const TOP_ROUTES = 5;

const ROUTES_SUMMARY_ID = 'routes-summary';

type SplitDetails = {
    games: number;
    tripsCompleted: number;
    tripsMissed: number;
    longestRoute: number;
    /** Taxis never count. Null when no route type paid for anything. */
    favouriteType: { type: RouteType; cars: number } | null;
};

/** From SummarizeProfile in the game's module. */
type ProfileDetails = Record<Split, SplitDetails> & {
    /** How many times each route was claimed over all games, by route ID. Unclaimed routes are left out. */
    claims: Record<string, number>;
    map: ProfileMap;
    /** The latest finished game with a route of 1 car or more, or null. */
    flight: Flight | null;
};

type Props = GamePartProps<ProfileDetails>;

export function Mark() {
    return (
        <span className="flex size-full items-center justify-center bg-game-navy text-white">
            <TramFront className="size-3/5" />
        </span>
    );
}

export function Actions() {
    return <TactileButton href={create()}>{t('New game')}</TactileButton>;
}

/** The latest flight of all games, or the line map until there is one. */
export function Showpiece({ details, player }: Props) {
    if (details.flight === null) {
        return <RouteMap details={details} name={player.handle} />;
    }

    return (
        <LatestFlight
            map={details.map}
            flight={details.flight}
            name={player.handle}
        />
    );
}

export function Details({ details, split, player, isOwner }: Props) {
    const { tripsCompleted, tripsMissed, longestRoute, favouriteType } =
        details[split];
    const hasTrips = tripsCompleted + tripsMissed > 0;
    const hasRecords = longestRoute > 0 || favouriteType !== null;
    const routes = claimedRoutes(details.claims, details.map);
    const counts = routeCounts(routes, details.map);

    return (
        <>
            {isOwner && details.people.games === 0 && (
                <TextLink
                    href={createRoom()}
                    className="inline-flex min-h-11 items-center self-start rounded-sheet text-body text-link"
                >
                    {t('Create a room and play with friends')}
                </TextLink>
            )}
            {(hasTrips || hasRecords) && (
                <div className="grid gap-6 sm:gap-10 md:grid-cols-2">
                    {hasTrips && (
                        <ProfilePart title={t('Trips')}>
                            <Trips
                                completed={tripsCompleted}
                                missed={tripsMissed}
                            />
                        </ProfilePart>
                    )}
                    {hasRecords && (
                        <ProfilePart title={t('Records')}>
                            <dl>
                                {favouriteType !== null && (
                                    <RecordRow label={t('Favourite vehicle')}>
                                        <TypeBadge type={favouriteType.type} />
                                        {typeName(favouriteType.type)},{' '}
                                        {tc(
                                            ':count car|:count cars',
                                            favouriteType.cars,
                                        )}
                                    </RecordRow>
                                )}
                                {longestRoute > 0 && (
                                    <RecordRow label={t('Longest route')}>
                                        {tc(
                                            ':count car|:count cars',
                                            longestRoute,
                                        )}
                                    </RecordRow>
                                )}
                            </dl>
                        </ProfilePart>
                    )}
                </div>
            )}
            {routes.length > 0 && (
                <ProfilePart title={isOwner ? t('Your routes') : t('Routes')}>
                    <p className="text-small text-ink-soft">
                        {t(
                            'The routes count all games, with people and against bots.',
                        )}
                    </p>
                    {/* Without a flight the map stands at the top. */}
                    {details.flight !== null && (
                        <RouteMap details={details} name={player.handle} />
                    )}
                    <RouteList
                        routes={routes}
                        map={details.map}
                        summary={
                            isOwner
                                ? t(
                                      'You have claimed :claimed of :total routes.',
                                      counts,
                                  )
                                : t(
                                      ':name has claimed :claimed of :total routes.',
                                      {
                                          name: player.handle,
                                          ...counts,
                                      },
                                  )
                        }
                    />
                </ProfilePart>
            )}
        </>
    );
}

/** Of the routes that are still played. */
function routeCounts(
    routes: ReturnType<typeof claimedRoutes>,
    map: ProfileMap,
): { claimed: number; total: number } {
    return {
        claimed: routes.filter(({ route }) => !route.retired).length,
        total: map.routes.filter(({ retired }) => !retired).length,
    };
}

function LatestFlight({
    map,
    flight,
    name,
}: {
    map: ProfileMap;
    flight: Flight;
    name: string;
}) {
    const { view, fallBack } = useFlightView(flight);
    const [isWatching, setIsWatching] = useState(false);
    const watch = useRef<HTMLButtonElement>(null);

    return (
        <div className="flex flex-col items-start gap-3">
            <div className="game w-full rounded-box p-2">
                <FlightPoster map={map} flight={flight} name={name} />
            </div>
            {view !== null && (
                <TactileButton
                    ref={watch}
                    variant="white"
                    onClick={() => setIsWatching(true)}
                >
                    <Plane className="size-5" aria-hidden />
                    {t('Watch flight')}
                </TactileButton>
            )}
            {isWatching && view !== null && (
                <FlightOverlay
                    view={view}
                    cars={flight.length}
                    poster={
                        <FlightPoster
                            map={map}
                            flight={flight}
                            name={name}
                            className="max-h-full"
                        />
                    }
                    returnFocus={watch}
                    onClose={() => setIsWatching(false)}
                    onFail={() => {
                        setIsWatching(false);
                        fallBack();
                    }}
                />
            )}
        </div>
    );
}

/** Every route claimed over all games, on the dark map. */
function RouteMap({
    details,
    name,
}: {
    details: ProfileDetails;
    name: string;
}) {
    const { claims, map } = details;
    const routes = claimedRoutes(claims, map);

    return (
        <div className="game flex flex-col gap-2 rounded-box p-2">
            <LineMap
                map={map}
                claims={claims}
                label={
                    routes.length === 0
                        ? t('Map of Göteborg. No routes claimed yet.')
                        : tc(
                              "Map of Göteborg with :name's routes. :claimed of :total routes claimed. Most travelled: :route, :count time.|Map of Göteborg with :name's routes. :claimed of :total routes claimed. Most travelled: :route, :count times.",
                              routes[0].count,
                              {
                                  name,
                                  ...routeCounts(routes, map),
                                  route: endsLabel(routes[0].route, map),
                              },
                          )
                }
                describedBy={routes.length > 0 ? ROUTES_SUMMARY_ID : undefined}
            />
            <LineMapLegend />
        </div>
    );
}

function Trips({ completed, missed }: { completed: number; missed: number }) {
    return (
        <>
            <div
                aria-hidden
                className="flex h-3 gap-0.5 overflow-hidden rounded-full"
            >
                <div className="bg-success" style={{ flexGrow: completed }} />
                <div className="bg-line" style={{ flexGrow: missed }} />
            </div>
            <ul className="flex flex-col gap-1 tabular-nums">
                <li className="flex items-center gap-2">
                    <Check className="size-5 text-success" aria-hidden />
                    {t(':count completed', { count: completed })}
                </li>
                <li className="flex items-center gap-2">
                    <X className="size-5 text-ink-soft" aria-hidden />
                    {t(':count missed', { count: missed })}
                </li>
            </ul>
            <p className="text-small text-ink-soft">
                {t(':percent% completed', {
                    percent: tripShare(completed, missed) ?? 0,
                })}
            </p>
        </>
    );
}

function RecordRow({
    label,
    children,
}: {
    label: string;
    children: ReactNode;
}) {
    return (
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line py-1">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="flex flex-wrap items-center gap-2 tabular-nums">
                {children}
            </dd>
        </div>
    );
}

function RouteList({
    routes,
    map,
    summary,
}: {
    routes: ReturnType<typeof claimedRoutes>;
    map: ProfileMap;
    summary: string;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const row = ({ route, count }: (typeof routes)[number]) => (
        <li
            key={route.id}
            className="flex min-h-11 items-center gap-3 border-t border-line max-[20rem]:flex-wrap"
        >
            <TypeBadge type={route.type} />
            <span className={rowNameClass}>
                {endsLabel(route, map)}
                {route.retired && ` (${t('retired')})`}
            </span>
            <span className="tabular-nums">
                {tc(':count time|:count times', count)}
            </span>
        </li>
    );

    return (
        <>
            <p id={ROUTES_SUMMARY_ID}>{summary}</p>
            <ul>{routes.slice(0, TOP_ROUTES).map(row)}</ul>
            {routes.length > TOP_ROUTES && (
                <Collapsible
                    open={isOpen}
                    onOpenChange={setIsOpen}
                    className={cn(
                        'flex flex-col gap-3',
                        // The rest of the list follows its first rows without a gap.
                        isOpen && '-mt-3',
                    )}
                >
                    <CollapsibleContent>
                        <ul>{routes.slice(TOP_ROUTES).map(row)}</ul>
                    </CollapsibleContent>
                    <CollapsibleTrigger asChild>
                        <TactileButton variant="white" className="self-start">
                            {isOpen
                                ? t('Show fewer')
                                : t('Show all :count routes', {
                                      count: routes.length,
                                  })}
                        </TactileButton>
                    </CollapsibleTrigger>
                </Collapsible>
            )}
        </>
    );
}
