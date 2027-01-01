import { useHttp, useRemember } from '@inertiajs/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useIsTimeUp } from '@/hooks/use-seconds-left';
import { useUpdates } from '@/hooks/use-updates';
import { isStrayPress } from '@/lib/game';
import { reloadIfGated } from '@/lib/gate';
import { t } from '@/lib/i18n';
import { LAST_SECONDS } from '@/lib/lamp';
import { clockDifference, inTime, timeAnnouncement } from '@/lib/live';
import { store } from '@/routes/four-fevers/matches/actions';
import { update as updateOrder } from '@/routes/four-fevers/matches/forecast';
import { store as storePause } from '@/routes/four-fevers/matches/pause';
import { store as takeSeat } from '@/routes/four-fevers/matches/seat';
import { show as showState } from '@/routes/four-fevers/matches/state';
import { answers, discards, placeOf, playableEvents } from './lib/choices';
import type { Place } from './lib/choices';
import { tellAsOne } from './lib/events';
import { lastPieces } from './lib/facts';
import { NO_PAUSE, fold, hold, pauseAfter, unfold } from './lib/moment';
import type { TableMoment } from './lib/moment';
import { hasSameChoices } from './lib/picks';
import {
    isRoom,
    missedTurnText,
    seatNews,
    timeNote,
    turnTitle,
    waitedSeat,
    waitingTitle,
    waitsForOther,
} from './lib/room-match';
import type { Match, MatchEvent, Table } from './types';

/**
 * What the page says when something went wrong. After `not_sent` and `failed` the server has not made the move, after
 * `unconfirmed` nobody knows, and after `not_found` and `expired` nothing more can be sent. A room also has what others or
 * the clock have done: `lost` and `seat_held` stay as long as they are true, and a `note` until the person has read it.
 */
export type Message =
    | 'not_sent'
    | 'failed'
    | 'unconfirmed'
    | 'rejected'
    | 'moved_on'
    | 'too_late'
    | 'not_found'
    | 'expired'
    | 'lost'
    | 'seat_held'
    | { note: string };

type Move =
    | { action: Place; cards?: string[] }
    /** "Wait", or "Do not play" when it is false. */
    | { wait: boolean }
    /** The order of a Forecast that is not laid back yet. */
    | { order: string[] }
    | { takesSeat: true };

/** Finds its place in the newest position. Null when it can no longer be made. */
type Step = (match: Match) => Move | null;

/** What a press sends: one move, or several that belong together. */
type Job = {
    steps: Step[];
    /** The first move is one that the person chose, so what happened is told from there. */
    isChosen: boolean;
    isOwnPress: boolean;
    /** For what only a room has: "Wait", "Do not play", the order of a Forecast and the seat. */
    isNoMove?: boolean;
};

/** What was sent last, and the version that it was sent with. */
type Sent = { job: Job; move: Move; version: number };

/** What the answer to a move brought: the position that showed until then, and what has happened since. */
export type News = { before: Match; events: MatchEvent[] };

/** Whether the match cannot be reached any more, so that nothing can be sent. */
export const isFinal = (message: Message | null) =>
    message === 'not_found' || message === 'expired';

/** In `sending` for what is not in the list of moves. The first is for the order of a Forecast, and for when the page only asks for the position. */
const NO_PLACE = -1;
export const WAIT = -2;
export const PASS = -3;
export const TAKE_SEAT = -4;

function placeOfMove(move: Move): Place {
    if ('action' in move) {
        return move.action;
    }

    return 'takesSeat' in move
        ? TAKE_SEAT
        : 'order' in move
          ? NO_PLACE
          : move.wait
            ? WAIT
            : PASS;
}

/** Where a move goes, and what is sent. */
function requestOf(move: Move, { id, version }: Match) {
    if ('action' in move) {
        return { route: store(id), data: { version, ...move } };
    }

    if ('wait' in move) {
        return { route: storePause(id), data: { version, wait: move.wait } };
    }

    return 'order' in move
        ? { route: updateOrder(id), data: { version, cards: move.order } }
        : { route: takeSeat(id), data: {} };
}

