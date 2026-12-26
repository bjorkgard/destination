import type { ConnectionStatus } from '@laravel/echo-react';
import { describeEvent, isWaiting, newRouteIds, statusOf } from './game';
import type { VisitError } from '@/hooks/use-visit';
import type { GameData, GameMap, Phase, Rules } from '@/types/game';
import { t, tc } from './i18n';

/** From this many seconds on the countdown stands out and says what happens at the end. */
export const FEW_SECONDS = 30;

/** When the countdown is announced, in seconds before the end. */
const ANNOUNCED_SECONDS = [FEW_SECONDS, 10];

/** A request without an answer after this many milliseconds is given up. */
export const PATIENCE = 10_000;

/** More than this many milliseconds is no small correction of the clock. */
const CLOCK_TOLERANCE = 1000;

/** A request that could not be confirmed or was refused. */
export type Failure =
    | { kind: 'offline' | 'server'; action: number }
    | { kind: 'rejected' | 'expired' | 'not_found' }
    | {
          kind:
              | 'take_back_offline'
              | 'take_back_server'
              | 'take_back_unconfirmed';
      };

/** What happened while the person was not looking, or not here. */
export type Notice = 'outdated' | 'missed_turn' | 'kept_trips' | 'taken_back';

export type Banners = { failure: Failure | null; notice: Notice | null };

export const NO_BANNERS: Banners = { failure: null, notice: null };

/** Null when there is no answer in time. The request is then cancelled, so that the answer cannot arrive later. */
export function inTime<Answer>(
    send: (
        onCancelToken: (token: { cancel: () => void }) => void,
    ) => Promise<Answer | null>,
): Promise<Answer | null> {
    return new Promise((resolve) => {
        let cancel = () => {};
        const timer = setTimeout(() => {
            cancel();
            resolve(null);
        }, PATIENCE);

        void send((token) => {
            cancel = () => token.cancel();
        }).then((answer) => {
            clearTimeout(timer);
            resolve(answer);
        });
    });
}

/**
 * Whether the computer slept or its clock was set between two looks at how far Date.now() is ahead of performance.now().
 * The latter never jumps, but it can stand still during sleep.
 */
export function haveClocksParted(before: number, now: number): boolean {
    return Math.abs(now - before) > CLOCK_TOLERANCE;
}

/** What the socket tells: the status of its connection, or that the server let the page in on the channel. */
export type SocketNews = ConnectionStatus | 'subscribed';

/**
 * Whether the page must ask by itself after this news. An open connection is not enough: the server can refuse the
 * channel, and after a lost connection the channel must be joined again.
 */
export function mustPollAfter(news: SocketNews, mustPoll: boolean): boolean {
    return news === 'connected' ? mustPoll : news !== 'subscribed';
}

/** How far the clock of the server is ahead of this one, in milliseconds. Too low by the time the answer took. */
export function clockDifference(serverTime: string, now: number): number {
    return Date.parse(serverTime) - now;
}

