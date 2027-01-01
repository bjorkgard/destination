import type { LampAim } from '@/lib/lamp';
import type { EventCard, Match, MatchEvent, MoveWay } from '../types';
import { chainTime } from './chain';
import { placeOf, playableEvents, waysTo } from './choices';
import { isRoom, waitedSeat, waitsForOther } from './room-match';

/** How long a step shows before the next one comes by itself, in milliseconds. */
export const STEP_PAUSE = 1_000;

/** How much of the own time in a room has to be left after a chain of outbreaks, or the turn does not wait for it. */
const TIME_TO_SPARE = 10_000;

/** How long the turn of a bot waits for a person who holds an event that fits, in milliseconds. */
export const EVENT_PAUSE = 20_000;

/** What the lamp can stand on: the names in data-lamp. */
export type LampName =
    | 'hand'
    | 'role-card'
    | 'slip'
    | 'message'
    | 'player-cards'
    | 'result'
    | `city-${string}`
    | `seat-${number}`;

/** What the person has pressed and not yet confirmed. */
export type Picked =
    | { kind: 'actions' }
    /** `pawn` is the seat of the pawn that would move. Null is the own one. Without a `way` the cheapest is chosen. */
    | { kind: 'city'; cityId: string; pawn: number | null; way?: MoveWay }
    /** A press that can mean several cities. `before` is the choice that asks for one. */
    | { kind: 'cities'; cityIds: string[]; before: Picked | null }
    /** The action of the own role, up to the choice of a city. `pawn` is the one that the Dispatcher has chosen. */
    | { kind: 'role'; pawn?: number }
    /** `events` is the choice of one, when several can be played. */
    | { kind: 'treat' | 'share' | 'build' | 'cure' | 'stop' | 'events' }
    /** `cityId` is where the pawn or the station would go. Without a `pawn` the one for Airlift is not chosen yet. */
    | {
          kind: 'event';
          event: EventCard;
          cityId: string | null;
          pawn?: number | null;
      };

/**
 * `question`, `forecast` and `discard` must be done before anything else. `epidemic` and `spread` tell what is carried
 * out and let it go on. `pause` offers the events in the hand. `loss` says why, and `over` leads back to the result.
 * Only a room has `waiting`, for whom the match waits, and `begin`, about the match that has just started.
 */
export type Slip =
    | 'question'
    | 'forecast'
    | 'discard'
    | 'epidemic'
    | 'spread'
    | 'pause'
    | 'waiting'
    | 'begin'
    | 'loss'
    | 'over'
    | Picked['kind'];

/** What the person has said about the pauses in the turn of a bot. */
export type Pause = {
    /** The version of the match that waits until the person goes on. */
    heldVersion: number | null;
    /** The bot whose turn goes on with the slip folded. */
    foldedSeat: number | null;
};

export const NO_PAUSE: Pause = { heldVersion: null, foldedSeat: null };

/** After "Wait", and when the person begins to play an event. It also opens the slip. */
export function hold({ version }: Match): Pause {
    return { heldVersion: version, foldedSeat: null };
}

/** After the cross. */
export function fold({ activeSeat }: Match): Pause {
    return { heldVersion: null, foldedSeat: activeSeat };
}

/** After a press on the lit card. */
export function unfold(pause: Pause): Pause {
    return { ...pause, foldedSeat: null };
}

/** What is left of it in the next position. Call it for every answer, or a turn is taken for the bot's last one. */
export function pauseAfter(pause: Pause, { activeSeat }: Match): Pause {
    return pause.foldedSeat === activeSeat ? pause : unfold(pause);
}

export type TableMoment = {
    slip: Slip | null;
    isResultOpen: boolean;
    /** The team has won, and the map shows it first. */
    isResultWaiting: boolean;
    /** Null is no lamp. */
    lamp: LampAim<LampName> | null;
    /**
     * When the match goes on by itself, in milliseconds that the clock has run at this version. It does not run while it
     * is still. Null is never.
     */
    goesOn: { after: number; isStill: boolean } | null;
};

