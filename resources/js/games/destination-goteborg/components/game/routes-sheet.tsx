import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { PlayerMarker, TypeBadge } from '@/components/game/badges';
import {
    SheetDialog,
    SheetDialogContent,
} from '@/components/table/sheet-dialog';
import { TactileButton } from '@/components/table/tactile-button';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import {
    claimedRoutes,
    endsLabel,
    findStation,
    isChoosingTrips,
    isWaiting,
    listRoutes,
    routeFacts,
    routePoints,
    routeStatus,
    typeName,
} from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { timeLabel } from '@/lib/live';
import { cn } from '@/lib/utils';
import type { GameData, GameMap, Route, Rules } from '@/types/game';

/** The button that opens the sheet, among the piles or on the board. */
export const ROUTES_BUTTON_ID = 'open-routes';

/** Set by a tap on the board. */
export type RouteFilter = { stationId: string } | { routeIds: string[] } | null;

export function routeRowId(routeId: string): string {
    return `route-row-${routeId}`;
}

/** Whether the list has this route. Without a filter it has at least those that you can claim. */
export function isListed(route: Route, filter: RouteFilter): boolean {
    if (filter === null) {
        return true;
    }

    return 'stationId' in filter
        ? [route.from, route.to].includes(filter.stationId)
        : filter.routeIds.includes(route.id);
}

type Knowledge = {
    game: GameData;
    map: GameMap;
    rules: Rules;
    claimable: Set<string>;
    filter: RouteFilter;
    /** What the guide says now. The sheet covers its card. */
    note?: string;
    /** Left out while nothing can be picked. The rows then only tell the facts. */
    onSelect?: (routeId: string) => void;
    onShowAll: () => void;
};

/** The routes as a list: the equal way in to those on the board. */
export function RoutesSheet({
    deadline,
    isOpen,
    onClose,
    onCloseAutoFocus,
    ...knowledge
}: Knowledge & {
    deadline: number | null;
    isOpen: boolean;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    return (
        <SheetDialog open={isOpen} onOpenChange={onClose}>
            <SheetDialogContent
                title={titleOf(knowledge)}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                {knowledge.note !== undefined && (
                    <p className="text-body">{knowledge.note}</p>
                )}
                <TimeLeft deadline={deadline} />
                <RouteList {...knowledge} />
            </SheetDialogContent>
        </SheetDialog>
    );
}

function titleOf({ game, map, claimable, filter }: Knowledge): string {
    if (filter !== null) {
        return 'stationId' in filter
            ? t('Routes from :station', {
                  station: findStation(map, filter.stationId).name,
              })
            : t('Routes here');
    }

    return isWaiting(game)
        ? t('Routes you can claim on your turn')
        : t('Routes you can claim (:count)', { count: claimable.size });
}

/** The sheet covers the status line. Apart from the list, which need not be drawn every second. */
function TimeLeft({ deadline }: { deadline: number | null }) {
    const secondsLeft = useSecondsLeft(deadline);

    return (
        secondsLeft !== null && (
            <p className="text-label tabular-nums">
                {t('Time left')} {timeLabel(secondsLeft)}
            </p>
        )
    );
}

function RouteList({
    game,
    map,
    rules,
    claimable,
    filter,
    onSelect,
    onShowAll,
}: Knowledge) {
    const [isShowingOpen, setIsShowingOpen] = useState(false);
    const owners = claimedRoutes(game);

    if (filter !== null) {
        const routes = map.routes.filter((route) => isListed(route, filter));

        return (
            <>
                {list(routes)}
                <TactileButton
                    // The guide points at it.
                    data-show-all=""
                    variant="white"
                    onClick={onShowAll}
                    className="self-start"
                >
                    {t('Show all')}
                </TactileButton>
            </>
        );
    }

    const { phase } = game.view;
    const isWatching = isWaiting(game);
    const notNow = isWatching
        ? null
        : isChoosingTrips(phase)
          ? t('Choose your trips first.')
          : phase === 'choose_second_card'
            ? t('You can claim routes on your next turn.')
            : null;

    if (notNow !== null) {
        return <p className="text-body">{notNow}</p>;
    }

    return (
        <>
            {claimable.size === 0 && (
                <p className="text-body">
                    {phase === 'finished'
                        ? t('The game is over.')
                        : isWatching
                          ? t('Wait for your turn.')
                          : t(
                                'You cannot pay for any route yet. Draw more cards.',
                            )}
                </p>
            )}
            {list(
                map.routes.filter(
                    (route) =>
                        claimable.has(route.id) ||
                        (isShowingOpen &&
                            routeStatus(route, owners, game, rules) === 'open'),
                ),
            )}
            <TactileButton
                variant="white"
                onClick={() => setIsShowingOpen(!isShowingOpen)}
                className="self-start"
            >
                {isShowingOpen
                    ? t('Show only routes I can claim')
                    : t('Show all open routes')}
            </TactileButton>
        </>
    );

    function list(routes: Route[]) {
        return (
            routes.length > 0 && (
                <ul className="-mx-2 flex flex-col">
                    {listRoutes(routes, claimable, map).map((route) => (
                        <li key={route.id}>
                            <RouteRow
                                route={route}
                                map={map}
                                rules={rules}
                                owner={owners.get(route.id)}
                                game={game}
                                onSelect={onSelect}
                            />
                        </li>
                    ))}
                </ul>
            )
        );
    }
}

function RouteRow({
    route,
    map,
    rules,
    owner,
    game,
    onSelect,
}: {
    route: Route;
    map: GameMap;
    rules: Rules;
    owner: number | undefined;
    game: GameData;
    onSelect?: (routeId: string) => void;
}) {
    const ownerName = owner === undefined ? null : game.seats[owner].name;
    const label = [
        endsLabel(route, map, t('to')),
        typeName(route.type),
        tc(':count car|:count cars', route.length),
        tc(':count point|:count points', routePoints(route, rules)),
        ...(ownerName === null
            ? []
            : [t('claimed by :name', { name: ownerName })]),
    ].join(', ');

    const className =
        'flex min-h-14 w-full items-center gap-3 rounded-sheet px-2 py-1 text-start max-[20rem]:flex-wrap';
    const facts = (
        <>
            {owner === undefined ? (
                <TypeBadge type={route.type} />
            ) : (
                <PlayerMarker seat={owner} className="mx-0.5 size-6" />
            )}
            <span className="min-w-0 flex-1 wrap-break-word max-[20rem]:basis-full">
                <span className="block text-label">
                    {endsLabel(route, map)}
                </span>
                <span className="block text-small text-ink-soft">
                    {ownerName === null
                        ? routeFacts(route, rules)
                        : t('Claimed by :name', { name: ownerName })}
                </span>
            </span>
        </>
    );

    if (onSelect === undefined) {
        return (
            <>
                <span className="sr-only">{label}</span>
                <span aria-hidden className={className}>
                    {facts}
                </span>
            </>
        );
    }

    return (
        <button
            type="button"
            id={routeRowId(route.id)}
            aria-label={label}
            onClick={() => onSelect(route.id)}
            className={cn(
                className,
                'cursor-pointer outline-none hover:bg-sheet-soft focus-visible:focus-table-inset',
            )}
        >
            {facts}
            <ChevronRight
                className="size-5 shrink-0 max-[20rem]:hidden"
                aria-hidden
            />
        </button>
    );
}