export function secondsLeft(deadline: number, now: number): number {
    return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** "m:ss" */
export function timeLabel(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** What to announce when the seconds left go from one number to a lower one. A sleeping page can skip some. */
export function timeAnnouncement(before: number, now: number): string | null {
    const isDue = ANNOUNCED_SECONDS.some(
        (seconds) => before > seconds && now <= seconds,
    );

    return isDue && now > 0
        ? tc(':count second left.|:count seconds left.', now)
        : null;
}

export function lastSecondsLine(phase: Phase): string {
    switch (phase) {
        case 'starting_trips':
            return t('Trips A and B are kept when time is up.');
        case 'choose_second_card':
            return t('A bot draws your card when time is up.');
        case 'choose_trips':
            return t('A bot chooses for you when time is up.');
        default:
            return t('A bot plays your turn when time is up.');
    }
}

/** The newer position, with its new events added to those already listed. Answers can arrive in any order. */
export function joinGames(shown: GameData, next: GameData): GameData {
    if (next.version <= shown.version) {
        return shown;
    }

    const last = shown.events.at(-1)?.sequence ?? 0;

    return {
        ...next,
        events: [
            ...shown.events,
            ...next.events.filter(({ sequence }) => sequence > last),
        ],
    };
}

/** Whether the controls for a move are not the same in both positions. */
export function hasOtherMoves(before: GameData, after: GameData): boolean {
    return (
        JSON.stringify(before.legalActions) !==
        JSON.stringify(after.legalActions)
    );
}

/** What to announce when a position from others replaces the shown one: claims, the last round, who plays, whose turn. */
export function gameNews(
    before: GameData,
    after: GameData,
    map: GameMap,
    rules: Rules,
): string {
    const last = before.events.at(-1)?.sequence ?? 0;
    const events = after.events.filter(({ sequence }) => sequence > last);
    const told = [
        ...events.filter(
            ({ type, data }) =>
                type === 'route_claimed' &&
                'seat' in data &&
                data.seat !== after.view.seat,
        ),
        ...events.filter(({ type }) => type === 'last_round_started'),
    ].map((event) => describeEvent(event, after, map, rules));
    const isOtherTurn =
        before.view.activeSeat !== after.view.activeSeat ||
        before.deadline !== after.deadline;

    return [
        ...told,
        ...seatNews(before, after),
        isOtherTurn || hasOtherMoves(before, after) ? positionNews(after) : '',
    ]
        .filter(Boolean)
        .join(' ');
}

function seatNews(before: GameData, after: GameData): string[] {
    return after.seats.flatMap(({ name, heldByBot, left }, seat) => {
        const previous = before.seats[seat];

        if (seat === after.view.seat) {
            return [];
        }

        if (left) {
            return previous.left
                ? []
                : [t(':name left. A bot plays for them.', { name })];
        }

        if (heldByBot === previous.heldByBot) {
            return [];
        }

        return [
            heldByBot
                ? t('A bot now plays for :name.', { name })
                : t(':name is back.', { name }),
        ];
    });
}

/** What to announce about the position itself. Turns of bots are left out, because they change too often. */
export function positionNews(game: GameData): string {
    const { view, seats } = game;
    const { title, line } = statusOf(game);

    if (game.results !== null) {
        return `${title}. ${line}`;
    }

    if (!isWaiting(game)) {
        const claims = newRouteIds(game).length;

        return [
            `${title}. ${line}`,
            ...(claims > 0
                ? [
                      tc(
                          ':count new route claimed.|:count new routes claimed.',
                          claims,
                      ),
                  ]
                : []),
        ].join(' ');
    }

    if (view.activeSeat === null) {
        return `${title}. ${line}`;
    }

    const { name, botLevel, heldByBot } = seats[view.activeSeat];

    return botLevel !== null || heldByBot || view.activeSeat === view.seat
        ? ''
        : t(':name is choosing.', { name });
}

/** Whether the server may have done a leave that got no answer. The page then keeps the wish to leave until it knows. */
export function isLeaveUnknown({ kind }: VisitError): boolean {
    return kind === 'unconfirmed';
}

/** What to say about a take-back that got no answer, given the position that was asked for after it. */
export function unconfirmedTakeBack(latest: GameData | null): Failure {
    return {
        kind: latest === null ? 'take_back_unconfirmed' : 'take_back_offline',
    };
}

/** Whether a move for one position can no longer be tried again in the other. */
export function hasMovedOn(before: GameData, after: GameData): boolean {
    // While starting trips are chosen, the version does not count and the own actions stay the same.
    const isStillChoosing =
        before.view.phase === 'starting_trips' &&
        isOffered(before) &&
        isOffered(after);

    return after.version > before.version && !isStillChoosing;
}

/** The banners that fit the new position. A failed move must never be sent again with the actions of a newer version. */
export function bannersAfter(
    { failure, notice }: Banners,
    before: GameData,
    after: GameData,
): Banners {
    const wasOffered =
        before.view.phase === 'starting_trips' && isOffered(before);
    const isOver = after.results !== null;

    if (failure !== null && 'action' in failure) {
        return hasMovedOn(before, after)
            ? { failure: null, notice: 'outdated' }
            : { failure, notice };
    }

    const isHeld = after.seats[after.view.seat].heldByBot;

    return {
        failure:
            failure?.kind.startsWith('take_back') && (isOver || !isHeld)
                ? null
                : failure,
        notice: noticeAfter(),
    };

    function noticeAfter(): Notice | null {
        if (isOver) {
            return notice === 'outdated' ? notice : null;
        }

        if (wasOffered && !isOffered(after) && isPastDeadline(before, after)) {
            return 'kept_trips';
        }

        if (after.missedTurns === 1 && before.missedTurns !== 1) {
            return 'missed_turn';
        }

        const isDone =
            (notice === 'missed_turn' && isHeld) ||
            (notice === 'taken_back' && !isWaiting(after));

        return isDone ? null : notice;
    }
}

/** The banners after something else is picked. "Try again" would send the choice before it. */
export function bannersAfterPick(banners: Banners): Banners {
    return banners.failure?.kind === 'server'
        ? { ...banners, failure: null }
        : banners;
}

function isOffered({ view }: GameData): boolean {
    return view.offeredTrips.length > 0;
}

function isPastDeadline(before: GameData, after: GameData): boolean {
    return (
        before.deadline !== null &&
        Date.parse(after.serverTime) >= Date.parse(before.deadline)
    );
}
