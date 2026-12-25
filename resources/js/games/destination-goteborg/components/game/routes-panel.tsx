import { ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import { PlayerMarker, TypeBadge } from '@/components/game/badges';
import {
    GameButton,
    PanelHeading,
    StickyAction,
    focusRing,
    rowClass,
    rowNameClass,
} from '@/components/game/controls';
import type { Moves } from '@/components/game/controls';
import { FIELD } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import {
    claimedRoutes,
    endsLabel,
    findRoute,
    findStation,
    isChoosingTrips,
    isSamePayment,
    isWaiting,
    listRoutes,
    paymentLabel,
    paymentsFor,
    routeFacts,
    routePoints,
    routeStatus,
    typeName,
    unavailableReason,
} from '@/lib/game';
import type { Payment } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { GameData, GameMap, Route, Rules } from '@/types/game';
import { t, tc } from '@/lib/i18n';

/** Set by a tap on the board. */
export type RouteFilter = { stationId: string } | { routeIds: string[] } | null;

export function routeRowId(routeId: string): string {
    return `route-row-${routeId}`;
}

export function RoutesPanel({
    game,
    map,
    rules,
    claimable,
    filter,
    routeId,
    moves,
    onOpen,
    onClose,
    onShowAll,
}: {
    game: GameData;
    map: GameMap;
    rules: Rules;
    claimable: Set<string>;
    filter: RouteFilter;
    /** The route to show on its own, or null for the list. */
    routeId: string | null;
    moves: Moves;
    onOpen: (routeId: string) => void;
    onClose: () => void;
    onShowAll: () => void;
}) {
    const [isShowingOpen, setIsShowingOpen] = useState(false);
    const owners = claimedRoutes(game);

    if (routeId !== null) {
        return (
            <RouteDetail
                key={routeId}
                route={findRoute(map, routeId)}
                game={game}
                map={map}
                rules={rules}
                moves={moves}
                onClose={onClose}
            />
        );
    }

    if (filter !== null) {
        const routes = map.routes.filter((route) =>
            'stationId' in filter
                ? [route.from, route.to].includes(filter.stationId)
                : filter.routeIds.includes(route.id),
        );

        return (
            <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                    <PanelHeading>
                        {'stationId' in filter
                            ? t('Routes from :station', {
                                  station: findStation(map, filter.stationId)
                                      .name,
                              })
                            : t('Routes here')}
                    </PanelHeading>
                    <GameButton
                        variant="ghost"
                        onClick={onShowAll}
                        className="-my-3 shrink-0"
                    >
                        {t('Show all')}
                    </GameButton>
                </div>
                {list(routes)}
            </div>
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

    return (
        <div className="flex flex-col gap-2">
            <PanelHeading>
                {isWatching
                    ? t('Routes you can claim on your turn')
                    : t('Routes you can claim (:count)', {
                          count: claimable.size,
                      })}
            </PanelHeading>
            {notNow !== null ? (
                <p>{notNow}</p>
            ) : (
                <>
                    {claimable.size === 0 && (
                        <p>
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
                                    routeStatus(route, owners, game, rules) ===
                                        'open'),
                        ),
                    )}
                    <GameButton
                        variant="ghost"
                        onClick={() => setIsShowingOpen(!isShowingOpen)}
                        className="self-start"
                    >
                        {isShowingOpen
                            ? t('Show only routes I can claim')
                            : t('Show all open routes')}
                    </GameButton>
                </>
            )}
        </div>
    );

    function list(routes: Route[]) {
        return (
            <ul className="flex flex-col gap-1">
                {listRoutes(routes, claimable, map).map((route) => (
                    <li key={route.id}>
                        <RouteRow
                            route={route}
                            map={map}
                            rules={rules}
                            owner={owners.get(route.id)}
                            game={game}
                            onOpen={onOpen}
                        />
                    </li>
                ))}
            </ul>
        );
    }
}

function RouteRow({
    route,
    map,
    rules,
    owner,
    game,
    onOpen,
}: {
    route: Route;
    map: GameMap;
    rules: Rules;
    owner: number | undefined;
    game: GameData;
    onOpen: (routeId: string) => void;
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

    return (
        <button
            type="button"
            id={routeRowId(route.id)}
            aria-label={label}
            onClick={() => onOpen(route.id)}
            className={rowClass}
        >
            {owner === undefined ? (
                <TypeBadge type={route.type} />
            ) : (
                <PlayerMarker seat={owner} className="mx-0.5 size-6" />
            )}
            <span className={rowNameClass}>
                <span className="block font-medium">
                    {endsLabel(route, map)}
                </span>
                <span className="block text-sm text-game-muted">
                    {ownerName === null
                        ? routeFacts(route, rules)
                        : t('Claimed by :name', { name: ownerName })}
                </span>
            </span>
            <ChevronRight
                className="size-5 shrink-0 max-[20rem]:hidden"
                aria-hidden
            />
        </button>
    );
}

function RouteDetail(props: Omit<RouteSlipProps, 'chosen' | 'onChoose'>) {
    const [chosen, setChosen] = useState<Payment | null>(null);

    return <RouteSlip {...props} chosen={chosen} onChoose={setChosen} />;
}

type RouteSlipProps = {
    route: Route;
    game: GameData;
    map: GameMap;
    rules: Rules;
    moves: Moves;
    /** The first payment counts until another is chosen, and again when that one is no longer possible. */
    chosen: Payment | null;
    onChoose: (payment: Payment) => void;
    onClose: () => void;
};

/** The colours of what lies on the slip. It is the same slip in both appearances, so they do not follow the theme. */
const SLIP_COLOURS =
    'text-key [--color-ink:var(--color-key)] [--color-ink-soft:var(--color-game-muted)] [--color-line:var(--color-key)] [--color-sheet-soft:var(--color-game-tint)]';

/** What a picked route costs and gives, and the button that claims it. */
export function RouteSlip({
    route,
    game,
    map,
    rules,
    moves,
    chosen,
    onChoose,
    onClose,
}: RouteSlipProps) {
    const payments = paymentsFor(game.legalActions, route.id, game.view.cards);
    const selected =
        payments.find(
            (payment) => chosen !== null && isSamePayment(payment, chosen),
        ) ?? payments[0];

    return (
        <div
            className={cn(
                'flex flex-col gap-2 rounded-sheet bg-card-stock p-2 text-small shadow-above sm:px-4 sm:py-3',
                SLIP_COLOURS,
            )}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <PanelHeading className="text-label sm:text-body sm:font-semibold">
                        {endsLabel(route, map)}
                    </PanelHeading>
                    <p>{routeFacts(route, rules)}</p>
                </div>
                <TactileButton
                    variant="white"
                    aria-label={t('Close')}
                    isDisabled={moves.pending !== null}
                    onClick={onClose}
                    className={cn('size-11 min-h-11 shrink-0 p-0', focusRing)}
                >
                    <X className="size-5" aria-hidden />
                </TactileButton>
            </div>
            {route.parallel !== null && (
                <p>
                    {game.view.seats.length <= rules.closedParallelSeats
                        ? t('Two parallel routes. Only one can be claimed.')
                        : t('Two parallel routes. You may claim only one.')}
                </p>
            )}
            {payments.length === 0 ? (
                <p>{unavailableReason(route, game, rules)}</p>
            ) : (
                <>
                    {payments.length === 1 ? (
                        <p>
                            {t('Pay with :payment', {
                                payment: paymentLabel(
                                    payments[0],
                                    route.length,
                                ),
                            })}
                        </p>
                    ) : (
                        <select
                            aria-label={t('Pay with')}
                            value={paymentKey(selected)}
                            aria-disabled={moves.pending !== null || undefined}
                            onChange={({ target }) => {
                                const next = payments.find(
                                    (payment) =>
                                        paymentKey(payment) === target.value,
                                );

                                if (
                                    next !== undefined &&
                                    moves.pending === null
                                ) {
                                    onChoose(next);
                                }
                            }}
                            className={cn(FIELD, focusRing)}
                        >
                            {payments.map((payment) => (
                                <option
                                    key={paymentKey(payment)}
                                    value={paymentKey(payment)}
                                >
                                    {paymentLabel(payment, route.length)}
                                </option>
                            ))}
                        </select>
                    )}
                    <StickyAction className="-mx-2 -mt-2 -mb-2 rounded-b-sheet bg-card-stock px-2 pb-2 sm:-mx-4 sm:-mb-3 sm:px-4 sm:pb-3">
                        <TactileButton
                            data-action={selected.action}
                            isDisabled={moves.pending !== null}
                            isBusy={moves.pending === selected.action}
                            onClick={() => moves.send(selected.action)}
                            className={cn('w-full', focusRing)}
                        >
                            {t('Claim the route')}
                        </TactileButton>
                    </StickyAction>
                </>
            )}
        </div>
    );
}

function paymentKey({ type, taxis }: Payment): string {
    return `${type}-${taxis}`;
}
