import { canOnlyPass, isChoosing } from '@/lib/game';
import type { LampState } from '@/lib/lamp';
import type { Banners, Failure, Notice } from '@/lib/live';
import type { GameData } from '@/types/game';

/** What the lamp can stand on: the names in data-lamp. */
export type LampName =
    | 'offer'
    | 'hand'
    | 'route'
    | 'trips-deck'
    | 'piles'
    | 'board'
    | 'slip'
    | 'status'
    | 'clock'
    | 'message'
    | 'result'
    | `seat-${number}`;

export type Slip = 'keep_trips' | 'route' | 'draw_trips' | 'pass';

export type Message =
    | { kind: 'failure'; failure: Failure }
    | { kind: 'notice'; notice: Notice }
    | { kind: 'lost' | 'seat_held' | 'over' };

export type TableMoment = {
    slip: Slip | null;
    /** Lies on top of an open slip, else in its place. */
    message: Message | null;
    lamp: LampState<LampName>;
};

type Knowledge = {
    game: GameData;
    /** The picked route, which may be one that cannot be claimed. */
    routeId: string | null;
    /** The trips deck is picked. */
    isDrawingTrips: boolean;
    banners: Banners;
    isLost: boolean;
    isMovePending: boolean;
    /** The last round has just begun. */
    isLastRoundLit: boolean;
    secondsLeft: number | null;
    /** The person looks at the board after the end. */
    isResultClosed: boolean;
    /** The message lies beside the result, and not under it. */
    isWide: boolean;
};

/** What shows on the table now, and what the lamp is told. Section 8 of the game's table-design.md. */
export function tableMoment(knowledge: Knowledge): TableMoment {
    const { game, isMovePending, isLastRoundLit, secondsLeft, isResultClosed } =
        knowledge;
    const slip = slipOf(knowledge);
    const message = messageOf(knowledge);

    return {
        slip,
        message,
        lamp: {
            problem:
                message !== null &&
                ['failure', 'lost', 'seat_held'].includes(message.kind)
                    ? 'message'
                    : null,
            deciding: decidingOf(game),
            picked: pickedOf(slip, knowledge),
            // Someone acts until the game is over.
            lastEvent: null,
            moment: isLastRoundLit ? 'board' : null,
            actingSeats: actingSeats(game),
            isMovePending,
            // A closed result is not there to be lit, and the whole board is what the person looks at.
            isOver: game.results !== null && !isResultClosed,
            secondsLeft,
            names: { status: 'status', clock: 'clock', result: 'result' },
        },
    };
}

function slipOf({
    game: { legalActions },
    routeId,
    isDrawingTrips,
}: Knowledge): Slip | null {
    const can = (kind: 'keep_trips' | 'draw_trips') =>
        legalActions.some((action) => action.kind === kind);

    if (can('keep_trips')) {
        return 'keep_trips';
    }

    if (routeId !== null) {
        return 'route';
    }

    if (isDrawingTrips && can('draw_trips')) {
        return 'draw_trips';
    }

    return canOnlyPass(legalActions) ? 'pass' : null;
}

/** Only the most urgent. */
function messageOf({
    game,
    banners: { failure, notice },
    isLost,
    isResultClosed,
    isWide,
}: Knowledge): Message | null {
    const isOver = game.results !== null;

    // It waits until the result is put away. Under it, it could still take the focus.
    if (isOver && !isResultClosed && !isWide) {
        return null;
    }

    if (failure !== null) {
        return { kind: 'failure', failure };
    }

    if (isLost) {
        return { kind: 'lost' };
    }

    if (game.seats[game.view.seat].heldByBot && !isOver) {
        return { kind: 'seat_held' };
    }

    if (notice !== null) {
        return { kind: 'notice', notice };
    }

    return isOver && isResultClosed ? { kind: 'over' } : null;
}

/** Only a choice that can be confirmed brings the lamp down. */
function pickedOf(
    slip: Slip | null,
    { game, routeId }: Knowledge,
): LampName | null {
    if (slip === 'draw_trips') {
        return 'trips-deck';
    }

    const isClaimable = game.legalActions.some(
        (action) => action.kind === 'claim_route' && action.routeId === routeId,
    );

    return slip === 'route' && isClaimable ? 'route' : null;
}

function decidingOf({ view, legalActions }: GameData): LampName | null {
    // The phase is then about someone else.
    if (legalActions.length === 0) {
        return null;
    }

    switch (view.phase) {
        case 'starting_trips':
        case 'choose_trips':
            return 'offer';
        case 'choose_second_card':
            return 'piles';
        default:
            return canOnlyPass(legalActions) ? 'slip' : 'hand';
    }
}

function actingSeats({ view }: GameData): LampName[] {
    const seats =
        view.phase === 'starting_trips'
            ? view.seats.flatMap((_, seat) =>
                  isChoosing(view, seat) ? [seat] : [],
              )
            : view.activeSeat === null
              ? []
              : [view.activeSeat];

    return seats.map((seat) => `seat-${seat}` as const);
}