/** Whether a newer position has what was sent. In a room others can have made the new version. */
function isMade({ move, version }: Sent, next: Match): boolean {
    if (!isRoom(next)) {
        return true;
    }

    if ('action' in move) {
        return next.actedVersion === version;
    }

    if ('wait' in move) {
        return move.wait
            ? next.holders?.includes(next.seat) === true && !next.canWait
            : next.hasPassed === true;
    }

    return 'order' in move
        ? JSON.stringify(next.forecastDraft) === JSON.stringify(move.order)
        : !isOwnSeatHeldByBot(next);
}

/**
 * The place of a move in a newer position. In a room an event is the same whatever has changed. Any other move is so only
 * when the person has the same to choose from, for the same step or question.
 */
function placeIn(now: Match, before: Match, action: Place): Place | null {
    if (now.version === before.version) {
        return action;
    }

    if (!isRoom(now)) {
        return null;
    }

    const stepOf = ({
        turns,
        phase,
        question,
        forecast,
        legalActions,
    }: Match) =>
        JSON.stringify([turns, phase, question, forecast, legalActions]);

    if (stepOf(now) === stepOf(before)) {
        return action;
    }

    const move = before.legalActions[action];
    const place =
        move?.kind === 'play_event'
            ? now.legalActions.findIndex(
                  (one) => JSON.stringify(one) === JSON.stringify(move),
              )
            : -1;

    return place === -1 ? null : place;
}

