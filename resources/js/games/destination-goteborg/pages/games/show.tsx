import { Head, router, useHttp, useRemember } from '@inertiajs/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Board } from '@/games/destination-goteborg/components/game/board';
import type { BoardHandle } from '@/games/destination-goteborg/components/game/board';
import {
    PANEL_HEADING_ID,
    PanelHeading,
    ignoreHeldEnter,
} from '@/components/game/controls';
import {
    COACH_TEXT_ID,
    CoachBanner,
    stepHint,
} from '@/games/destination-goteborg/components/game/coach';
import { DrawPanel } from '@/games/destination-goteborg/components/game/draw-panel';
import { GameHeader } from '@/games/destination-goteborg/components/game/game-header';
import { Hand } from '@/games/destination-goteborg/components/game/hand';
import {
    PANEL_ID,
    PanelTabs,
    tabId,
} from '@/games/destination-goteborg/components/game/panel-tabs';
import type { Tab } from '@/games/destination-goteborg/components/game/panel-tabs';
import {
    EventLog,
    PlayerList,
    StartingTripsWait,
} from '@/games/destination-goteborg/components/game/players';
import {
    BANNER_ACTION_ID,
    Recap,
} from '@/games/destination-goteborg/components/game/recap';
import { ResultsPanel } from '@/games/destination-goteborg/components/game/results-panel';
import {
    RoutesPanel,
    routeRowId,
} from '@/games/destination-goteborg/components/game/routes-panel';
import type { RouteFilter } from '@/games/destination-goteborg/components/game/routes-panel';
import { TicketStack } from '@/games/destination-goteborg/components/game/ticket';
import { TripChooser } from '@/games/destination-goteborg/components/game/trip-chooser';
import { TripsPanel } from '@/games/destination-goteborg/components/game/trips-panel';
import { useCardFlight } from '@/games/destination-goteborg/components/game/use-card-flight';
import { useTableLayout } from '@/games/destination-goteborg/components/game/use-table-layout';
import { TableSurface } from '@/components/table/table-surface';
import { useAnnouncements } from '@/hooks/use-announcements';
import { useArrival } from '@/hooks/use-arrival';
import { useFocusFallback } from '@/hooks/use-focus-fallback';
import { rememberGuideOffered } from '@/hooks/use-guide-offer';
import { useIsDesktop } from '@/hooks/use-is-desktop';
import { useIsTimeUp } from '@/hooks/use-seconds-left';
import { useUpdates } from '@/hooks/use-updates';
import {
    drawnTypes,
    findRoute,
    findStation,
    findTrip,
    isChoosingTrips,
    isStrayPress,
    isWaiting,
    markedTrips,
} from '@/lib/game';
import {
    NO_BANNERS,
    PATIENCE,
    bannersAfter,
    clockDifference,
    gameNews,
    hasMovedOn,
    hasOtherMoves,
    inTime,
    joinGames,
    unconfirmedTakeBack,
} from '@/lib/live';
import { reloadIfGated } from '@/lib/gate';
import {
    COACH_START,
    GUIDE_STEPS,
    TRIP_DONE_STEP,
    expectedAction,
    isBotsPlaying,
    nextBotPosition,
    playBot,
    pointerTargets,
    press,
    readOn,
} from '@/lib/guide';
import type { Coach, GuideScript, PointerTarget } from '@/lib/guide';
import type { Banners, Failure, Notice } from '@/lib/live';
import { cn } from '@/lib/utils';
import { store } from '@/routes/destination-goteborg/matches/actions';
import { store as takeSeat } from '@/routes/destination-goteborg/matches/seat';
import { show as showState } from '@/routes/destination-goteborg/matches/state';
import { create } from '@/routes/destination-goteborg/rooms';
import type {
    GameData,
    GameMap,
    Route,
    Rules,
    VehicleType,
} from '@/types/game';
import { t } from '@/lib/i18n';

/** The middle of the map, where phones look after the starting trips. */
const CENTRAL_STATION = 'brunnsparken';

/** The pause before each bot action in the guide, as in a room. */
const GUIDE_BOT_PAUSE = 1500;

