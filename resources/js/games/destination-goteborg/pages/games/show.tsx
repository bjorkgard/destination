import { Head, router, useHttp, useRemember } from '@inertiajs/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { ignoreHeldEnter } from '@/components/game/controls';
import { Board } from '@/games/destination-goteborg/components/game/board';
import type { BoardHandle } from '@/games/destination-goteborg/components/game/board';
import {
    COACH_TEXT_ID,
    CoachCard,
    coachText,
    stepHint,
} from '@/games/destination-goteborg/components/game/coach';
import { Hand } from '@/games/destination-goteborg/components/game/hand';
import { LeaveSheet } from '@/games/destination-goteborg/components/game/leave-game';
import { LogSheet } from '@/games/destination-goteborg/components/game/log-sheet';
import {
    MESSAGE_ACTION_ID,
    TableMessage,
} from '@/games/destination-goteborg/components/game/message';
import {
    PILES_ID,
    Piles,
    RoutesButton,
} from '@/games/destination-goteborg/components/game/piles';
import {
    RESULT_HEADING_ID,
    ResultSheet,
} from '@/games/destination-goteborg/components/game/result-sheet';
import {
    ROUTES_BUTTON_ID,
    RoutesSheet,
    isListed,
    routeRowId,
} from '@/games/destination-goteborg/components/game/routes-sheet';
import type { RouteFilter } from '@/games/destination-goteborg/components/game/routes-sheet';
import { Seats } from '@/games/destination-goteborg/components/game/seats';
import {
    DrawTripsSlip,
    KeepTripsSlip,
    PassSlip,
    RouteSlip,
    SLIP_HEADING_ID,
    SlipPaper,
    payingTypes,
    selectedPayment,
} from '@/games/destination-goteborg/components/game/slip';
import {
    STATUS_TITLE_ID,
    StatusLine,
} from '@/games/destination-goteborg/components/game/status-line';
import { TableGrid } from '@/games/destination-goteborg/components/game/table-grid';
import {
    TABLE_MENU_ID,
    TableMenu,
} from '@/games/destination-goteborg/components/game/table-menu';
import {
    Ticket,
    TicketStack,
} from '@/games/destination-goteborg/components/game/ticket';
import { OfferedTrips } from '@/games/destination-goteborg/components/game/trip-chooser';
import { TripsSheet } from '@/games/destination-goteborg/components/game/trips-sheet';
import { useCoveredHeight } from '@/games/destination-goteborg/components/game/use-covered-height';
import { usePaperChange } from '@/games/destination-goteborg/components/game/use-paper-change';
import { tellCompletedTrips } from '@/games/destination-goteborg/components/game/trips-toast';
import { useTableEffects } from '@/games/destination-goteborg/components/game/use-table-effects';
import {
    useHasTicketRoom,
    useTableLayout,
} from '@/games/destination-goteborg/components/game/use-table-layout';
import {
    hasRoutesOnBoard,
    isWideLayout,
    needsTripRows,
} from '@/games/destination-goteborg/lib/table-layout';
import { tableMoment } from '@/games/destination-goteborg/lib/table-moment';
import { useAnnouncements } from '@/hooks/use-announcements';
import { useArrival } from '@/hooks/use-arrival';
import { openSheetHeading, useFocusFallback } from '@/hooks/use-focus-fallback';
import { rememberGuideOffered } from '@/hooks/use-guide-offer';
import { useIsTimeUp } from '@/hooks/use-seconds-left';
import { useUpdates } from '@/hooks/use-updates';
import {
    drawnTypes,
    findRoute,
    findStation,
    findTrip,
    heldTrips,
    isStrayPress,
    isWaiting,
    markedTrips,
    paymentsFor,
} from '@/lib/game';
import type { Payment } from '@/lib/game';
import { LAST_SECONDS, lampTarget } from '@/lib/lamp';
import {
    NO_BANNERS,
    PATIENCE,
    bannersAfter,
    bannersAfterPick,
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

/** Everything that lies on the table. A press beside it lets go of what is picked. */
const OBJECTS =
    'button, a, [data-board], [data-slip], [data-card], [data-lamp="status"], label';

/** One of the sheets above the table. Each seat has a sheet of its own. */
type Sheet = 'routes' | 'trips' | 'log' | 'leave';

function pointerSelector(target: PointerTarget): string {
    switch (target) {
        case 'routes':
            return `#${ROUTES_BUTTON_ID}`;
        case 'show-all':
            return '[data-show-all]';
        case 'close-sheet':
            return '[role="dialog"] [data-close]';
        case 'close-slip':
            return '[data-slip] [data-close]';
    }

    if ('trip' in target) {
        return `[data-trip="${target.trip}"]`;
    }

    return 'routeRow' in target
        ? `#${routeRowId(target.routeRow)}`
        : `[data-action="${target.action}"]`;
}

/** An offered trip is a ticket or a row, and a card and "Routes" lie on the board or beside it. Each has the same name in both places. */
function findAgain(gone: Element): HTMLElement | null {
    if (gone.id === ROUTES_BUTTON_ID) {
        return document.getElementById(ROUTES_BUTTON_ID);
    }

    const name = ['data-trip', 'data-pile'].find(
        (attribute) => gone.getAttribute(attribute) !== null,
    );

    return name === undefined
        ? null
        : document.querySelector<HTMLElement>(
              `[${name}="${gone.getAttribute(name)}"]`,
          );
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
        rememberedGame.version > loadedGame.version ||
        // The link of the flight changes without a new version.
        (rememberedGame.version === loadedGame.version &&
            rememberedGame.flightToken !== loadedGame.flightToken)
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
    const [sheet, setSheet] = useState<Sheet | null>(null);
    const [filter, setFilter] = useState<RouteFilter>(null);
    const [routeId, setRouteId] = useState<string | null>(null);
    const [chosenPayment, setChosenPayment] = useState<Payment | null>(null);
    /** The trips deck is picked. */
    const [isDrawingTrips, setIsDrawingTrips] = useState(false);
    const [selectedTripIds, setSelectedTripIds] = useState<string[]>([]);
    const [shownTripId, setShownTripId] = useState<string | null>(null);
    const [isResultClosed, setIsResultClosed] = useState(false);
    /** All of the board shows, so the cards on it can be taken. */
    const [isBoardWhole, setIsBoardWhole] = useState(true);
    /** A message has come while trips are offered. */
    const [wasOfferCrowded, setWasOfferCrowded] = useState(false);
    /** The position is being fetched after a move without an answer. */
    const [isChecking, setIsChecking] = useState(false);
    /** What is to get the focus: selectors, or an element that had it before. */
    const [focusOn, setFocusOn] = useState<(string | Element | null)[]>(
        guide === undefined ? [] : [`#${COACH_TEXT_ID}`],
    );
    const [coach, setCoach] = useState<Coach>(COACH_START);
    const page = useRef<HTMLElement>(null);
    const board = useRef<BoardHandle>(null);
    /** The same as the game on the page, for answers that arrive before the next render. */
    const shown = useRef(game);
    /** A position that arrived while a move was being sent. */
    const held = useRef<GameData | null>(null);
    /** When something else last came under the pointer, or a stray press was ignored. */
    const quietSince = useRef(-Infinity);
    /** How many moves have been sent. An answer to a question from before the last one is old. */
    const sentMoves = useRef(0);
    /** What the focus goes back to after the open sheet, and after the slip. */
    const sheetOpener = useRef<Element | null>(null);
    const slipOpener = useRef<Element | string | null>(null);
    const [slipPaper, setSlipPaper] = useState<HTMLElement | null>(null);
    const covered = useCoveredHeight(slipPaper);
    const layout = useTableLayout();
    // Beside the cards on the board the guide's card takes the room of the tickets.
    const hasTicketRoom =
        useHasTicketRoom() && (guide === undefined || layout !== 'board');
    const http = useHttp<{ version: number; action: number }, GameData>({
        version: 0,
        action: 0,
    });
    const position = useHttp<Record<string, never>, GameData>({});
    const seat = useHttp<Record<string, never>, GameData>({});
    const { announcements, announce } = useAnnouncements();
    const effects = useTableEffects(page);

    const { view } = game;
    const isOver = game.results !== null;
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
        isPaused: pending !== null || isTakingBack || isLeaving || isChecking,
        request: fetchPosition,
        onAnswer: handlePosition,
    });
    const claimable = new Set(
        game.legalActions.flatMap((action) =>
            action.kind === 'claim_route' ? [action.routeId] : [],
        ),
    );

    const canDrawTrips = game.legalActions.some(
        ({ kind }) => kind === 'draw_trips',
    );

    // The turn can end while the slip is open. It must not be there again on the next one.
    if (isDrawingTrips && !canDrawTrips) {
        setIsDrawingTrips(false);
    }

    // The result lies where the slip does.
    if (routeId !== null && isOver && !isResultClosed) {
        setRouteId(null);
    }

    // No one can leave a game that is over.
    if (sheet === 'leave' && isOver) {
        setSheet(null);
    }

    const isLastSeconds = useIsTimeUp(
        deadline === null ? null : deadline - LAST_SECONDS * 1000,
    );
    const { slip, message, lamp } = tableMoment({
        game,
        routeId,
        isDrawingTrips,
        banners,
        isLost,
        isMovePending: pending !== null,
        isLastRoundLit: effects.isLastRoundLit,
        secondsLeft: isLastSeconds ? LAST_SECONDS : null,
        isResultClosed,
        isWide: isWideLayout(layout),
    });
    const aim = lampTarget(lamp);
    const payments =
        routeId === null
            ? []
            : paymentsFor(game.legalActions, routeId, view.cards);
    const payment = selectedPayment(payments, chosenPayment);
    const isPicked = lamp.picked !== null;
    // Also after the message has gone, so that the trips do not move while they are being ticked.
    const isOfferCrowded =
        slip === 'keep_trips' && (message !== null || wasOfferCrowded);
    const hasTripRows =
        slip === 'keep_trips' &&
        needsTripRows(layout, isOfferCrowded, hasTicketRoom);
    // Only larger text makes it so. In `column` the classes of the slip know it by themselves.
    const isSlipTight =
        hasTripRows &&
        (layout === 'wide' || layout === 'wide-low') &&
        !hasTicketRoom;

    if (isOfferCrowded !== wasOfferCrowded) {
        setWasOfferCrowded(isOfferCrowded);
    }

    /** The guide shows both tickets where the slip lies, one of them completed. */
    const isShowingTickets =
        guide !== undefined &&
        coach.step === TRIP_DONE_STEP &&
        !isBotsPlaying(coach, guide);

    // The target often appears in the same update, so the focus moves after it. The first that is there gets it.
    useEffect(() => {
        // The focus stays in an open sheet, and goes back when that closes.
        if (openSheetHeading() !== null) {
            return;
        }

        focusOn
            .map((target) =>
                typeof target === 'string'
                    ? document.querySelector<HTMLElement>(target)
                    : target?.isConnected === false
                      ? findAgain(target)
                      : target,
            )
            .find(
                (element): element is HTMLElement =>
                    element instanceof HTMLElement && element.isConnected,
            )
            ?.focus();
    }, [focusOn]);

    /** Where the focus goes when what had it is gone, or lies under the result. */
    const fallbackId =
        isOver && !isResultClosed ? RESULT_HEADING_ID : STATUS_TITLE_ID;
    const focusFallback = useFocusFallback(fallbackId, findAgain);

    // The result is news, so a sheet that is open now does not lead back to where it was opened.
    useEffect(() => {
        if (isOver) {
            sheetOpener.current = null;
        }
    }, [isOver]);

    // The second press of a double one must not make a move that comes under the pointer after the first. Everyone in the
    // lobby also comes here when the host starts the game, perhaps in the middle of a press.
    usePaperChange(() => {
        quietSince.current = performance.now();
    });

    useArrival(() => {
        if (guide !== undefined) {
            setFocusOn([`#${COACH_TEXT_ID}`]);
        } else if (game.isRoom) {
            focusStatus();
        }
    });

    function focusStatus() {
        setFocusOn([`#${STATUS_TITLE_ID}`]);
    }

    /** Plays what led to the new position, just before it shows. The action is the person's own move. */
    function playEffects(next: GameData, action?: number) {
        const { tripIds } = effects.play(shown.current, next, action);

        // The guide's own text says it.
        if (tripIds.length > 0 && guide === undefined) {
            tellCompletedTrips(page.current!, next, map, tripIds, layout);
        }
    }

    function showPosition(next: GameData, nextDrawn: VehicleType[]) {
        announce(gameNews(shown.current, next, map, rules));
        shown.current = next;
        setGame(next);
        setDrawn(nextDrawn);
        setRouteId(null);
        setIsDrawingTrips(false);
        setSelectedTripIds([]);
        setShownTripId(null);
        focusStatus();
    }

    function handleAccepted(next: GameData, action: number) {
        playEffects(next, action);

        const newlyDrawn = drawnTypes(next.events, view.seat);

        showPosition(
            next,
            view.phase === 'choose_second_card'
                ? [...drawn, ...newlyDrawn]
                : newlyDrawn,
        );

        if (view.phase === 'starting_trips' && !isWideLayout(layout)) {
            board.current?.zoomTo(1, findStation(map, CENTRAL_STATION));
        }
    }

    /** Shows a position that is not only the result of the person's own move. */
    function showLatest(latest: GameData) {
        playEffects(latest);
        showPosition(latest, drawnTypes(latest.events, view.seat));
        setBanners(noticeOnly('outdated'));
    }

    function handleFailure(failure: Failure) {
        setBanners({ failure, notice: null });
        setFocusOn([`#${MESSAGE_ACTION_ID}`]);
    }

    /** For a request without an answer. The request for the position may have found a worse failure. */
    function handleUnconfirmed(failure: Failure) {
        setBanners((earlier) =>
            earlier.failure === null ? { failure, notice: null } : earlier,
        );
        setFocusOn([`#${MESSAGE_ACTION_ID}`]);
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

        playEffects(after);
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

    function keepFlightToken(flightToken: string | null) {
        shown.current = { ...shown.current, flightToken };
        setGame(shown.current);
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

        focusStatus();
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

        effects.end();
        sentMoves.current += 1;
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

    /** After such a move the person asks what became of it. Nothing is sent again, so the choice is open if it was not made. */
    async function checkTable() {
        if (isChecking) {
            return;
        }

        setIsChecking(true);

        const { current: sent } = sentMoves;
        const latest = await fetchPosition(null);

        setIsChecking(false);

        // The message stays, or fetching has found a worse one. A move sent since then tells the position itself.
        if (latest === null || sent !== sentMoves.current) {
            return;
        }

        if (hasMovedOn(shown.current, latest)) {
            showLatest(latest);
        } else {
            setBanners(NO_BANNERS);
            update(latest);
            setFocusOn([`#${SLIP_HEADING_ID}`, `#${STATUS_TITLE_ID}`]);
        }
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
        setFocusOn([`#${COACH_TEXT_ID}`]);

        if (isBotsPlaying(next, script)) {
            return;
        }

        if (next.step === TRIP_DONE_STEP) {
            setShownTripId(shown.current.completedTripIds[0] ?? null);
        }

        if (next.step === GUIDE_STEPS) {
            rememberGuideOffered();
        }
    }

    function restartGuide(script: GuideScript) {
        effects.end();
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

    const showCompletedTrip = useEffectEvent(() => {
        if (isShowingTickets && shownTripId !== null) {
            showOnBoard(findTrip(map, shownTripId));
        }
    });

    // Again when the height of the tickets is known, which lie over the board on phones.
    useEffect(() => showCompletedTrip(), [isShowingTickets, covered]);

    // After every render, because the controls that it marks come and go.
    useEffect(() => {
        if (guide === undefined) {
            return;
        }

        const selector = pointerTargets(coach, guide, game, {
            sheet,
            isRouteListed: (id) => isListed(findRoute(map, id), filter),
            routeId,
            selectedTripIds,
        })
            .map(pointerSelector)
            .join();

        if (selector === '') {
            return;
        }

        const mark = () =>
            document
                .querySelectorAll(selector)
                .forEach((element) =>
                    element.setAttribute(POINTER_ATTRIBUTE, ''),
                );

        mark();
        // A sheet that opens is only drawn after this.
        const frame = requestAnimationFrame(mark);

        return () => {
            cancelAnimationFrame(frame);
            document
                .querySelectorAll(`[${POINTER_ATTRIBUTE}]`)
                .forEach((element) =>
                    element.removeAttribute(POINTER_ATTRIBUTE),
                );
        };
    });

    function showOnBoard({ from, to }: Pick<Route, 'from' | 'to'>) {
        board.current?.show([findStation(map, from), findStation(map, to)]);
    }

    function openSheet(
        next: Sheet,
        opener: Element | null = document.activeElement,
    ) {
        sheetOpener.current = opener;
        setSheet(next);
    }

    /** Back to what opened the sheet, unless that is gone, or was a press on nothing. */
    function leaveSheet(event: Event) {
        const { current: opener } = sheetOpener;

        event.preventDefault();

        // A picked route has the focus on its slip already, and a sheet that opened instead of this one keeps it.
        if (
            document.activeElement?.closest('[data-slip]') ||
            openSheetHeading() !== null
        ) {
            return;
        }

        if (
            opener instanceof HTMLElement &&
            opener.isConnected &&
            opener !== document.body
        ) {
            opener.focus();
        } else {
            document.getElementById(fallbackId)?.focus();
        }
    }

    function openRoutes(nextFilter: RouteFilter, opener?: Element | null) {
        setFilter(nextFilter);
        openSheet('routes', opener);
    }

    /** Something is picked, by a press on the table or, with a selector, from a sheet that the focus cannot go back to. */
    function openSlip(opener?: string) {
        const { activeElement } = document;

        setBanners(bannersAfterPick);

        // From one choice to another the way back stays.
        if (opener !== undefined) {
            slipOpener.current = opener;
        } else if (!activeElement?.closest('[data-slip]')) {
            slipOpener.current = activeElement;
        }

        setFocusOn([`#${SLIP_HEADING_ID}`, `#${STATUS_TITLE_ID}`]);
    }

    function pickRoute(id: string, opener?: string) {
        if (pending !== null) {
            return;
        }

        // Nothing can be picked while trips are being chosen, so only the facts show.
        if (slip === 'keep_trips') {
            openRoutes(
                { routeIds: [id] },
                opener === undefined
                    ? undefined
                    : document.querySelector(opener),
            );

            return;
        }

        setSheet(null);
        setIsDrawingTrips(false);
        // Shows it on the board, which the result covers.
        setIsResultClosed(isOver);
        setRouteId(id);
        setChosenPayment(null);
        openSlip(opener);
    }

    function pickTrips() {
        // The guide shows its hint instead of the question.
        if (guide !== undefined) {
            send(
                game.legalActions.findIndex(
                    ({ kind }) => kind === 'draw_trips',
                ),
            );
        } else if (isDrawingTrips) {
            letGo();
        } else {
            setRouteId(null);
            setIsDrawingTrips(true);
            openSlip();
        }
    }

    /** Lets go of what is picked, but not while a move is being sent, nor with the second press of a double one. */
    function letGo() {
        if (
            (routeId === null && !isDrawingTrips) ||
            pending !== null ||
            isStrayPress(performance.now(), quietSince.current)
        ) {
            return;
        }

        setRouteId(null);
        setIsDrawingTrips(false);
        setFocusOn([slipOpener.current, `#${STATUS_TITLE_ID}`]);
    }

    const handleEscape = useEffectEvent((event: KeyboardEvent) => {
        // A sheet or a menu that closes has taken the key.
        if (event.key === 'Escape' && !event.defaultPrevented) {
            letGo();
        }
    });

    // Nothing has the focus after a press on the bare table, so the page listens for it all.
    useEffect(() => {
        const listener = (event: KeyboardEvent) => handleEscape(event);

        document.addEventListener('keydown', listener);

        return () => document.removeEventListener('keydown', listener);
    }, []);

    /** A press on the bare table. What lies above the table is not in it, though React tells of its presses too. */
    function handlePress({ target, currentTarget }: MouseEvent<HTMLElement>) {
        if (
            target instanceof Element &&
            currentTarget.contains(target) &&
            target.closest(OBJECTS) === null
        ) {
            letGo();
        }
    }

    function choosePayment(next: Payment) {
        setChosenPayment(next);
        setBanners(bannersAfterPick);
    }

    function toggleOfferedTrip(tripId: string) {
        setBanners(bannersAfterPick);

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
            // The sheet lies over the board.
            setSheet(null);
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

    /** On the board with a scale, or else beside it. Only one set is in use at any time. */
    const piles = (scale?: number) => {
        const isPicture =
            scale !== undefined && (!isBoardWhole || slip === 'keep_trips');

        return (
            <Piles
                // A new set, so that no card stays raised from before.
                key={isPicture ? 'picture' : 'in-use'}
                game={game}
                moves={moves}
                layout={layout}
                isDrawingTrips={slip === 'draw_trips'}
                isShaded={isPicked}
                scale={scale}
                isPicture={isPicture}
                onPickTrips={pickTrips}
                onOpenRoutes={() => openRoutes(null)}
            />
        );
    };

    const shownSlip = slipContent();
    const closeSheet = () => setSheet(null);

    return (
        <main
            ref={page}
            onKeyDownCapture={ignoreHeldEnter}
            onClick={handlePress}
            {...focusFallback}
            className="match-table wrap-break-word"
        >
            <Head
                title={
                    guide === undefined ? documentTitle(game) : t('How to play')
                }
            />
            <a
                href={`#${PILES_ID}`}
                onClick={(event) => {
                    event.preventDefault();
                    setFocusOn([
                        '[data-trip]',
                        ...(slip === null ? [] : [`#${SLIP_HEADING_ID}`]),
                        `#${RESULT_HEADING_ID}`,
                        `#${PILES_ID} [tabindex="0"]`,
                    ]);
                }}
                className="sr-only rounded-sheet bg-sheet px-4 py-3 text-label text-ink outline-none focus:not-sr-only focus:absolute focus:z-20 focus:m-2 focus:px-4 focus:py-3 focus-visible:focus-table"
            >
                {t('Skip to your moves')}
            </a>
            <TableGrid
                lamp={aim}
                status={
                    <StatusLine
                        game={game}
                        map={map}
                        rules={rules}
                        isSending={pending !== null}
                        deadline={deadline}
                        announcements={announcements}
                        onAnnounce={announce}
                    />
                }
                menu={
                    <TableMenu
                        game={game}
                        isGuide={guide !== undefined}
                        // The row that is pressed goes with the menu.
                        onOpen={(next) =>
                            openSheet(
                                next,
                                document.getElementById(TABLE_MENU_ID),
                            )
                        }
                    />
                }
                seats={<Seats game={game} />}
                guide={
                    guide !== undefined && (
                        <CoachCard
                            coach={coach}
                            isBotsPlaying={isBotsPlaying(coach, guide)}
                            isWaitingForMove={
                                guide.moves[coach.step] !== undefined
                            }
                            onReadOn={() => enterStep(readOn(coach), guide)}
                            onRestart={() => restartGuide(guide)}
                        />
                    )
                }
                board={
                    <Board
                        ref={board}
                        map={map}
                        game={game}
                        rules={rules}
                        layout={layout}
                        cards={layout === 'board' ? piles : undefined}
                        slip={slip}
                        isGuide={guide !== undefined}
                        message={message}
                        // A message that comes by itself must not move the board.
                        coveredHeight={
                            slip !== null ||
                            isShowingTickets ||
                            message?.kind === 'over'
                                ? covered
                                : 0
                        }
                        claimable={claimable}
                        selectedRouteId={routeId}
                        selectedStationId={
                            sheet === 'routes' &&
                            filter !== null &&
                            'stationId' in filter
                                ? filter.stationId
                                : null
                        }
                        trips={markedTrips(
                            game,
                            map,
                            selectedTripIds,
                            shownTripId,
                        )}
                        isShaded={isPicked}
                        onTapStation={(stationId) => openRoutes({ stationId })}
                        onTapRoutes={(routes) =>
                            routes.length === 1
                                ? pickRoute(routes[0].id)
                                : openRoutes({
                                      routeIds: routes.map(({ id }) => id),
                                  })
                        }
                        onTapEmpty={letGo}
                        onOpenRoutes={() => openRoutes(null)}
                        onDrop={effects.drop}
                        onWholeChange={setIsBoardWhole}
                    />
                }
                piles={
                    // The offered trips lie there.
                    slip !== 'keep_trips' &&
                    (layout === 'board' ? (
                        <div className="grid gap-4">
                            {!isBoardWhole && piles()}
                            {!hasRoutesOnBoard(layout, guide !== undefined) && (
                                <RoutesButton
                                    isShaded={isPicked}
                                    onClick={() => openRoutes(null)}
                                />
                            )}
                        </div>
                    ) : (
                        piles()
                    ))
                }
                offer={slip === 'keep_trips' && !hasTripRows && offeredTrips()}
                tickets={
                    !isShowingTickets && (
                        <TicketStack
                            game={game}
                            map={map}
                            layout={layout}
                            isShaded={isPicked}
                            onOpen={() => openSheet('trips')}
                        />
                    )
                }
                hand={
                    <Hand
                        cards={view.cards}
                        drawn={drawn}
                        paying={
                            !isPicked
                                ? null
                                : payment === undefined
                                  ? []
                                  : payingTypes(payment)
                        }
                        layout={layout}
                    />
                }
                hasTripRows={hasTripRows}
                isSlipTight={isSlipTight}
                slip={
                    message !== null || shownSlip !== null ? (
                        <SlipPaper
                            ref={setSlipPaper}
                            about={slip === 'route' ? routeId : slip}
                            message={
                                message !== null && (
                                    <TableMessage
                                        message={message}
                                        isRoom={game.isRoom}
                                        isAsking={isAsking || isChecking}
                                        isTakingBack={isTakingBack}
                                        onRetry={send}
                                        onCheck={() => void checkTable()}
                                        onAskNow={askNow}
                                        onTakeBack={takeBackSeat}
                                        onDismiss={() => {
                                            setBanners(NO_BANNERS);
                                            setFocusOn([
                                                `#${SLIP_HEADING_ID}`,
                                                `#${STATUS_TITLE_ID}`,
                                            ]);
                                        }}
                                        onShowResults={() => {
                                            setIsResultClosed(false);
                                            setFocusOn([
                                                `#${RESULT_HEADING_ID}`,
                                            ]);
                                        }}
                                        className="shrink-0 rounded-none shadow-none not-last:border-b not-last:border-key/20"
                                    />
                                )
                            }
                        >
                            {shownSlip}
                        </SlipPaper>
                    ) : (
                        isShowingTickets && (
                            <ul
                                ref={setSlipPaper}
                                className="flex flex-col gap-2"
                            >
                                {heldTrips(game, map).map((held) => (
                                    <li key={held.trip.id}>
                                        <Ticket {...held} map={map} />
                                    </li>
                                ))}
                            </ul>
                        )
                    )
                }
                result={
                    game.results !== null && !isResultClosed ? (
                        <ResultSheet
                            game={game}
                            results={game.results}
                            map={map}
                            rules={rules}
                            onLookAtBoard={() => {
                                setIsResultClosed(true);
                                setFocusOn([`#${MESSAGE_ACTION_ID}`]);
                            }}
                            onFlightToken={keepFlightToken}
                        />
                    ) : undefined
                }
            />
            <RoutesSheet
                game={game}
                map={map}
                rules={rules}
                claimable={claimable}
                filter={filter}
                deadline={deadline}
                note={
                    guide !== undefined &&
                    game.legalActions[expectedAction(coach, guide) ?? -1]
                        ?.kind === 'claim_route'
                        ? coachText(coach, false)
                        : undefined
                }
                isOpen={sheet === 'routes'}
                onSelect={
                    slip === 'keep_trips'
                        ? undefined
                        : (id) => pickRoute(id, `#${ROUTES_BUTTON_ID}`)
                }
                onShowAll={() => setFilter(null)}
                onClose={closeSheet}
                onCloseAutoFocus={leaveSheet}
            />
            <TripsSheet
                game={game}
                map={map}
                shownTripId={shownTripId}
                isOpen={sheet === 'trips'}
                onToggle={toggleShownTrip}
                onClose={closeSheet}
                onCloseAutoFocus={leaveSheet}
            />
            <LogSheet
                game={game}
                map={map}
                rules={rules}
                deadline={deadline}
                isSending={pending !== null}
                isOpen={sheet === 'log'}
                onClose={closeSheet}
                onSelectRoute={(id) => pickRoute(id, `#${TABLE_MENU_ID}`)}
                onCloseAutoFocus={leaveSheet}
            />
            <LeaveSheet
                gameId={game.id}
                isOpen={sheet === 'leave'}
                onClose={closeSheet}
                onCloseAutoFocus={leaveSheet}
                onLeave={(isOnTheWay, isUnknown) => {
                    setIsLeaving(isOnTheWay);
                    hasAskedToLeave.current = isOnTheWay || isUnknown === true;

                    // What became of a request to leave without an answer is not known yet.
                    if (!isOnTheWay) {
                        askNow();
                    }
                }}
            />
        </main>
    );

    function offeredTrips() {
        return (
            <OfferedTrips
                game={game}
                map={map}
                selectedTripIds={selectedTripIds}
                isRows={hasTripRows}
                isSending={pending !== null}
                onToggle={toggleOfferedTrip}
            />
        );
    }

    function slipContent() {
        switch (slip) {
            case 'keep_trips':
                return (
                    <KeepTripsSlip
                        game={game}
                        selectedTripIds={selectedTripIds}
                        moves={moves}
                        isTight={isSlipTight}
                    >
                        {hasTripRows && offeredTrips()}
                    </KeepTripsSlip>
                );
            case 'route':
                return (
                    <RouteSlip
                        route={findRoute(map, routeId!)}
                        game={game}
                        map={map}
                        rules={rules}
                        moves={moves}
                        payments={payments}
                        payment={payment}
                        onChoose={choosePayment}
                        onClose={letGo}
                    />
                );
            case 'draw_trips':
                return (
                    <DrawTripsSlip game={game} moves={moves} onClose={letGo} />
                );
            case 'pass':
                return <PassSlip moves={moves} />;
            case null:
                return null;
        }
    }
}