/** The position, what has happened since the person's own last move, and every way to send a move. */
export function useMatch(
    { match: loaded, map, rules }: Table,
    {
        announce,
        onShown,
        onShownInRoom,
        script,
    }: {
        announce: (text: string) => void;
        /** A new position shows. `isOwnPress` is false for a step that came by itself. */
        onShown: (match: Match, isOwnPress: boolean) => void;
        /** The same in a room, where a position can also come from others, or from a press that is no move. */
        onShownInRoom?: (
            match: Match,
            before: Match,
            by: { isMove: boolean; isOwnPress: boolean },
        ) => void;
        /**
         * Only in the guide, which sends nothing: the position that a place leads to, where null is "Next". It gives null when
         * the guide asks for something else.
         */
        script?: (match: Match, place: Place | null) => Match | null;
    },
) {
    // Remembered for the browser's back button, which brings back the position of the first load. The newest one counts.
    const [remembered, setRemembered] = useRemember<{
        match: Match;
        events: MatchEvent[];
    }>({ match: loaded, events: loaded.events }, `four-fevers-${loaded.id}`);
    const { match, events } =
        remembered.match.version >= loaded.version
            ? remembered
            : { match: loaded, events: loaded.events };
    /** Null for a position that did not come as the answer to a move, but was loaded or asked for. */
    const [news, setNews] = useState<News | null>(null);
    const [pause, setPause] = useState(NO_PAUSE);
    /** The place that was pressed, until the server has answered. */
    const [sending, setSending] = useState<Place | null>(null);
    const [message, setMessage] = useState<Message | null>(() =>
        match.missedTurns === 1 && !isOwnSeatHeldByBot(match)
            ? { note: missedTurnText() }
            : null,
    );
    /** How far the clock of the server is ahead of performance.now(), which stays right when the clock of the computer is set. */
    const [difference, setDifference] = useState(() => differenceOf(match));
    /** The same as on the page, for answers that arrive before the next render. */
    const shown = useRef({ match, events });
    const isBusy = useRef(false);
    /** What "Try again" and "Check the table" are about. */
    const unmade = useRef<Sent>(null);
    const shownAt = useRef(-Infinity);
    /** The bot in whose turn it has been said that an event can be played. */
    const toldSeat = useRef<number>(null);
    /** A position from others that came while a move was being sent. */
    const held = useRef<{
        match: Match;
        isBack: boolean;
        isCatchingUp: boolean;
    }>(null);
    /** The newest order of a Forecast that is not sent yet, and what sends them one after another. */
    const unsentOrder = useRef<string[]>(null);
    const orders = useRef<Promise<void>>(null);
    const http = useHttp<Record<string, never>, Match>({});
    const position = useHttp<Record<string, never>, Match>({});
    const endsAt = match.clock?.endsAt ?? null;
    const deadline = endsAt === null ? null : Date.parse(endsAt) - difference;
    const { isLost, isAsking, askNow } = useUpdates({
        channel:
            match.status === 'playing' && !isFinal(message)
                ? (match.channel ?? null)
                : null,
        version: match.version,
        isTimeUp: useIsTimeUp(deadline),
        isPaused: sending !== null,
        request: fetchPosition,
        onAnswer: follow,
    });

    /** A worse message is never replaced. */
    function warn(next: Message) {
        setMessage((earlier) => (isFinal(earlier) ? earlier : next));
    }

    /** What the time led to says more. */
    function warnWithoutNote(next: Message) {
        setMessage((earlier) =>
            isFinal(earlier) || isNote(earlier) ? earlier : next,
        );
    }

    /** The answer that took the least time tells the difference best, and that one is the highest. */
    function learnTime(next: Match) {
        setDifference((earlier) => Math.max(earlier, differenceOf(next)));
    }

    /** Shows what others did, as soon as no own move is on its way. */
    function follow(next: Match, isBack: boolean, isCatchingUp: boolean) {
        if (isBusy.current) {
            held.current = { match: next, isBack, isCatchingUp };

            return;
        }

        if (next.version === shown.current.match.version) {
            // The move that nobody could confirm was not made.
            setMessage((earlier) =>
                earlier === 'unconfirmed' ? 'not_sent' : earlier,
            );
        }

        if (isBack) {
            announce(`${t('Connected again.')} ${turnTitle(next)}.`);
        }

        show(
            next,
            false,
            false,
            !isBack && !isCatchingUp,
            isBack ? 'back' : 'others',
        );
    }

    function followHeld() {
        const { current: late } = held;

        held.current = null;

        if (late !== null) {
            follow(late.match, late.isBack, late.isCatchingUp);
        }
    }

    /** What the message is in a new position of a room. "Try again" was about the one before. */
    function messageAfter(
        earlier: Message | null,
        before: Match,
        next: Match,
        fresh: MatchEvent[],
        timeUp: string | null,
        isFromOthers: boolean,
    ): Message | null {
        if (isFinal(earlier)) {
            return earlier;
        }

        if (isOwnSeatHeldByBot(next) !== isOwnSeatHeldByBot(before)) {
            return isOwnSeatHeldByBot(next) ? null : { note: seatBackText() };
        }

        const refusal = fresh.filter(
            ({ type }) => type === 'share_refused' || type === 'move_refused',
        );
        const note =
            timeUp ??
            (before.question?.seat === next.seat && refusal.length > 0
                ? tellAsOne(refusal.slice(-1), { match: next, map, rules })
                : null);

        if (note !== null) {
            return { note };
        }

        if (
            earlier === 'unconfirmed' &&
            isFromOthers &&
            unmade.current !== null
        ) {
            return isMade(unmade.current, next) ? null : 'not_sent';
        }

        return earlier === 'not_sent' ||
            earlier === 'failed' ||
            earlier === 'unconfirmed'
            ? isFromOthers
                ? 'moved_on'
                : null
            : earlier;
    }

    function show(
        next: Match,
        isChosen: boolean,
        isOwnPress: boolean,
        /** Whether what led to it plays on the map. */
        hasNews: boolean,
        /** In a room it can come from others, or from an own press that is no move. */
        by: 'move' | 'press' | 'others' | 'back' = 'move',
    ) {
        const { current: before } = shown;

        learnTime(next);

        if (next.version <= before.match.version) {
            return;
        }

        const last = before.events.at(-1)?.sequence ?? 0;
        const fresh = next.events.filter(({ sequence }) => sequence > last);

        shown.current = {
            match: next,
            events: isChosen ? fresh : [...before.events, ...fresh],
        };

        // What others do must not swallow a press on what is the same as before.
        if (
            !isRoom(next) ||
            by === 'move' ||
            isOwnPress ||
            !hasSameChoices(before.match, next)
        ) {
            shownAt.current = performance.now();
        }

        setRemembered(shown.current);
        setNews(hasNews ? { before: before.match, events: fresh } : null);
        setPause((earlier) => pauseAfter(earlier, next));

        const offer = eventOffer(next);
        const timeUp = timeNote(before.match, next, fresh, { map });

        if (by !== 'back') {
            announce(
                [
                    tellAsOne(
                        // The note names the cards that the game discarded.
                        timeUp !== null &&
                            before.match.clock?.kind === 'discard'
                            ? fresh.filter(
                                  ({ type }) => type !== 'card_discarded',
                              )
                            : fresh,
                        { match: next, map, rules },
                    ),
                    timeUp ?? '',
                    lastPieces(before.match, next, rules),
                    ...seatNews(before.match, next),
                    isOwnSeatHeldByBot(before.match) &&
                    !isOwnSeatHeldByBot(next)
                        ? seatBackText()
                        : '',
                    waitNews(before.match, next),
                    // Whoever has just answered the offer knows of it.
                    by === 'press' ? '' : offer,
                ]
                    .filter((text) => text !== '')
                    .join(' '),
            );
        }

        if (!isRoom(next)) {
            onShown(next, isOwnPress);

            return;
        }

        setMessage((earlier) =>
            messageAfter(
                earlier,
                before.match,
                next,
                fresh,
                timeUp,
                by === 'others' || by === 'back',
            ),
        );
        onShownInRoom?.(next, before.match, {
            isMove: by === 'move',
            isOwnPress,
        });
    }

    /** Said once for each turn of a bot, not at every pause in it. */
    function eventOffer(next: Match): string {
        if (toldSeat.current !== next.activeSeat) {
            toldSeat.current = null;
        }

        if (
            toldSeat.current !== null ||
            next.activeSeat === next.seat ||
            playableEvents(next).length === 0
        ) {
            return '';
        }

        toldSeat.current = next.activeSeat;

        return `${t('You can play an event now')}.`;
    }

    function handleStatus(status: number) {
        if (reloadIfGated(status)) {
            return;
        }

        warn(
            status === 404
                ? 'not_found'
                : status === 419
                  ? 'expired'
                  : 'failed',
        );
    }

    /** With the events after the version that shows. Null when it did not come. */
    function fetchPosition(): Promise<Match | null> {
        const { id, version } = shown.current.match;

        return inTime((onCancelToken) =>
            position
                .get(showState.url(id, { query: { since: version } }), {
                    onCancelToken,
                    onHttpException: ({ status }) => {
                        if (
                            status === 404 ||
                            status === 419 ||
                            (status === 401 && isRoom(shown.current.match))
                        ) {
                            handleStatus(status);
                        }
                    },
                })
                .catch(() => null),
        );
    }

    /** After a move without an answer: the server may have made it. */
    async function findOut(sent: Sent): Promise<boolean> {
        const { job } = sent;
        const latest = await fetchPosition();

        if (latest === null) {
            warn('unconfirmed');
            // Asking goes on every few seconds after a failed request, also while the socket seems open.
            askNow();
        } else if (latest.version > shown.current.match.version) {
            if (isMade(sent, latest)) {
                show(
                    latest,
                    job.isChosen,
                    job.isOwnPress,
                    false,
                    sourceOf(job),
                );

                return true;
            }

            show(latest, false, false, false, 'others');
            warnWithoutNote('not_sent');
        } else {
            warn('not_sent');
        }

        return false;
    }

    /** Whether the server has made the move. */
    async function make(move: Move, job: Job): Promise<boolean> {
        if (script !== undefined) {
            const scripted = script(shown.current.match, placeOfMove(move));

            if (scripted !== null) {
                show(scripted, job.isChosen, job.isOwnPress, true);
            }

            return scripted !== null;
        }

        const { route, data } = requestOf(move, shown.current.match);
        const sent = { job, move, version: shown.current.match.version };
        const wasAnswer = answers(shown.current.match) !== null;
        const reply = {
            isAnswered: false,
            isRefused: false,
            /** The newest position, after a move from an old one. */
            newest: null as Match | null,
        };

        unmade.current = sent;
        http.transform(() => data);

        const next = await inTime((onCancelToken) =>
            http
                .submit(route, {
                    onCancelToken,
                    onError: () => {
                        reply.isAnswered = true;
                        reply.isRefused = true;
                        warn('rejected');
                    },
                    onHttpException: (response) => {
                        reply.isAnswered = true;

                        if (response.status === 409) {
                            reply.newest = JSON.parse(response.data) as Match;
                        } else {
                            handleStatus(response.status);
                        }
                    },
                })
                // Undefined after a refusal. The callbacks above have shown every failure that came as an answer.
                .then((answer) => answer ?? null)
                .catch(() => null),
        );

        if (next !== null) {
            show(next, job.isChosen, job.isOwnPress, true, sourceOf(job));

            return true;
        }

        if (!reply.isAnswered) {
            return findOut(sent);
        }

        if (reply.isRefused || reply.newest !== null) {
            // The answer to an old move has only what came after the person's last one, also when that was in another tab.
            const latest = (await fetchPosition()) ?? reply.newest;

            if (latest !== null) {
                show(latest, false, false, false, 'others');
            }
        }

        if (reply.newest !== null) {
            const isTooLate =
                wasAnswer && answers(shown.current.match) === null;

            warnWithoutNote(
                isTooLate && isRoom(shown.current.match)
                    ? 'too_late'
                    : 'moved_on',
            );
        }

        return false;
    }

    /** Every move goes through here, one job at a time, so a double press never makes a second one. */
    async function run(job: Job) {
        const first = job.steps[0]?.(shown.current.match) ?? null;

        if (isBusy.current || isFinal(message) || first === null) {
            return;
        }

        isBusy.current = true;
        setSending(placeOfMove(first));
        setMessage(null);

        if (orders.current !== null) {
            // The move needs the version of the last answer. An order that is not sent yet is a part of it.
            unsentOrder.current = null;
            await orders.current;
        }

        let left: Job | null = job;

        while (left !== null) {
            const move: Move | null =
                left.steps[0]?.(shown.current.match) ?? null;

            if (move === null) {
                break;
            }

            if (!(await make(move, left))) {
                break;
            }

            // What the rest of it does is told together with the first.
            left = { ...left, steps: left.steps.slice(1), isChosen: false };
        }

        isBusy.current = false;
        setSending(null);
        followHeld();
    }

    /** Shows the others the order of a Forecast. The person moves the next card meanwhile, so only the newest is sent. */
    async function sendOrders() {
        while (unsentOrder.current !== null) {
            const { current: order } = unsentOrder;
            const job: Job = {
                steps: [
                    (now) =>
                        placeOf(now, 'order_forecast') === null
                            ? null
                            : { order },
                ],
                isChosen: false,
                isOwnPress: false,
                isNoMove: true,
            };

            unsentOrder.current = null;
            await make({ order }, job);
        }

        orders.current = null;
    }

    /** A press on a button that is no move in the list. */
    function pressFor(move: Move, isPossible: (now: Match) => boolean): Job {
        return {
            steps: [(now) => (isPossible(now) ? move : null)],
            isChosen: false,
            isOwnPress: true,
            isNoMove: true,
        };
    }

    function changePause(wait: boolean) {
        runPressed(
            pressFor({ wait }, ({ canWait, holders, seat, hasPassed }) =>
                wait
                    ? canWait === true
                    : holders?.includes(seat) === true && !hasPassed,
            ),
        );
    }

    /** A move by its place in the list of the position that shows. "Go on" is never a move that the person chose. */
    function jobOf(action: Place, cards: string[] | undefined): Job {
        const { match: before } = shown.current;

        return {
            steps: [
                (now) => {
                    const place = placeIn(now, before, action);

                    return place === null
                        ? null
                        : { action: place, ...(cards && { cards }) };
                },
            ],
            isChosen: before.legalActions[action]?.kind !== 'go_on',
            isOwnPress: true,
        };
    }

    /** The second press of a double one must not make a move that has come under it. */
    function runPressed(job: Job) {
        if (!isStrayPress(performance.now(), shownAt.current)) {
            void run(job);
        }
    }

    async function lookAgain() {
        if (isBusy.current || unmade.current === null || isFinal(message)) {
            return;
        }

        isBusy.current = true;
        setSending(NO_PLACE);
        setMessage(null);
        await findOut(unmade.current);
        isBusy.current = false;
        setSending(null);
        followHeld();
    }

    return {
        match,
        events,
        news,
        pause,
        sending,
        /** What is true for as long as it shows comes after what the person has to read. */
        message:
            message ??
            (isLost
                ? 'lost'
                : match.status === 'playing' && isOwnSeatHeldByBot(match)
                  ? 'seat_held'
                  : null),
        /** When the clock that runs is out, as a time of performance.now(). Null without one. */
        deadline,
        isAsking,
        askNow,
        /** Sends a move that nobody pressed for. */
        send: (action: Place, cards?: string[]) =>
            void run({ ...jobOf(action, cards), isOwnPress: false }),
        press: (action: Place, cards?: string[]) =>
            runPressed(jobOf(action, cards)),
        /** Every card is a move of its own, and has a new place after each. */
        discard: (cards: string[]) =>
            runPressed({
                steps: cards.map((card) => (now) => {
                    const place = discards(now).find(({ id }) => id === card);

                    return place === undefined ? null : { action: place.place };
                }),
                isChosen: true,
                isOwnPress: true,
            }),
        /** Ends the actions, and draws. */
        stopAndDraw: () =>
            runPressed({
                steps: (['pass', 'go_on'] as const).map((kind) => (now) => {
                    const place = placeOf(now, kind);

                    return place === null ? null : { action: place };
                }),
                isChosen: true,
                isOwnPress: true,
            }),
        /** "Next" in the guide. `onRead` is for a text that changes nothing on the table. A double press counts once. */
        advance: (onRead: () => void) => {
            if (isStrayPress(performance.now(), shownAt.current)) {
                return;
            }

            const scripted = script?.(shown.current.match, null) ?? null;

            if (scripted === null) {
                onRead();
            } else {
                show(scripted, false, true, true);
            }
        },
        tryAgain: () => {
            if (unmade.current === null) {
                return;
            }

            const { job } = unmade.current;

            if ((job.steps[0]?.(shown.current.match) ?? null) === null) {
                warn('moved_on');
            } else {
                void run(job);
            }
        },
        checkTable: () => void lookAgain(),
        /** Not after `not_found` and `expired`, so that nothing counts or is sent again. */
        dismiss: () =>
            setMessage((earlier) => (isFinal(earlier) ? earlier : null)),
        holdOn: () => setPause(hold(match)),
        foldSlip: () => setPause(fold(match)),
        openSlip: () => setPause(unfold),
        wait: () => changePause(true),
        pass: () => changePause(false),
        takeSeat: () =>
            runPressed(pressFor({ takesSeat: true }, isOwnSeatHeldByBot)),
        /** Sends an order of the Forecast that is not final. Only a room has someone to show it to. */
        showOrder: (cards: string[]) => {
            if (isRoom(match)) {
                unsentOrder.current = cards;
                orders.current ??= sendOrders();
            }
        },
    };
}

