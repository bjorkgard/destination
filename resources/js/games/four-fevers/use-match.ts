import { useHttp, useRemember } from '@inertiajs/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { isStrayPress } from '@/lib/game';
import { reloadIfGated } from '@/lib/gate';
import { t } from '@/lib/i18n';
import { LAST_SECONDS } from '@/lib/lamp';
import { inTime } from '@/lib/live';
import { store } from '@/routes/four-fevers/matches/actions';
import { show as showState } from '@/routes/four-fevers/matches/state';
import { discards, placeOf, playableEvents } from './lib/choices';
import type { Place } from './lib/choices';
import { tellAsOne } from './lib/events';
import { lastPieces } from './lib/facts';
import { NO_PAUSE, fold, hold, pauseAfter, unfold } from './lib/moment';
import type { TableMoment } from './lib/moment';
import type { Match, MatchEvent, Table } from './types';

/**
 * What the page says when something went wrong. After `not_sent` and `failed` the server has not made the move, after
 * `unconfirmed` nobody knows, and after `not_found` and `expired` nothing more can be sent.
 */
export type Message =
    | 'not_sent'
    | 'failed'
    | 'unconfirmed'
    | 'rejected'
    | 'moved_on'
    | 'not_found'
    | 'expired';

type Move = { action: Place; cards?: string[] };

/** Finds its place in the newest position. Null when it can no longer be made. */
type Step = (match: Match) => Move | null;

/** What a press sends: one move, or several that belong together. */
type Job = {
    steps: Step[];
    /** The first move is one that the person chose, so what happened is told from there. */
    isChosen: boolean;
    isOwnPress: boolean;
};

/** What the answer to a move brought: the position that showed until then, and what has happened since. */
export type News = { before: Match; events: MatchEvent[] };

/** Whether the match cannot be reached any more, so that nothing can be sent. */
export const isFinal = (message: Message | null) =>
    message === 'not_found' || message === 'expired';

/** In `sending` while the page only asks for the position. No move has this place. */
const NO_PLACE = -1;

/** The position, what has happened since the person's own last move, and every way to send a move. */
export function useMatch(
    { match: loaded, map, rules }: Table,
    {
        announce,
        onShown,
    }: {
        announce: (text: string) => void;
        /** A new position shows. `isOwnPress` is false for a step that came by itself. */
        onShown: (match: Match, isOwnPress: boolean) => void;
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
    const [message, setMessage] = useState<Message | null>(null);
    /** The same as on the page, for answers that arrive before the next render. */
    const shown = useRef({ match, events });
    const isBusy = useRef(false);
    /** What "Try again" and "Check the table" are about. */
    const unmade = useRef<Job>(null);
    const shownAt = useRef(-Infinity);
    /** The bot in whose turn it has been said that an event can be played. */
    const toldSeat = useRef<number>(null);
    const http = useHttp<
        { version: number; action: number; cards?: string[] },
        Match
    >({ version: 0, action: 0 });
    const position = useHttp<Record<string, never>, Match>({});

    /** A worse message is never replaced. */
    function warn(next: Message) {
        setMessage((earlier) => (isFinal(earlier) ? earlier : next));
    }

    function show(
        next: Match,
        isChosen: boolean,
        isOwnPress: boolean,
        isAnswer: boolean,
    ) {
        const { current: before } = shown;

        if (next.version <= before.match.version) {
            return;
        }

        const last = before.events.at(-1)?.sequence ?? 0;
        const fresh = next.events.filter(({ sequence }) => sequence > last);

        shown.current = {
            match: next,
            events: isChosen ? fresh : [...before.events, ...fresh],
        };
        shownAt.current = performance.now();
        setRemembered(shown.current);
        setNews(isAnswer ? { before: before.match, events: fresh } : null);
        setPause((earlier) => pauseAfter(earlier, next));
        announce(
            [
                tellAsOne(fresh, { match: next, map, rules }),
                lastPieces(before.match, next, rules),
                eventOffer(next),
            ]
                .filter((text) => text !== '')
                .join(' '),
        );
        onShown(next, isOwnPress);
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
                        if (status === 404 || status === 419) {
                            handleStatus(status);
                        }
                    },
                })
                .catch(() => null),
        );
    }

    /** After a move without an answer: the server may have made it. */
    async function findOut({ isChosen, isOwnPress }: Job): Promise<boolean> {
        const latest = await fetchPosition();

        if (latest === null) {
            warn('unconfirmed');
        } else if (latest.version > shown.current.match.version) {
            show(latest, isChosen, isOwnPress, false);

            return true;
        } else {
            warn('not_sent');
        }

        return false;
    }

    /** Whether the server has made the move. */
    async function make(move: Move, job: Job): Promise<boolean> {
        const { id, version } = shown.current.match;
        const reply = {
            isAnswered: false,
            isRefused: false,
            /** The newest position, after a move from an old one. */
            newest: null as Match | null,
        };

        http.transform(() => ({ version, ...move }));

        const next = await inTime((onCancelToken) =>
            http
                .submit(store(id), {
                    onCancelToken,
                    onError: () => {
                        reply.isAnswered = true;
                        reply.isRefused = true;
                        warn('rejected');
                    },
                    onHttpException: ({ status, data }) => {
                        reply.isAnswered = true;

                        if (status === 409) {
                            reply.newest = JSON.parse(data) as Match;
                        } else {
                            handleStatus(status);
                        }
                    },
                })
                // Undefined after a refusal. The callbacks above have shown every failure that came as an answer.
                .then((answer) => answer ?? null)
                .catch(() => null),
        );

        if (next !== null) {
            show(next, job.isChosen, job.isOwnPress, true);

            return true;
        }

        if (!reply.isAnswered) {
            return findOut(job);
        }

        if (reply.isRefused || reply.newest !== null) {
            // The answer to an old move has only what came after the person's last one, also when that was in another tab.
            const latest = (await fetchPosition()) ?? reply.newest;

            if (latest !== null) {
                show(latest, false, false, false);
            }
        }

        if (reply.newest !== null) {
            warn('moved_on');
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
        setSending(first.action);
        setMessage(null);

        let left: Job | null = job;

        while (left !== null) {
            const move: Move | null =
                left.steps[0]?.(shown.current.match) ?? null;

            if (move === null) {
                break;
            }

            unmade.current = left;

            if (!(await make(move, left))) {
                break;
            }

            // What the rest of it does is told together with the first.
            left = { ...left, steps: left.steps.slice(1), isChosen: false };
        }

        isBusy.current = false;
        setSending(null);
    }

    /** A move by its place in the list of the position that shows. "Go on" is never a move that the person chose. */
    function jobOf(action: Place, cards: string[] | undefined): Job {
        const { legalActions, version } = shown.current.match;

        return {
            steps: [
                (now) =>
                    now.version === version
                        ? { action, ...(cards && { cards }) }
                        : null,
            ],
            isChosen: legalActions[action]?.kind !== 'go_on',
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
    }

    return {
        match,
        events,
        news,
        pause,
        sending,
        message,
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
        tryAgain: () => {
            if (unmade.current !== null) {
                void run(unmade.current);
            }
        },
        checkTable: () => void lookAgain(),
        /** Not after `not_found` and `expired`, so that nothing counts or is sent again. */
        dismiss: () =>
            setMessage((earlier) => (isFinal(earlier) ? earlier : null)),
        holdOn: () => setPause(hold(match)),
        foldSlip: () => setPause(fold(match)),
        openSlip: () => setPause(unfold),
    };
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