type Knowledge = {
    match: Match;
    /** Everything since the last move that the person chose, which can be more than the last answer has. */
    events: MatchEvent[];
    /** Only what the last answer brought, which the map plays. Nothing for a position that was loaded or asked for. */
    latest?: MatchEvent[];
    picked: Picked | null;
    pause: Pause;
    isSheetOpen: boolean;
    isMovePending: boolean;
    /** A message about a failure shows. */
    hasMessage: boolean;
    isTabHidden: boolean;
    /** The map plays what the last answer brought. */
    isPlaying?: boolean;
    /** The map plays the last chain of outbreaks once more. */
    isShownAgain?: boolean;
    /** What the person looks at when the match is over. It begins as "new". */
    ending: 'new' | 'result' | 'board';
    /** In a room: the person has put away the slip about the match that begins. */
    hasBegun?: boolean;
    /** In a room: the person's own time is almost up. */
    isLastSeconds?: boolean;
};

/** What shows on the table now. Sections 7, 8 and 11 of the game's table-design.md. */
export function tableMoment(knowledge: Knowledge): TableMoment {
    const { match, ending, isPlaying = false } = knowledge;
    // Only a loss needs words before the result.
    const isWin =
        match.status === 'finished' && ending === 'new' && match.loss === null;
    const isResultWaiting = isWin && isPlaying;
    const isResultOpen =
        (isWin && !isPlaying) ||
        (match.status === 'finished' && ending === 'result');
    const slip = isResultOpen || isResultWaiting ? null : slipOf(knowledge);

    return {
        slip,
        isResultOpen,
        isResultWaiting,
        lamp: isResultOpen
            ? { target: 'result', pool: 'page', isDown: false }
            : lampOf(slip, knowledge),
        goesOn: goesOn(knowledge),
    };
}

function slipOf(knowledge: Knowledge): Slip | null {
    const { match, picked, pause, ending } = knowledge;

    if (match.status === 'finished') {
        return (
            picked?.kind ??
            (ending === 'new' && match.loss !== null ? 'loss' : 'over')
        );
    }

    const kinds = new Set(match.legalActions.map(({ kind }) => kind));

    if (kinds.has('answer')) {
        return 'question';
    }

    if (kinds.has('order_forecast')) {
        return 'forecast';
    }

    if (kinds.has('discard')) {
        const begun = picked?.kind === 'cities' ? picked.before : picked;

        // An event can be played instead.
        return picked !== null &&
            (begun?.kind === 'event' || begun?.kind === 'events')
            ? picked.kind
            : 'discard';
    }

    if (picked !== null) {
        return picked.kind;
    }

    if (isRoom(match)) {
        const slip = slipInRoom(knowledge);

        if (slip !== null) {
            return slip;
        }
    }

    // Others in a room go on by themselves, so an event is all that can be offered.
    const isOffer = isRoom(match) && match.activeSeat !== match.seat;

    if (
        !kinds.has(isOffer ? 'play_event' : 'go_on') ||
        (isOffer && match.hasPassed) ||
        isFolded(match, pause)
    ) {
        return null;
    }

    if (match.phase === 'intensify' || match.phase === 'second-epidemic') {
        return 'epidemic';
    }

    if (match.activeSeat !== match.seat) {
        return 'pause';
    }

    // The checklist has the button that draws.
    return match.phase === 'draw' ? null : 'spread';
}

/** What nobody has in a solo match. */
function slipInRoom({ match, events, hasBegun }: Knowledge): Slip | null {
    if (waitsForOther(match)) {
        return 'waiting';
    }

    return !hasBegun &&
        match.turns === 1 &&
        events.some(({ type }) => type === 'game_started')
        ? 'begin'
        : null;
}

function goesOn({
    match,
    latest = [],
    picked,
    pause,
    isSheetOpen,
    isMovePending,
    hasMessage,
    isTabHidden,
    isShownAgain = false,
}: Knowledge): TableMoment['goesOn'] {
    if (placeOf(match, 'go_on') === null || picked?.kind === 'event') {
        return null;
    }

    const after = pauseLength(match, pause, latest);

    return after === null
        ? null
        : {
              after,
              isStill:
                  picked !== null ||
                  isSheetOpen ||
                  isMovePending ||
                  hasMessage ||
                  isTabHidden ||
                  // In a room the others do not wait for it.
                  (isShownAgain && !isRoom(match)),
          };
}

function pauseLength(
    match: Match,
    pause: Pause,
    latest: MatchEvent[],
): number | null {
    // Someone else can still press "Wait".
    if (match.holders?.some((seat) => seat !== match.seat)) {
        return null;
    }

    if (match.legalActions.length === 1) {
        return match.phase === 'draw' ? null : stepPause(match, latest);
    }

    // On the own turn an event has no hurry, and in a room the server counts.
    if (match.activeSeat === match.seat || isRoom(match)) {
        return null;
    }

    if (isFolded(match, pause)) {
        return stepPause(match, latest);
    }

    return pause.heldVersion === match.version ? null : EVENT_PAUSE;
}