function differenceOf({ serverTime }: Match): number {
    return serverTime === undefined
        ? 0
        : clockDifference(serverTime, performance.now());
}

/** Whether a bot keeps the own seat. */
function isOwnSeatHeldByBot({ seats, seat }: Match): boolean {
    return seats[seat].heldByBot === true;
}

/** "Wait" is no event of the match, so the news do not have it. */
function waitNews(before: Match, next: Match): string {
    return next.clock?.kind === 'event' &&
        waitsForOther(next) &&
        (before.clock?.kind !== 'event' ||
            waitedSeat(before) !== waitedSeat(next))
        ? `${waitingTitle(next)}.`
        : '';
}

function sourceOf({ isNoMove }: Job): 'move' | 'press' {
    return isNoMove ? 'press' : 'move';
}

function seatBackText(): string {
    return t('Your seat is yours again. You play from your next turn.');
}

function isNote(message: Message | null): message is { note: string } {
    return typeof message === 'object' && message !== null;
}

export type MatchPlay = ReturnType<typeof useMatch>;

/**
 * Lets the match go on by itself. It counts only the time that is not still, anew for each version and each length, and
 * tells the seconds left. Null while nothing is counted.
 */
export function useClock(
    goesOn: TableMoment['goesOn'],
    version: number,
    handlers: {
        onEnd: () => void;
        /** Once, when so few are left. Not for a clock that is shorter from the start. */
        onLastSeconds: (seconds: number) => void;
    },
): number | null {
    const after = goesOn?.after ?? null;
    const isStill = goesOn?.isStill ?? true;
    const key = `${version} ${after}`;
    const run = useRef({ key: '', time: 0 });
    const [left, setLeft] = useState({ key: '', seconds: 0 });
    const end = useEffectEvent(handlers.onEnd);
    const tellLast = useEffectEvent(handlers.onLastSeconds);

    useEffect(() => {
        if (after === null || isStill) {
            return;
        }

        if (run.current.key !== key) {
            run.current = { key, time: 0 };
        }

        const { current: counted } = run;
        const start = performance.now() - counted.time;
        let timer: ReturnType<typeof setTimeout>;
        let before = Math.ceil((after - counted.time) / 1000);

        const tick = () => {
            const rest = after - (performance.now() - start);

            if (rest <= 0) {
                end();

                return;
            }

            const seconds = Math.ceil(rest / 1000);

            if (before > LAST_SECONDS && seconds <= LAST_SECONDS) {
                tellLast(seconds);
            }

            before = seconds;
            setLeft({ key, seconds });
            timer = setTimeout(tick, rest % 1000 || 1000);
        };

        tick();

        return () => {
            clearTimeout(timer);
            counted.time = performance.now() - start;
        };
    }, [after, isStill, key]);

    if (after === null) {
        return null;
    }

    return left.key === key ? left.seconds : Math.ceil(after / 1000);
}

/** Reads out the person's own time at 30 and 10 seconds, once for each clock. */
export function useTimeNews(
    seconds: number | null,
    /** What another clock has another of. */
    clock: string | null,
    isOwn: boolean,
    announce: (text: string) => void,
) {
    /** The least that was shown. A better estimate of the server's clock can add a second again. */
    const least = useRef({ clock, seconds: seconds ?? 0 });

    const tell = useEffectEvent(() => {
        if (seconds === null) {
            return;
        }

        if (least.current.clock !== clock) {
            least.current = { clock, seconds };
        }

        const text = timeAnnouncement(least.current.seconds, seconds);

        least.current.seconds = Math.min(least.current.seconds, seconds);

        if (isOwn && text !== null) {
            announce(text);
        }
    });

    useEffect(() => tell(), [seconds, clock]);
}

/** Whether another tab of the browser is in front, so that nobody sees the time. */
export function useIsTabHidden(): boolean {
    const [isHidden, setIsHidden] = useState(false);

    useEffect(() => {
        const look = () => setIsHidden(document.hidden);

        look();
        document.addEventListener('visibilitychange', look);

        return () => document.removeEventListener('visibilitychange', look);
    }, []);

    return isHidden;
}
