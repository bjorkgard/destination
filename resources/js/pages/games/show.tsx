import { Head, useHttp, useRemember } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Board } from '@/components/game/board';
import type { BoardHandle } from '@/components/game/board';
import type { MarkedTrip } from '@/components/game/board-shapes';
import { PANEL_HEADING_ID, PanelHeading } from '@/components/game/controls';
import { DrawPanel } from '@/components/game/draw-panel';
import { Hand } from '@/components/game/hand';
import { PANEL_ID, PanelTabs, tabId } from '@/components/game/panel-tabs';
import type { Tab } from '@/components/game/panel-tabs';
import { EventLog, PlayerList } from '@/components/game/players';
import { BANNER_ACTION_ID, Recap } from '@/components/game/recap';
import type { Notice } from '@/components/game/recap';
import { ResultsPanel } from '@/components/game/results-panel';
import { RoutesPanel, routeRowId } from '@/components/game/routes-panel';
import type { RouteFilter } from '@/components/game/routes-panel';
import { TRIP_LETTERS, TripChooser } from '@/components/game/trip-chooser';
import { TripsPanel } from '@/components/game/trips-panel';
import { useIsDesktop } from '@/hooks/use-is-desktop';
import {
    drawnTypes,
    findRoute,
    findStation,
    findTrip,
    isChoosingTrips,
    isStrayPress,
    newRouteIds,
    plural,
    scoreOf,
    statusOf,
} from '@/lib/game';
import { cn } from '@/lib/utils';
import { store } from '@/routes/games/actions';
import type {
    GameData,
    GameMap,
    Route,
    Rules,
    VehicleType,
} from '@/types/game';

/** The middle of the map, where phones look after the starting trips. */
const CENTRAL_STATION = 'brunnsparken';

type Props = { game: GameData; map: GameMap; rules: Rules };

export default function ShowGame(props: Props) {
    return <GameTable key={props.game.id} {...props} />;
}

