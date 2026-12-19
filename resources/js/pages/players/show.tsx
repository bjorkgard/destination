import { Head, Link, router, usePage } from '@inertiajs/react';
import { Check, Flame, Globe, Lock, Plane, Settings, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { FlightOverlay, FlightPoster } from '@/components/city/flight';
import { TypeBadge } from '@/components/game/badges';
import { Banner, BannerButton } from '@/components/game/banner';
import {
    GameButton,
    LinkButton,
    focusRing,
    rowNameClass,
} from '@/components/game/controls';
import { PlayerAvatar } from '@/components/players/avatar';
import { LineMap, LineMapLegend } from '@/components/players/line-map';
import { PointsChart } from '@/components/players/points-chart';
import { PageHeading } from '@/components/rooms/page-heading';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { useFlightView } from '@/hooks/use-flight';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { endsLabel, signed, typeName } from '@/lib/game';
import { claimedRoutes, defaultSplit, tripShare, winRate } from '@/lib/profile';
import { cn } from '@/lib/utils';
import { dashboard, home } from '@/routes';
import { create } from '@/routes/destination-goteborg/play';
import { create as createRoom } from '@/routes/destination-goteborg/rooms';
import { edit } from '@/routes/profile';
import type {
    ProfileMap,
    ProfileProps,
    Split,
    SplitStatistics,
} from '@/types/profile';
import { t, tc } from '@/lib/i18n';

/** The top routes before the rest is opened. */
const TOP_ROUTES = 5;

const ROUTES_SUMMARY_ID = 'routes-summary';

function splitName(split: Split): string {
    return split === 'people' ? t('With people') : t('Against bots');
}

const linkClass = cn(
    'inline-flex min-h-11 items-center gap-2 rounded-md text-white underline-offset-4 hover:underline',
    focusRing,
    'focus-visible:ring-offset-game-navy',
);

/** The owner's own profile, or the public profile of a player. */
export default function Show({
    player,
    isOwner,
    isPublic,
    statistics,
    claims,
    map,
    flight,
}: ProfileProps) {
    const { url } = usePage();
    const [split, setSplit] = useState<Split>(defaultSplit(statistics));
    const { view, fallBack } = useFlightView(flight);
    const [isWatching, setIsWatching] = useState(false);
    const watch = useRef<HTMLButtonElement>(null);
    const routes = claimedRoutes(claims, map);
    const claimed = routes.filter(({ route }) => !route.retired).length;
    const total = map.routes.filter(({ retired }) => !retired).length;
    const hasGames = statistics.people.games + statistics.bots.games > 0;
    const isPreview = isOwner && !isPublic && !url.startsWith(dashboard.url());
    const mapLabel =
        routes.length === 0
            ? t('Map of Göteborg. No routes claimed yet.')
            : tc(
                  "Map of Göteborg with :name's routes. :claimed of :total routes claimed. Most travelled: :route, :count time.|Map of Göteborg with :name's routes. :claimed of :total routes claimed. Most travelled: :route, :count times.",
                  routes[0].count,
                  {
                      name: player.handle,
                      claimed,
                      total,
                      route: endsLabel(routes[0].route, map),
                  },
              );

    const lineMap = (
        <LineMap
            map={map}
            claims={claims}
            label={mapLabel}
            describedBy={hasGames ? ROUTES_SUMMARY_ID : undefined}
        />
    );

    return (
        <main className="game min-h-dvh px-4 py-6 wrap-break-word lg:py-16">
            <Head title={isOwner ? t('Your profile') : player.handle} />
            <div className="mx-auto flex max-w-5xl flex-col gap-4">
                {isPreview && (
                    <div className="overflow-hidden rounded-lg">
                        <Banner
                            tone="warning"
                            icon={Lock}
                            isAlert={false}
                            action={
                                <BannerButton
                                    onClick={() =>
                                        router.visit(
                                            `${edit.url()}#public-profile`,
                                        )
                                    }
                                >
                                    {t('Make public')}
                                </BannerButton>
                            }
                        >
                            {t(
                                'Only you see this page. The profile is private.',
                            )}
                        </Banner>
                    </div>
                )}
                <nav className="flex min-h-11 items-center justify-between gap-4">
                    {isOwner ? (
                        <>
                            <Link href={edit()} className={linkClass}>
                                <Settings className="size-5" aria-hidden />
                                {t('Settings')}
                            </Link>
                            <LinkButton
                                href={create()}
                                className="focus-visible:ring-offset-game-navy"
                            >
                                {t('New game')}
                            </LinkButton>
                        </>
                    ) : (
                        <Link href={home()} className={linkClass}>
                            {t('Play')}
                        </Link>
                    )}
                </nav>
                <div>
                    {flight === null ? (
                        lineMap
                    ) : (
                        // The latest flight takes the top; the line map moves into the routes card.
                        <div className="flex flex-col gap-3">
                            <FlightPoster
                                map={map}
                                flight={flight}
                                name={player.handle}
                            />
                            {view !== null && (
                                <GameButton
                                    ref={watch}
                                    variant="outline"
                                    className="w-fit"
                                    onClick={() => setIsWatching(true)}
                                >
                                    <Plane className="size-5" aria-hidden />
                                    {t('Watch flight')}
                                </GameButton>
                            )}
                            {isWatching && view !== null && (
                                <FlightOverlay
                                    view={view}
                                    cars={flight.length}
                                    poster={
                                        <FlightPoster
                                            map={map}
                                            flight={flight}
                                            name={player.handle}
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
                    )}
                    <div className="mt-3 flex items-center gap-3 px-2 max-[20rem]:flex-col max-[20rem]:items-start lg:px-0">
                        <PlayerAvatar
                            handle={player.handle}
                            className="size-16 text-2xl lg:size-24 lg:text-4xl"
                        />
                        <div className="flex min-w-0 flex-col gap-1 text-white">
                            <PageHeading>{player.handle}</PageHeading>
                            {isOwner && (
                                <Link
                                    href={`${edit.url()}#public-profile`}
                                    className={cn(
                                        'inline-flex min-h-11 w-fit items-center',
                                        focusRing,
                                        'rounded-md focus-visible:ring-offset-game-navy',
                                    )}
                                >
                                    <span className="inline-flex items-center gap-1 rounded-md bg-game-tint px-2 py-0.5 text-sm font-medium text-game-navy">
                                        {isPublic ? (
                                            <Globe
                                                className="size-4"
                                                aria-hidden
                                            />
                                        ) : (
                                            <Lock
                                                className="size-4"
                                                aria-hidden
                                            />
                                        )}
                                        {isPublic ? t('Public') : t('Private')}
                                    </span>
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
                {flight === null && <LineMapLegend />}
                {hasGames ? (
                    <>
                        <SplitChoice
                            statistics={statistics}
                            split={split}
                            isOwner={isOwner}
                            onChange={setSplit}
                        />
                        <Statistics
                            statistics={statistics[split]}
                            handle={player.handle}
                            isOwner={isOwner}
                        >
                            {/* The map and the routes show every game, not the split. */}
                            <Card
                                title={isOwner ? t('Your routes') : t('Routes')}
                            >
                                {flight !== null && (
                                    <div className="game flex flex-col gap-2 rounded-lg bg-game-navy p-2">
                                        {lineMap}
                                        <LineMapLegend />
                                    </div>
                                )}
                                <RouteList
                                    routes={routes}
                                    map={map}
                                    summary={
                                        isOwner
                                            ? t(
                                                  'You have claimed :claimed of :total routes.',
                                                  { claimed, total },
                                              )
                                            : t(
                                                  ':name has claimed :claimed of :total routes.',
                                                  {
                                                      name: player.handle,
                                                      claimed,
                                                      total,
                                                  },
                                              )
                                    }
                                />
                            </Card>
                        </Statistics>
                    </>
                ) : (
                    <Card
                        title={
                            isOwner ? t('Your map is dark') : t('No games yet')
                        }
                    >
                        {isOwner ? (
                            <>
                                <p>
                                    {t(
                                        'Every route you claim lights up here. The more often, the brighter.',
                                    )}
                                </p>
                                <LinkButton href={create()}>
                                    {t('Play your first game')}
                                </LinkButton>
                            </>
                        ) : (
                            <p>
                                {t(':name has not played a game yet.', {
                                    name: player.handle,
                                })}
                            </p>
                        )}
                    </Card>
                )}
            </div>
        </main>
    );
}

function Card({
    title,
    className,
    children,
}: {
    title: string;
    className?: string;
    children: ReactNode;
}) {
    return (
        <section
            className={cn(
                'flex flex-col gap-3 rounded-lg bg-white p-4',
                className,
            )}
        >
            <h2 className="text-base/5.5 font-semibold">{title}</h2>
            {children}
        </section>
    );
}

function SplitChoice({
    statistics,
    split,
    isOwner,
    onChange,
}: {
    statistics: Record<Split, SplitStatistics>;
    split: Split;
    isOwner: boolean;
    onChange: (split: Split) => void;
}) {
    const splits = (['people', 'bots'] as const).filter(
        (each) => statistics[each].games > 0,
    );

    if (splits.length === 1) {
        return (
            <div className="flex flex-col gap-1 text-sm text-game-on-navy-muted">
                <p>
                    {splits[0] === 'bots'
                        ? t('All games were against bots.')
                        : t('All games were with people.')}
                </p>
                {isOwner && splits[0] === 'bots' && (
                    <Link
                        href={createRoom()}
                        className={cn(linkClass, 'w-fit underline')}
                    >
                        {t('Create a room and play with friends')}
                    </Link>
                )}
            </div>
        );
    }

    return (
        <ToggleGroup
            type="single"
            variant="outline"
            aria-label={t('Show statistics for')}
            value={split}
            onValueChange={(next) => {
                if (next !== '') {
                    onChange(next as Split);
                }
            }}
            className="w-full shadow-none! lg:w-fit"
        >
            {(['people', 'bots'] as const).map((each) => (
                <ToggleGroupItem
                    key={each}
                    value={each}
                    className={cn(
                        'h-auto min-h-11 flex-1 bg-white px-3 text-base data-[state=on]:bg-white data-[state=on]:inset-ring-2 data-[state=on]:inset-ring-game-blue lg:flex-none',
                        focusRing,
                        'focus-visible:ring-offset-game-navy',
                    )}
                >
                    {each === split && (
                        <Check
                            className="text-game-blue max-[20rem]:hidden"
                            aria-hidden
                        />
                    )}
                    {splitName(each)} · {statistics[each].games}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    );
}

function Statistics({
    statistics,
    handle,
    isOwner,
    children,
}: {
    statistics: SplitStatistics;
    handle: string;
    isOwner: boolean;
    /** At the end, below the records. */
    children: ReactNode;
}) {
    const leftEarly = statistics.leftEarly;

    return (
        <>
            <Card title={t('Key numbers')}>
                <dl className="grid grid-cols-2 gap-4 max-[20rem]:grid-cols-1 lg:grid-cols-5">
                    <KeyNumber
                        label={t('Games')}
                        value={String(statistics.games)}
                    />
                    <KeyNumber
                        label={t('Wins')}
                        value={String(statistics.wins)}
                    />
                    <KeyNumber
                        label={t('Win rate')}
                        value={winRate(statistics)}
                    />
                    <KeyNumber
                        label={t('Total points')}
                        value={signed(statistics.totalPoints)}
                    />
                    <KeyNumber
                        label={t('Best score')}
                        value={
                            statistics.bestScore === null
                                ? '–'
                                : signed(statistics.bestScore)
                        }
                        className="col-span-2 max-[20rem]:col-span-1 lg:col-span-1"
                    />
                </dl>
                {leftEarly > 0 && (
                    <p className="text-sm text-game-muted">
                        {isOwner
                            ? tc(
                                  ':count game you left counts as played, not as a win.|:count games you left count as played, not as wins.',
                                  leftEarly,
                              )
                            : tc(
                                  ':count game :name left counts as played, not as a win.|:count games :name left count as played, not as wins.',
                                  leftEarly,
                                  { name: handle },
                              )}
                    </p>
                )}
            </Card>
            <div className="grid gap-4 lg:grid-cols-2">
                <div className="flex flex-col gap-4">
                    <Card title={t('Points over time')}>
                        <PointsChart recent={statistics.recent} />
                    </Card>
                    <Card title={t('Trips')}>
                        <Trips
                            completed={statistics.tripsCompleted}
                            missed={statistics.tripsMissed}
                        />
                    </Card>
                </div>
                <div className="flex flex-col gap-4">
                    <Card title={t('Records')}>
                        <Records statistics={statistics} />
                    </Card>
                    {children}
                </div>
            </div>
        </>
    );
}

function KeyNumber({
    label,
    value,
    className,
}: {
    label: string;
    value: string;
    className?: string;
}) {
    return (
        <div className={cn('flex flex-col-reverse', className)}>
            <dt className="text-sm text-game-muted">{label}</dt>
            <dd className="text-[1.75rem]/8.5 font-semibold tabular-nums">
                {value}
            </dd>
        </div>
    );
}

function Trips({ completed, missed }: { completed: number; missed: number }) {
    const share = tripShare(completed, missed);

    if (share === null) {
        return <p>{t('No trips yet.')}</p>;
    }

    return (
        <>
            <div aria-hidden className="flex h-3 overflow-hidden rounded-full">
                <div
                    className="bg-game-success"
                    style={{ flexGrow: completed }}
                />
                <div className="bg-game-danger" style={{ flexGrow: missed }} />
            </div>
            <ul className="flex flex-col gap-1 tabular-nums">
                <li className="flex items-center gap-2">
                    <Check className="size-5 text-game-success" aria-hidden />
                    {t(':count completed', { count: completed })}
                </li>
                <li className="flex items-center gap-2">
                    <X className="size-5 text-game-danger" aria-hidden />
                    {t(':count missed', { count: missed })}
                </li>
            </ul>
            <p className="text-sm text-game-muted">
                {t(':percent% completed', { percent: share })}
            </p>
        </>
    );
}

function Records({ statistics }: { statistics: SplitStatistics }) {
    const { favouriteType, longestRoute, streak } = statistics;

    return (
        <dl className="flex flex-col">
            <RecordRow label={t('Favourite vehicle')}>
                {favouriteType === null ? (
                    '–'
                ) : (
                    <span className="flex flex-wrap items-center gap-2">
                        <TypeBadge type={favouriteType.type} />
                        {typeName(favouriteType.type)},{' '}
                        {tc(':count car|:count cars', favouriteType.cars)}
                    </span>
                )}
            </RecordRow>
            <RecordRow label={t('Longest route')}>
                {tc(':count car|:count cars', longestRoute)}
            </RecordRow>
            <RecordRow label={t('Winning streak')}>
                <span className="flex items-center gap-2">
                    <Flame className="size-5" aria-hidden />
                    {streak === 0
                        ? t('No streak right now')
                        : tc(
                              ':count win in a row|:count wins in a row',
                              streak,
                          )}
                </span>
            </RecordRow>
        </dl>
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
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-game-tint py-1 last:border-b-0">
            <dt className="text-game-muted">{label}</dt>
            <dd className="font-medium tabular-nums">{children}</dd>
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
            className="flex min-h-11 items-center gap-3 max-[20rem]:flex-wrap"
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
            <ul className="flex flex-col">
                {routes.slice(0, TOP_ROUTES).map(row)}
            </ul>
            {routes.length > TOP_ROUTES && (
                <Collapsible open={isOpen} onOpenChange={setIsOpen}>
                    <CollapsibleContent>
                        <ul className="flex flex-col">
                            {routes.slice(TOP_ROUTES).map(row)}
                        </ul>
                    </CollapsibleContent>
                    <CollapsibleTrigger asChild>
                        <GameButton variant="ghost" className="-ms-2 px-2">
                            {isOpen
                                ? t('Show fewer')
                                : t('Show all :count routes', {
                                      count: routes.length,
                                  })}
                        </GameButton>
                    </CollapsibleTrigger>
                </Collapsible>
            )}
        </>
    );
}