/** The map shows a chain of outbreaks first. In a room that must not cost the person the turn. */
function stepPause({ clock, serverTime }: Match, latest: MatchEvent[]): number {
    const chain = chainTime(latest);
    // When the position was sent, so that the pause does not change while it runs.
    const left =
        clock?.endsAt && serverTime
            ? Date.parse(clock.endsAt) - Date.parse(serverTime)
            : Infinity;

    return left > chain + TIME_TO_SPARE ? STEP_PAUSE + chain : STEP_PAUSE;
}

function isFolded({ activeSeat, seat }: Match, { foldedSeat }: Pause): boolean {
    return activeSeat !== seat && foldedSeat === activeSeat;
}

function lampOf(
    slip: Slip | null,
    {
        match,
        events,
        picked,
        pause,
        hasMessage,
        isPlaying,
        isLastSeconds,
    }: Knowledge,
): LampAim<LampName> | null {
    const on = (
        target: LampName,
        pool: LampAim['pool'] = 'object',
    ): LampAim<LampName> => ({ target, pool, isDown: false });

    if (hasMessage) {
        return on('message');
    }

    switch (slip) {
        case 'question':
        case 'forecast':
        case 'begin':
            return on('slip');
        case 'waiting':
            return on(`seat-${waitedSeat(match)}`);
        case 'loss':
            // The map goes where the lamp goes, and would leave what it plays.
            return isPlaying ? null : on(lostAt(events));
        case 'over':
            return null;
        case 'discard':
            return on('hand', 'area');
        case 'epidemic':
        case 'spread':
            return hitCity(match, events) ?? on('hand', 'area');
        default:
            break;
    }

    const choice =
        picked !== null && slip === picked.kind
            ? choiceOf(match, picked)
            : null;

    if (choice !== null) {
        return { ...choice, isDown: true };
    }

    if (match.status === 'finished') {
        return null;
    }

    const waited = waitedSeat(match);

    // Whoever the match waits for: the bot that is asked, or the one whose turn it is. The time is on the seat.
    if (
        isFolded(match, pause) ||
        (waited !== match.seat && slip !== 'pause') ||
        (isLastSeconds && slip === null)
    ) {
        return on(`seat-${waited}`);
    }

    return slip === 'pause' && isOnlyStored(match)
        ? on('role-card')
        : on('hand', 'area');
}

/** Where the lamp comes down. Null for a pick with nothing to confirm. */
function choiceOf(
    match: Match,
    picked: Picked,
): Pick<LampAim<LampName>, 'target' | 'pool'> | null {
    switch (picked.kind) {
        case 'actions':
        case 'cities':
            return null;
        case 'city':
            return waysTo(match, picked.cityId, picked.pawn).length === 0
                ? null
                : { target: `city-${picked.cityId}`, pool: 'object' };
        case 'treat':
        case 'share':
        case 'build':
            return {
                target: `city-${match.seats[match.seat].cityId}`,
                pool: 'object',
            };
        case 'cure':
            return { target: 'hand', pool: 'area' };
        case 'event':
            return {
                target:
                    picked.cityId === null ? 'slip' : `city-${picked.cityId}`,
                pool: 'object',
            };
        case 'role':
        case 'events':
        case 'stop':
            return { target: 'slip', pool: 'object' };
    }
}

/** The city of the infection card that is being carried out, or the first of its chain. */
function hitCity(
    { phase }: Match,
    events: MatchEvent[],
): LampAim<LampName> | null {
    if (phase === 'spread') {
        return null;
    }

    const start = phase === 'infection-card' ? 'spread_started' : 'cards_drawn';
    const hit = events
        .slice(events.findLastIndex(({ type }) => type === start) + 1)
        .findLast((event) => event.type === 'city_infected');

    return hit === undefined
        ? null
        : { target: `city-${hit.data.cityId}`, pool: 'object', isDown: false };
}

function lostAt(events: MatchEvent[]): LampName {
    const loss = events.findLast((event) => event.type === 'match_lost');

    return loss === undefined || loss.data.reason === 'player-cards'
        ? 'player-cards'
        : `city-${loss.data.cityId}`;
}

/** Whether the only event that can be played lies on the role card. */
function isOnlyStored(match: Match): boolean {
    const { cards } = match.seats[match.seat];

    return playableEvents(match).every((event) => !cards.includes(event));
}