function GameTable({ game: loadedGame, map, rules }: Props) {
    // Remembered for the browser's back button, which brings back the position of the first load. The newest one counts.
    const [rememberedGame, setGame] = useRemember(
        loadedGame,
        `game-${loadedGame.id}`,
    );
    const game =
        rememberedGame.version > loadedGame.version
            ? rememberedGame
            : loadedGame;
    const [drawn, setDrawn] = useState<VehicleType[]>(() =>
        drawnTypes(game.events, game.view.seat),
    );
    const [pending, setPending] = useState<number | null>(null);
    const [notice, setNotice] = useState<Notice | null>(null);
    const [chosenTab, setTab] = useState<Tab>('moves');
    const [filter, setFilter] = useState<RouteFilter>(null);
    const [routeId, setRouteId] = useState<string | null>(null);
    const [selectedTripIds, setSelectedTripIds] = useState<string[]>([]);
    const [shownTripId, setShownTripId] = useState<string | null>(null);
    const [focusIds, setFocusIds] = useState<string[]>([]);
    const board = useRef<BoardHandle>(null);
    /** When the controls for a move last changed under the pointer, or a stray press was ignored. */
    const quietSince = useRef(-Infinity);
    const isDesktop = useIsDesktop();
    const http = useHttp<{ version: number; action: number }, GameData>({
        version: 0,
        action: 0,
    });

    const { view } = game;
    const own = view.seats[view.seat];
    const tab = isDesktop && chosenTab === 'cards' ? 'moves' : chosenTab;
    const claimable = new Set(
        game.legalActions.flatMap((action) =>
            action.kind === 'claim_route' ? [action.routeId] : [],
        ),
    );
    const markedTrips: MarkedTrip[] = [
        ...view.offeredTrips.map((tripId, index) => ({
            trip: findTrip(map, tripId),
            letter: TRIP_LETTERS[index],
            hasLine: selectedTripIds.includes(tripId),
        })),
        ...(shownTripId === null
            ? []
            : [
                  {
                      trip: findTrip(map, shownTripId),
                      letter: null,
                      hasLine: true,
                  },
              ]),
    ];

    // The target often appears in the same update, so the focus moves after it. The first ID that exists gets it.
    useEffect(() => {
        focusIds
            .map((id) => document.getElementById(id))
            .find((element) => element !== null)
            ?.focus();
    }, [focusIds]);

    function showPosition(next: GameData, nextDrawn: VehicleType[]) {
        setGame(next);
        setDrawn(nextDrawn);
        setTab('moves');
        setFilter(null);
        setRouteId(null);
        setSelectedTripIds([]);
        setShownTripId(null);
        setFocusIds([PANEL_HEADING_ID]);
    }

    function handleAccepted(next: GameData) {
        const newlyDrawn = drawnTypes(next.events, view.seat);

        showPosition(
            next,
            view.phase === 'choose_second_card'
                ? [...drawn, ...newlyDrawn]
                : newlyDrawn,
        );

        if (view.phase === 'starting_trips' && !isDesktop) {
            board.current?.zoomTo(1, findStation(map, CENTRAL_STATION));
        }
    }

    function handleFailure(failure: Notice) {
        setNotice(failure);
        setFocusIds([BANNER_ACTION_ID]);
    }

    /** Every move goes through here, so a double or triple press never makes a second one. */
    function send(action: number) {
        const now = performance.now();

        if (isStrayPress(now, quietSince.current)) {
            quietSince.current = now;

            return;
        }

        setPending(action);
        setNotice(null);

        http.transform(() => ({ version: game.version, action }));
        http.submit(store(game.id), {
            onSuccess: handleAccepted,
            onError: () => handleFailure({ kind: 'rejected' }),
            onNetworkError: () => handleFailure({ kind: 'offline', action }),
            onHttpException: ({ status, data }) => {
                if (status === 409) {
                    const latest = JSON.parse(data) as GameData;

                    showPosition(latest, drawnTypes(latest.events, view.seat));
                    setNotice({ kind: 'outdated' });
                } else if (status === 419) {
                    handleFailure({ kind: 'expired' });
                } else if (status === 404) {
                    handleFailure({ kind: 'not_found' });
                } else {
                    handleFailure({ kind: 'server', action });
                }
            },
            onFinish: () => {
                quietSince.current = performance.now();
                setPending(null);
            },
        }).catch(() => {
            // Every failure is shown by the callbacks above.
        });
    }

    function showOnBoard({ from, to }: Pick<Route, 'from' | 'to'>) {
        board.current?.show([findStation(map, from), findStation(map, to)]);
    }

    function openRoutes(nextFilter: RouteFilter, nextRouteId: string | null) {
        setTab('routes');
        setFilter(nextFilter);
        setRouteId(nextRouteId);
        setFocusIds([PANEL_HEADING_ID]);
    }

    function closeRoute() {
        setRouteId(null);
        setFocusIds([
            ...(routeId === null ? [] : [routeRowId(routeId)]),
            PANEL_HEADING_ID,
        ]);
    }

    /** A key that is held down must not press whatever control comes next. */
    function ignoreHeldEnter(event: KeyboardEvent) {
        if (event.key === 'Enter' && event.repeat) {
            event.preventDefault();
        }
    }

    function handleEscape(event: KeyboardEvent) {
        if (event.key !== 'Escape' || tab !== 'routes') {
            return;
        }

        if (routeId !== null) {
            closeRoute();
        } else if (filter !== null) {
            openRoutes(null, null);
        }
    }

    function toggleOfferedTrip(tripId: string) {
        if (selectedTripIds.includes(tripId)) {
            setSelectedTripIds(selectedTripIds.filter((id) => id !== tripId));
        } else {
            setSelectedTripIds([...selectedTripIds, tripId]);
            showOnBoard(findTrip(map, tripId));
        }
    }

    function toggleShownTrip(tripId: string) {
        if (shownTripId === tripId) {
            setShownTripId(null);
        } else {
            setShownTripId(tripId);
            showOnBoard(findTrip(map, tripId));
        }
    }

    const moves = { pending, send };
    const status =
        pending === null
            ? statusOf(game)
            : {
                  title: 'Sending your move…',
                  line: 'The bots play next if your turn is over.',
              };
    const newCount = newRouteIds(game).length;

    const tabs = (
        <PanelTabs
            phase={view.phase}
            isDesktop={isDesktop}
            active={tab}
            onSelect={setTab}
        />
    );

    return (
        <main
            onKeyDownCapture={ignoreHeldEnter}
            className="game flex h-dvh flex-col short:h-auto short:min-h-dvh"
        >
            <Head title="Game" />
            <a
                href={`#${PANEL_HEADING_ID}`}
                onClick={(event) => {
                    event.preventDefault();
                    setFocusIds([PANEL_HEADING_ID]);
                }}
                className="sr-only rounded-md bg-white px-4 py-3 font-medium focus:not-sr-only focus:absolute focus:z-20 focus:m-1 focus:px-4 focus:py-3"
            >
                Skip to your moves
            </a>
            <header className="flex min-h-14 shrink-0 items-center justify-between gap-4 px-4 py-1 text-white">
                <div aria-live="polite" aria-atomic="true">
                    <h1 className="text-base/5.5 font-semibold">
                        {status.title}
                    </h1>
                    <p className="text-sm text-game-on-navy-muted">
                        {status.line}
                    </p>
                    {pending === null && newCount > 0 && (
                        <p className="sr-only">
                            {`${plural(newCount, 'new route')} claimed.`}
                        </p>
                    )}
                </div>
                <div className="shrink-0 text-end text-sm tabular-nums lg:flex lg:gap-6 lg:text-base">
                    <p>{plural(own.carsLeft, 'car')}</p>
                    <p>{plural(scoreOf(game, view.seat), 'point')}</p>
                </div>
            </header>
            <div className="flex min-h-0 flex-1 max-lg:flex-col short:flex-none">
                <div className="flex min-h-0 min-w-0 flex-1 flex-col short:flex-none">
                    <Recap
                        game={game}
                        map={map}
                        rules={rules}
                        notice={notice}
                        onRetry={send}
                        onDismiss={() => {
                            setNotice(null);
                            setFocusIds([PANEL_HEADING_ID]);
                        }}
                        onShowLog={() => {
                            setTab('players');
                            setFocusIds([PANEL_HEADING_ID]);
                        }}
                    />
                    <Board
                        ref={board}
                        map={map}
                        game={game}
                        rules={rules}
                        isDesktop={isDesktop}
                        claimable={claimable}
                        selectedRouteId={routeId}
                        selectedStationId={
                            filter !== null && 'stationId' in filter
                                ? filter.stationId
                                : null
                        }
                        trips={markedTrips}
                        onTapStation={(stationId) =>
                            openRoutes({ stationId }, null)
                        }
                        onTapRoutes={(routes) =>
                            routes.length === 1
                                ? openRoutes(null, routes[0].id)
                                : openRoutes(
                                      { routeIds: routes.map(({ id }) => id) },
                                      null,
                                  )
                        }
                    />
                    {isDesktop && (
                        <section className="bg-white p-4">
                            <h2 className="sr-only">
                                {`Your cards (${view.cards.length})`}
                            </h2>
                            <Hand
                                cards={view.cards}
                                drawn={drawn}
                                className="grid-cols-9"
                            />
                        </section>
                    )}
                </div>
                <div className="flex min-h-0 shrink-0 flex-col bg-white lg:w-86 lg:border-s lg:border-border">
                    {isDesktop && (
                        <section className="shrink-0 px-4 py-2">
                            <h2 className="sr-only">Players</h2>
                            <PlayerList game={game} />
                        </section>
                    )}
                    {isDesktop && tabs}
                    <section
                        key={tab}
                        role="tabpanel"
                        id={PANEL_ID}
                        aria-labelledby={tabId(tab)}
                        onKeyDown={handleEscape}
                        className={cn(
                            'scroll-pb-24 overflow-y-auto p-4 short:h-auto short:overflow-visible',
                            isDesktop
                                ? 'min-h-0 flex-1'
                                : view.phase === 'finished'
                                  ? 'h-[60dvh]'
                                  : 'h-66',
                        )}
                    >
                        {panel()}
                    </section>
                    {!isDesktop && tabs}
                </div>
            </div>
        </main>
    );

    function panel() {
        switch (tab) {
            case 'moves':
                if (game.results !== null) {
                    return (
                        <ResultsPanel
                            game={game}
                            results={game.results}
                            map={map}
                            rules={rules}
                        />
                    );
                }

                return isChoosingTrips(view.phase) ? (
                    <TripChooser
                        game={game}
                        map={map}
                        selectedTripIds={selectedTripIds}
                        onToggle={toggleOfferedTrip}
                        moves={moves}
                    />
                ) : (
                    <DrawPanel key={game.version} game={game} moves={moves} />
                );
            case 'routes':
                return (
                    <RoutesPanel
                        game={game}
                        map={map}
                        rules={rules}
                        claimable={claimable}
                        filter={filter}
                        routeId={routeId}
                        moves={moves}
                        onOpen={(id) => {
                            // The button that claims can appear right under the pointer.
                            quietSince.current = performance.now();
                            setRouteId(id);
                            showOnBoard(findRoute(map, id));
                            setFocusIds([PANEL_HEADING_ID]);
                        }}
                        onBack={closeRoute}
                        onShowAll={() => openRoutes(null, null)}
                    />
                );
            case 'cards':
                return (
                    <div className="flex flex-col gap-3">
                        <PanelHeading>
                            {`Your cards (${view.cards.length})`}
                        </PanelHeading>
                        <Hand
                            cards={view.cards}
                            drawn={drawn}
                            className="grid-cols-3 max-[20rem]:grid-cols-1"
                        />
                    </div>
                );
            case 'trips':
                return (
                    <TripsPanel
                        game={game}
                        map={map}
                        shownTripId={shownTripId}
                        onToggle={toggleShownTrip}
                    />
                );
            case 'players':
                return (
                    <div className="flex flex-col gap-3">
                        {isDesktop ? (
                            <PanelHeading>Since your last move</PanelHeading>
                        ) : (
                            <>
                                <PanelHeading>Players</PanelHeading>
                                <PlayerList game={game} />
                                <h3 className="font-semibold">
                                    Since your last move
                                </h3>
                            </>
                        )}
                        <EventLog
                            game={game}
                            map={map}
                            rules={rules}
                            onSelectRoute={(id) => {
                                setRouteId(id);
                                showOnBoard(findRoute(map, id));
                            }}
                        />
                    </div>
                );
        }
    }
}
