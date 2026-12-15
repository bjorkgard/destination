import { Head, Link, router, usePage } from '@inertiajs/react';
import { Check, Flame, Globe, Lock, Settings, X } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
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
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { endsLabel, plural, signed, typeName } from '@/lib/game';
import { claimedRoutes, defaultSplit, tripShare, winRate } from '@/lib/profile';
import { cn } from '@/lib/utils';
import { dashboard, home } from '@/routes';
import { create } from '@/routes/games';
import { create as createRoom } from '@/routes/rooms';
import { edit } from '@/routes/profile';
import type {
    ProfileMap,
    ProfileProps,
    Split,
    SplitStatistics,
} from '@/types/profile';

/** The top routes before the rest is opened. */
const TOP_ROUTES = 5;

const ROUTES_SUMMARY_ID = 'routes-summary';

const SPLIT_NAMES: Record<Split, string> = {
    people: 'With people',
    bots: 'Against bots',
};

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
}: ProfileProps) {
    const { url } = usePage();
    const [split, setSplit] = useState<Split>(defaultSplit(statistics));
    const routes = claimedRoutes(claims, map);
    const claimed = routes.filter(({ route }) => !route.retired).length;
    const total = map.routes.filter(({ retired }) => !retired).length;
    const hasGames = statistics.people.games + statistics.bots.games > 0;
    const isPreview = isOwner && !isPublic && !url.startsWith(dashboard.url());
    const mapLabel =
        routes.length === 0
            ? 'Map of Göteborg. No routes claimed yet.'
            : `Map of Göteborg with ${player.handle}'s routes. ${claimed} of ${total} routes claimed. Most travelled: ${endsLabel(routes[0].route, map)}, ${plural(routes[0].count, 'time')}.`;

    return (
        <main className="game min-h-dvh px-4 py-6 wrap-break-word lg:py-16">
            <Head title={isOwner ? 'Your profile' : player.handle} />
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
                                    Make public
                                </BannerButton>
                            }
                        >
                            Only you see this page. The profile is private.
                        </Banner>
                    </div>
                )}
                <nav className="flex min-h-11 items-center justify-between gap-4">
                    {isOwner ? (
                        <>
                            <Link href={edit()} className={linkClass}>
                                <Settings className="size-5" aria-hidden />
                                Settings
                            </Link>
                            <LinkButton
                                href={create()}
                                className="focus-visible:ring-offset-game-navy"
                            >
                                New game
                            </LinkButton>
                        </>
                    ) : (
                        <Link href={home()} className={linkClass}>
                            Play
                        </Link>
                    )}
                </nav>
                <div>
                    <LineMap
                        map={map}
                        claims={claims}
                        label={mapLabel}
                        describedBy={hasGames ? ROUTES_SUMMARY_ID : undefined}
                    />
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
                                        {isPublic ? 'Public' : 'Private'}
                                    </span>
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
                <LineMapLegend />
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
                            <Card title={isOwner ? 'Your routes' : 'Routes'}>
                                <RouteList
                                    routes={routes}
                                    claimed={claimed}
                                    total={total}
                                    map={map}
                                    who={
                                        isOwner
                                            ? 'You have'
                                            : `${player.handle} has`
                                    }
                                />
                            </Card>
                        </Statistics>
                    </>
                ) : (
                    <Card title={isOwner ? 'Your map is dark' : 'No games yet'}>
                        {isOwner ? (
                            <>
                                <p>
                                    Every route you claim lights up here. The
                                    more often, the brighter.
                                </p>
                                <LinkButton href={create()}>
                                    Play your first game
                                </LinkButton>
                            </>
                        ) : (
                            <p>{player.handle} has not played a game yet.</p>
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
                        ? 'All games were against bots.'
                        : 'All games were with people.'}
                </p>
                {isOwner && splits[0] === 'bots' && (
                    <Link
                        href={createRoom()}
                        className={cn(linkClass, 'w-fit underline')}
                    >
                        Create a room and play with friends
                    </Link>
                )}
            </div>
        );
    }

    return (
        <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Show statistics for"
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
                    {SPLIT_NAMES[each]} · {statistics[each].games}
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
            <Card title="Key numbers">
                <dl className="grid grid-cols-2 gap-4 max-[20rem]:grid-cols-1 lg:grid-cols-5">
                    <KeyNumber label="Games" value={String(statistics.games)} />
                    <KeyNumber label="Wins" value={String(statistics.wins)} />
                    <KeyNumber label="Win rate" value={winRate(statistics)} />
                    <KeyNumber
                        label="Total points"
                        value={signed(statistics.totalPoints)}
                    />
                    <KeyNumber
                        label="Best score"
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
                        {plural(leftEarly, 'game')} {isOwner ? 'you' : handle}{' '}
                        left {leftEarly === 1 ? 'counts' : 'count'} as played,
                        not as {leftEarly === 1 ? 'a win' : 'wins'}.
                    </p>
                )}
            </Card>
            <div className="grid gap-4 lg:grid-cols-2">
                <div className="flex flex-col gap-4">
                    <Card title="Points over time">
                        <PointsChart recent={statistics.recent} />
                    </Card>
                    <Card title="Trips">
                        <Trips
                            completed={statistics.tripsCompleted}
                            missed={statistics.tripsMissed}
                        />
                    </Card>
                </div>
                <div className="flex flex-col gap-4">
                    <Card title="Records">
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
        return <p>No trips yet.</p>;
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
                    {completed} completed
                </li>
                <li className="flex items-center gap-2">
                    <X className="size-5 text-game-danger" aria-hidden />
                    {missed} missed
                </li>
            </ul>
            <p className="text-sm text-game-muted">{share}% completed</p>
        </>
    );
}

function Records({ statistics }: { statistics: SplitStatistics }) {
    const { favouriteType, longestRoute, streak } = statistics;

    return (
        <dl className="flex flex-col">
            <RecordRow label="Favourite vehicle">
                {favouriteType === null ? (
                    '–'
                ) : (
                    <span className="flex flex-wrap items-center gap-2">
                        <TypeBadge type={favouriteType.type} />
                        {typeName(favouriteType.type)},{' '}
                        {plural(favouriteType.cars, 'car')}
                    </span>
                )}
            </RecordRow>
            <RecordRow label="Longest route">
                {plural(longestRoute, 'car')}
            </RecordRow>
            <RecordRow label="Winning streak">
                <span className="flex items-center gap-2">
                    <Flame className="size-5" aria-hidden />
                    {streak === 0
                        ? 'No streak right now'
                        : `${plural(streak, 'win')} in a row`}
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
    claimed,
    total,
    map,
    who,
}: {
    routes: ReturnType<typeof claimedRoutes>;
    claimed: number;
    total: number;
    map: ProfileMap;
    who: string;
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
                {route.retired && ' (retired)'}
            </span>
            <span className="tabular-nums">{plural(count, 'time')}</span>
        </li>
    );

    return (
        <>
            <p id={ROUTES_SUMMARY_ID}>
                {who} claimed {claimed} of {total} routes.
            </p>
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
                                ? 'Show fewer'
                                : `Show all ${routes.length} routes`}
                        </GameButton>
                    </CollapsibleTrigger>
                </Collapsible>
            )}
        </>
    );
}
