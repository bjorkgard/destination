import { ArrowLeft, ChevronRight } from 'lucide-react';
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

function routeFacts(route: Route, rules: Rules): string {
    return `${typeName(route.type)} · ${tc(':count car|:count cars', route.length)} · ${tc(':count point|:count points', routePoints(route, rules))}`;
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
    onBack,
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
    onBack: () => void;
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
                onBack={onBack}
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

function RouteDetail({
    route,
    game,
    map,
    rules,
    moves,
    onBack,
}: {
    route: Route;
    game: GameData;
    map: GameMap;
    rules: Rules;
    moves: Moves;
    onBack: () => void;
}) {
    const payments = paymentsFor(game.legalActions, route.id, game.view.cards);
    const [chosen, setChosen] = useState<Payment | null>(null);
    const selected =
        payments.find(
            (payment) => chosen !== null && isSamePayment(payment, chosen),
        ) ?? payments[0];

    return (
        <div className="flex flex-col gap-3">
            <GameButton
                variant="ghost"
                onClick={onBack}
                className="-ms-2 -mt-2 -mb-2 self-start px-2 has-[>svg]:px-2"
            >
                <ArrowLeft className="size-5" aria-hidden />
                {t('Back')}
            </GameButton>
            <div className="flex items-center gap-3">
                <TypeBadge type={route.type} />
                <div>
                    <PanelHeading>{endsLabel(route, map)}</PanelHeading>
                    <p className="text-sm text-game-muted">
                        {routeFacts(route, rules)}
                    </p>
                </div>
            </div>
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
                        <fieldset className="min-w-0">
                            <legend className="text-sm text-game-muted">
                                {t('Pay with')}
                            </legend>
                            {payments.map((payment) => (
                                <label
                                    key={`${payment.type}-${payment.taxis}`}
                                    className={cn(
                                        rowClass,
                                        'min-h-12 cursor-pointer',
                                        payment === selected &&
                                            'border-game-blue bg-game-tint',
                                    )}
                                >
                                    <input
                                        type="radio"
                                        name="payment"
                                        checked={payment === selected}
                                        aria-disabled={
                                            moves.pending !== null || undefined
                                        }
                                        onChange={() => {
                                            if (moves.pending === null) {
                                                setChosen(payment);
                                            }
                                        }}
                                        className={cn(
                                            'size-5 shrink-0 rounded-full accent-game-blue',
                                            focusRing,
                                        )}
                                    />
                                    {paymentLabel(payment, route.length)}
                                </label>
                            ))}
                        </fieldset>
                    )}
                    <StickyAction>
                        <GameButton
                            data-action={selected.action}
                            isDisabled={moves.pending !== null}
                            isBusy={moves.pending === selected.action}
                            onClick={() => moves.send(selected.action)}
                            className="w-full"
                        >
                            {tc(
                                'Claim for :count point|Claim for :count points',
                                routePoints(route, rules),
                            )}
                        </GameButton>
                    </StickyAction>
                </>
            )}
        </div>
    );
}