/** Marks the control that the guide waits for. */
const POINTER_ATTRIBUTE = 'data-guide-pointer';

type Props = { game: GameData; map: GameMap; rules: Rules };

function pointerSelector(target: PointerTarget): string {
    if ('tab' in target) {
        return `#${tabId(target.tab)}`;
    }

    if ('trip' in target) {
        return `[data-trip="${target.trip}"]`;
    }

    return 'routeRow' in target
        ? `#${routeRowId(target.routeRow)}`
        : `[data-action="${target.action}"]`;
}

function noticeOnly(notice: Notice): Banners {
    return { failure: null, notice };
}

/** Other tabs of the browser show it, so that a person who looks elsewhere sees when to come back. */
function documentTitle(game: GameData): string {
    if (!game.isRoom || game.results !== null || isWaiting(game)) {
        return t('Game');
    }

    return game.view.phase === 'starting_trips'
        ? t('Choose your trips')
        : t('Your turn');
}

export default function ShowGame(props: Props) {
    return <GameTable key={props.game.id} {...props} />;
}

/** The game page, which the guide also uses: it then plays its script and sends nothing. */
export function GameTable({
    game: loadedGame,
    map,
    rules,
    guide,
}: Props & { guide?: GuideScript }) {
    // The guide starts again at step 1 on every visit, so a page that the browser brings back must not bring back a later position.
    const [rememberKey] = useState(() =>
        guide === undefined
            ? `game-${loadedGame.id}`
            : `guide-${Math.random()}`,
    );
    // Remembered for the browser's back button, which brings back the position of the first load. The newest one counts.
    const [rememberedGame, setGame] = useRemember(loadedGame, rememberKey);
    const game =
        rememberedGame.version > loadedGame.version
            ? rememberedGame
            : loadedGame;
    const [drawn, setDrawn] = useState<VehicleType[]>(() =>
        drawnTypes(game.events, game.view.seat),
    );
    const [pending, setPending] = useState<number | null>(null);
    const [banners, setBanners] = useState(() =>
        game.missedTurns === 1 ? noticeOnly('missed_turn') : NO_BANNERS,
    );
    const [isTakingBack, setIsTakingBack] = useState(false);
    const [isLeaving, setIsLeaving] = useState(false);
    /** Also true after a leave without an answer, until a position says otherwise. */
    const hasAskedToLeave = useRef(false);
    /** How far the clock of the server is ahead of performance.now(), which stays right when the clock of the computer is set. */
    const [difference, setDifference] = useState(() =>
        clockDifference(loadedGame.serverTime, performance.now()),
    );
    const [chosenTab, setTab] = useState<Tab>('moves');
    const [filter, setFilter] = useState<RouteFilter>(null);
    const [routeId, setRouteId] = useState<string | null>(null);
    const [selectedTripIds, setSelectedTripIds] = useState<string[]>([]);
    const [shownTripId, setShownTripId] = useState<string | null>(null);
    const [focusIds, setFocusIds] = useState<string[]>(
        guide === undefined ? [] : [COACH_TEXT_ID],
    );
    const [coach, setCoach] = useState<Coach>(COACH_START);
    const page = useRef<HTMLElement>(null);
    const board = useRef<BoardHandle>(null);
    /** The same as the game on the page, for answers that arrive before the next render. */
    const shown = useRef(game);
    /** A position that arrived while a move was being sent. */
    const held = useRef<GameData | null>(null);
    /** When the controls for a move last changed under the pointer, or a stray press was ignored. */
    const quietSince = useRef(-Infinity);
    const isDesktop = useIsDesktop();
    const layout = useTableLayout();
    const http = useHttp<{ version: number; action: number }, GameData>({
        version: 0,
        action: 0,
    });
    const position = useHttp<Record<string, never>, GameData>({});
    const seat = useHttp<Record<string, never>, GameData>({});
    const { announcements, announce } = useAnnouncements();

    const { view } = game;
    const isOver = game.results !== null;
    const isChoosing = isChoosingTrips(view.phase) && !isWaiting(game);
    const isBlocked =
        banners.failure?.kind === 'not_found' ||
        banners.failure?.kind === 'expired';
    const deadline =
        game.deadline === null ? null : Date.parse(game.deadline) - difference;
    const { isLost, isAsking, askNow } = useUpdates({
        channel:
            guide === undefined && game.isRoom && !isOver && !isBlocked
                ? game.channel
                : null,
        version: game.version,
        isTimeUp: useIsTimeUp(deadline),
        isPaused: pending !== null || isTakingBack || isLeaving,
        request: fetchPosition,
        onAnswer: handlePosition,
    });
    const tab = isDesktop && chosenTab === 'cards' ? 'moves' : chosenTab;
    const claimable = new Set(
        game.legalActions.flatMap((action) =>
            action.kind === 'claim_route' ? [action.routeId] : [],
        ),
    );

    // The target often appears in the same update, so the focus moves after it. The first ID that exists gets it.
    useEffect(() => {
        focusIds
            .map((id) => document.getElementById(id))
            .find((element) => element !== null)
            ?.focus();
    }, [focusIds]);

    // After the effect above, which can scroll the hand.
    const followCard = useCardFlight(page);

    // After the first effect, which knows better where the focus belongs.
    const focusFallback = useFocusFallback(
        game.isRoom ? PANEL_HEADING_ID : null,
    );

    // Everyone in the lobby comes here when the host starts the game, perhaps in the middle of a press.
    useArrival(() => {
        if (guide !== undefined) {
            setFocusIds([COACH_TEXT_ID]);
        } else if (game.isRoom) {
            quietSince.current = performance.now();
            setFocusIds([PANEL_HEADING_ID]);
        }
    });

    function showPosition(next: GameData, nextDrawn: VehicleType[]) {
        announce(gameNews(shown.current, next, map, rules));
        shown.current = next;
        setGame(next);
        setDrawn(nextDrawn);
        setTab('moves');
        setFilter(null);
        setRouteId(null);
        setSelectedTripIds([]);
        setShownTripId(null);
        setFocusIds([PANEL_HEADING_ID]);
    }

    function handleAccepted(next: GameData, action: number) {
        followCard(game, action, next);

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

    /** Shows a position that is not only the result of the person's own move. */
    function showLatest(latest: GameData) {
        showPosition(latest, drawnTypes(latest.events, view.seat));
        setBanners(noticeOnly('outdated'));
    }

    function handleFailure(failure: Failure) {
        setBanners({ failure, notice: null });
        setFocusIds([BANNER_ACTION_ID]);
    }

    /** For a request without an answer. The request for the position may have found a worse failure. */
    function handleUnconfirmed(failure: Failure) {
        setBanners((earlier) =>
            earlier.failure === null ? { failure, notice: null } : earlier,
        );
        setFocusIds([BANNER_ACTION_ID]);
        // Asking goes on every few seconds after a failed request, also while the socket seems open.
        askNow();
    }

    /** The events are those after a version, or else those since the person's own last move. */
    function fetchPosition(
        since: number | null = shown.current.version,
    ): Promise<GameData | null> {
        return inTime((onCancelToken) =>
            position
                .get(showState.url(game.id, { query: { since } }), {
                    onCancelToken,
                    // The answer that took the least time tells the difference best, and that one is the highest.
                    onSuccess: ({ serverTime }) => {
                        hasAskedToLeave.current = false;
                        setDifference((earlier) =>
                            Math.max(
                                earlier,
                                clockDifference(serverTime, performance.now()),
                            ),
                        );
                    },
                    onHttpException: ({ status }) => {
                        if (reloadIfGated(status)) {
                            return;
                        }

                        // The leave that got no answer did happen.
                        if (status === 404 && hasAskedToLeave.current) {
                            router.visit(create());
                        } else if (status === 404 || status === 419) {
                            setBanners({
                                failure: {
                                    kind:
                                        status === 404
                                            ? 'not_found'
                                            : 'expired',
                                },
                                notice: null,
                            });
                        }
                    },
                })
                .catch(() => null),
        );
    }

    function handlePosition(next: GameData, isBack: boolean) {
        if (isBack) {
            announce(t('Connected again.'));
        }

        if (pending === null) {
            update(next);
        } else {
            held.current = next;
        }
    }

    /** Shows what others did. Everything the person has open stays open, unless it is no longer possible. */
    function update(next: GameData) {
        const before = shown.current;
        const after = joinGames(before, next);

        if (after === before) {
            return;
        }

        if (hasOtherMoves(before, after)) {
            quietSince.current = performance.now();
        }

        shown.current = after;
        setGame(after);
        setDrawn((earlier) => [
            ...earlier,
            ...drawnTypes(
                after.events.slice(before.events.length),
                after.view.seat,
            ),
        ]);
        setSelectedTripIds((ids) =>
            ids.filter((id) => after.view.offeredTrips.includes(id)),
        );
        setBanners((earlier) => bannersAfter(earlier, before, after));
        announce(gameNews(before, after, map, rules));
    }

    function takeBackSeat() {
        if (isTakingBack) {
            return;
        }

        setBanners(NO_BANNERS);
        setIsTakingBack(true);

        let isGivenUp = false;
        const timer = setTimeout(seat.cancel, PATIENCE);

        seat.post(takeSeat.url(game.id), {
            onSuccess: handleSeatBack,
            onNetworkError: () => handleFailure({ kind: 'take_back_offline' }),
            onHttpException: ({ status }) => {
                if (reloadIfGated(status)) {
                    return;
                }

                handleFailure({
                    kind:
                        status === 404
                            ? 'not_found'
                            : status === 419
                              ? 'expired'
                              : 'take_back_server',
                });
            },
            onCancel: () => {
                isGivenUp = true;
                void findOutSeat();
            },
            onFinish: () => {
                clearTimeout(timer);

                if (!isGivenUp) {
                    setIsTakingBack(false);
                }
            },
        }).catch(() => {
            // Every failure is shown by the callbacks above.
        });
    }

    function handleSeatBack(next: GameData) {
        update(next);

        if (next.results === null) {
            setBanners(noticeOnly('taken_back'));
        }

        setFocusIds([PANEL_HEADING_ID]);
    }

    /** After a request to take the seat back that got no answer. */
    async function findOutSeat() {
        const latest = await fetchPosition();

        if (latest !== null && !latest.seats[view.seat].heldByBot) {
            handleSeatBack(latest);
        } else {
            handleUnconfirmed(unconfirmedTakeBack(latest));

            if (latest !== null) {
                update(latest);
            }
        }

        setIsTakingBack(false);
    }

    /** Every move goes through here, so a double or triple press never makes a second one. */
    function send(action: number) {
        const now = performance.now();

        if (isStrayPress(now, quietSince.current)) {
            quietSince.current = now;

            return;
        }

        if (guide !== undefined) {
            pressInGuide(guide, action);

            return;
        }

        setPending(action);
        setBanners(NO_BANNERS);

        let isGivenUp = false;
        const timer = setTimeout(http.cancel, PATIENCE);

        http.transform(() => ({ version: game.version, action }));
        http.submit(store(game.id), {
            onSuccess: (next) => handleAccepted(next, action),
            onError: () => handleFailure({ kind: 'rejected' }),
            onNetworkError: () => handleFailure({ kind: 'offline', action }),
            onHttpException: ({ status, data }) => {
                if (reloadIfGated(status)) {
                    return;
                }

                if (status === 409) {
                    showLatest(JSON.parse(data) as GameData);
                } else if (status === 419) {
                    handleFailure({ kind: 'expired' });
                } else if (status === 404) {
                    handleFailure({ kind: 'not_found' });
                } else {
                    handleFailure({ kind: 'server', action });
                }
            },
            onCancel: () => {
                isGivenUp = true;
                void findOutMove(action);
            },
            onFinish: () => {
                clearTimeout(timer);

                if (!isGivenUp) {
                    finishMove();
                }
            },
        }).catch(() => {
            // Every failure is shown by the callbacks above.
        });
    }

    function finishMove() {
        quietSince.current = performance.now();
        setPending(null);

        if (held.current !== null) {
            update(held.current);
            held.current = null;
        }
    }

    /** After a move that got no answer. The server may have made it, so only the person can send it again. */
    async function findOutMove(action: number) {
        const latest = await fetchPosition(null);

        if (latest !== null && hasMovedOn(shown.current, latest)) {
            showLatest(latest);
        } else {
            handleUnconfirmed({ kind: 'offline', action });

            if (latest !== null) {
                update(latest);
            }
        }

        finishMove();
    }

    /** The expected move shows its position at once; any other only shows the hint. */
    function pressInGuide(script: GuideScript, action: number) {
        const next = press(coach, script, action);

        if (next.step === coach.step) {
            setCoach(next);

            return;
        }

        quietSince.current = performance.now();
        handleAccepted(script.moves[coach.step].positions[0], action);
        enterStep(next, script);
    }

    /** The step text takes the focus, for the bots' turns and again when the step can be played. */
    function enterStep(next: Coach, script: GuideScript) {
        setCoach(next);
        setFocusIds([COACH_TEXT_ID]);

        if (isBotsPlaying(next, script)) {
            return;
        }

        const completedTripId = shown.current.completedTripIds[0];

        if (next.step === TRIP_DONE_STEP && completedTripId !== undefined) {
            setTab('trips');
            setShownTripId(completedTripId);
            showOnBoard(findTrip(map, completedTripId));
        }

        if (next.step === GUIDE_STEPS) {
            rememberGuideOffered();
        }
    }

    function restartGuide(script: GuideScript) {
        showPosition(
            script.start,
            drawnTypes(script.start.events, script.start.view.seat),
        );
        enterStep(COACH_START, script);
    }

    const playNextBot = useEffectEvent(() => {
        const next = guide === undefined ? null : nextBotPosition(coach, guide);

        if (guide === undefined || next === null) {
            return;
        }

        update(next);

        const after = playBot(coach);

        if (isBotsPlaying(after, guide)) {
            setCoach(after);
        } else {
            enterStep(after, guide);
        }
    });

    useEffect(() => {
        if (guide === undefined || !isBotsPlaying(coach, guide)) {
            return;
        }

        const timer = setTimeout(playNextBot, GUIDE_BOT_PAUSE);

        return () => clearTimeout(timer);
    }, [coach, guide]);

    // After every render, because the controls that it marks come and go with the panels.
    useEffect(() => {
        if (guide === undefined) {
            return;
        }

        const marked = pointerTargets(coach, guide, game, {
            tab,
            routeId,
            selectedTripIds,
        }).flatMap((target) =>
            Array.from(document.querySelectorAll(pointerSelector(target))),
        );

        marked.forEach((element) =>
            element.setAttribute(POINTER_ATTRIBUTE, ''),
        );

        return () =>
            marked.forEach((element) =>
                element.removeAttribute(POINTER_ATTRIBUTE),
            );
    });

    function showOnBoard({ from, to }: Pick<Route, 'from' | 'to'>) {
        board.current?.show([findStation(map, from), findStation(map, to)]);
    }

    function openRoutes(nextFilter: RouteFilter, nextRouteId: string | null) {
        setTab('routes');
        setFilter(nextFilter);
        setRouteId(nextRouteId);
        setFocusIds([PANEL_HEADING_ID]);
    }

    /** Lets go of the picked route, but not while a move is being sent. */
    function closeRoute() {
        if (routeId === null || pending !== null) {
            return;
        }

        setRouteId(null);
        setFocusIds([routeRowId(routeId), PANEL_HEADING_ID]);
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

    const moves = {
        pending,
        send,
        guide:
            guide === undefined
                ? undefined
                : {
                      expected: expectedAction(coach, guide),
                      hint: stepHint(coach.step),
                  },
    };

    /** Fills the panel to its edges. */
    const panelFelt =
        '-m-4 flex min-h-[calc(100%+2rem)] flex-col gap-2 rounded-none px-2 py-4 [--guide-pointer:white] lg:px-4';
    const phoneHand = (headingId?: string) => (
        <Hand
            cards={view.cards}
            drawn={drawn}
            isWide={false}
            headingId={headingId}
            className="-mx-2"
        />
    );

    const tabs = (
        <PanelTabs
            game={game}
            isDesktop={isDesktop}
            active={tab}
            onSelect={setTab}
        />
    );

    return (
        <main
            ref={page}
            onKeyDownCapture={ignoreHeldEnter}
            {...focusFallback}
            className="game flex h-dvh flex-col wrap-break-word short:h-auto short:min-h-dvh"
        >
            <Head
                title={
                    guide === undefined ? documentTitle(game) : t('How to play')
                }
            />
            <a
                href={`#${PANEL_HEADING_ID}`}
                onClick={(event) => {
                    event.preventDefault();
                    setFocusIds([PANEL_HEADING_ID]);
                }}
                className="sr-only rounded-md bg-white px-4 py-3 font-medium focus:not-sr-only focus:absolute focus:z-20 focus:m-1 focus:px-4 focus:py-3"
            >
                {t('Skip to your moves')}
            </a>
            <GameHeader
                game={game}
                deadline={deadline}
                isSending={pending !== null}
                announcements={announcements}
                onAnnounce={announce}
            />
            <div className="flex min-h-0 flex-1 max-lg:flex-col short:flex-none">
                <div
                    // On phones large text and the guide's text take room from the panel, which scrolls, and not from the board.
                    className="flex min-h-0 min-w-0 flex-1 flex-col max-lg:min-h-auto short:flex-none"
                >
                    {guide !== undefined ? (
                        <CoachBanner
                            coach={coach}
                            isBotsPlaying={isBotsPlaying(coach, guide)}
                            isWaitingForMove={
                                guide.moves[coach.step] !== undefined
                            }
                            onReadOn={() => enterStep(readOn(coach), guide)}
                            onRestart={() => restartGuide(guide)}
                        />
                    ) : (
                        <Recap
                            game={game}
                            map={map}
                            rules={rules}
                            banners={banners}
                            isLost={isLost}
                            isAsking={isAsking}
                            isTakingBack={isTakingBack}
                            isShowingResults={tab === 'moves'}
                            onRetry={send}
                            onAskNow={askNow}
                            onTakeBack={takeBackSeat}
                            onShowResults={() => {
                                setTab('moves');
                                setFocusIds([PANEL_HEADING_ID]);
                            }}
                            onDismiss={() => {
                                setBanners(NO_BANNERS);
                                setFocusIds([PANEL_HEADING_ID]);
                            }}
                            onShowLog={() => {
                                setTab('players');
                                setFocusIds([PANEL_HEADING_ID]);
                            }}
                        />
                    )}
                    <Board
                        ref={board}
                        map={map}
                        game={game}
                        rules={rules}
                        layout={layout}
                        slip={routeId === null ? null : 'route'}
                        message={null}
                        claimable={claimable}
                        selectedRouteId={routeId}
                        selectedStationId={
                            filter !== null && 'stationId' in filter
                                ? filter.stationId
                                : null
                        }
                        trips={markedTrips(
                            game,
                            map,
                            selectedTripIds,
                            shownTripId,
                        )}
                        onTapStation={(stationId) =>
                            openRoutes({ stationId }, null)
                        }
                        className={
                            guide === undefined
                                ? // The height of its zoom buttons, which would otherwise lie over the panel.
                                  'min-h-0 flex-1 max-lg:min-h-15 short:h-[240px] short:flex-none'
                                : 'min-h-0 flex-1 max-lg:min-h-[180px] short:h-[240px] short:flex-none'
                        }
                        onTapRoutes={(routes) =>
                            routes.length === 1
                                ? openRoutes(null, routes[0].id)
                                : openRoutes(
                                      { routeIds: routes.map(({ id }) => id) },
                                      null,
                                  )
                        }
                        onTapEmpty={closeRoute}
                        onOpenRoutes={() => openRoutes(null, null)}
                    />
                    {isDesktop && (
                        <section>
                            <h2 id="hand-heading" className="sr-only">
                                {t('Your cards (:count)', {
                                    count: view.cards.length,
                                })}
                            </h2>
                            <TableSurface
                                material="felt"
                                className="flex rounded-none"
                            >
                                <TicketStack
                                    game={game}
                                    map={map}
                                    onOpen={() => {
                                        setTab('trips');
                                        setFocusIds([PANEL_HEADING_ID]);
                                    }}
                                    className="ms-4 w-28 shrink-0 self-center xl:w-57"
                                />
                                <Hand
                                    cards={view.cards}
                                    drawn={drawn}
                                    isWide
                                    headingId="hand-heading"
                                    className="min-w-0 flex-1"
                                />
                            </TableSurface>
                        </section>
                    )}
                </div>
                <div
                    className={cn(
                        'flex min-h-0 shrink-0 flex-col bg-white max-lg:shrink lg:w-86 lg:border-s lg:border-border',
                        // When not even this fits, the page scrolls.
                        guide === undefined &&
                            !isDesktop &&
                            'min-h-50 short:min-h-0',
                    )}
                >
                    {isDesktop && (
                        <section className="shrink-0 px-4 py-2">
                            <h2 className="sr-only">{t('Players')}</h2>
                            <PlayerList game={game} />
                        </section>
                    )}
                    {isDesktop && tabs}
                    <section
                        // Another key starts at the top again, so that the piles are in view after the trips.
                        key={isChoosing && tab === 'moves' ? 'choosing' : tab}
                        role="tabpanel"
                        id={PANEL_ID}
                        aria-labelledby={tabId(tab)}
                        onKeyDown={handleEscape}
                        className={cn(
                            'relative scroll-pb-24 overflow-y-auto p-4 short:h-auto short:overflow-visible',
                            isDesktop
                                ? 'min-h-0 flex-1'
                                : isOver && (!game.isRoom || tab === 'moves')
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

                if (isWaiting(game) && view.phase === 'starting_trips') {
                    return <StartingTripsWait game={game} />;
                }

                return isChoosing ? (
                    <TripChooser
                        game={game}
                        map={map}
                        selectedTripIds={selectedTripIds}
                        onToggle={toggleOfferedTrip}
                        moves={moves}
                    />
                ) : (
                    <TableSurface material="felt" className={panelFelt}>
                        <DrawPanel
                            // In a room the version changes while the person is in the middle of something.
                            key={game.isRoom ? 'room' : game.version}
                            game={game}
                            moves={moves}
                            isWide={isDesktop}
                        />
                        {!isDesktop && phoneHand()}
                    </TableSurface>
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
                        onClose={closeRoute}
                        onShowAll={() => openRoutes(null, null)}
                    />
                );
            case 'cards':
                return (
                    <TableSurface material="felt" className={panelFelt}>
                        <PanelHeading>
                            {t('Your cards (:count)', {
                                count: view.cards.length,
                            })}
                        </PanelHeading>
                        {phoneHand(PANEL_HEADING_ID)}
                    </TableSurface>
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
                            <PanelHeading>
                                {t('Since your last move')}
                            </PanelHeading>
                        ) : (
                            <>
                                <PanelHeading>{t('Players')}</PanelHeading>
                                <PlayerList game={game} />
                                <h3 className="font-semibold">
                                    {t('Since your last move')}
                                </h3>
                            </>
                        )}
                        <EventLog
                            game={game}
                            map={map}
                            rules={rules}
                            isGuide={guide !== undefined}
                            onSelectRoute={(id) => {
                                setRouteId(id);
                                showOnBoard(findRoute(map, id));
                            }}
                            onLeave={(isOnTheWay, isUnknown) => {
                                setIsLeaving(isOnTheWay);
                                hasAskedToLeave.current =
                                    isOnTheWay || isUnknown === true;

                                // What became of a request to leave without an answer is not known yet.
                                if (!isOnTheWay) {
                                    askNow();
                                }
                            }}
                        />
                    </div>
                );
        }
    }
}
