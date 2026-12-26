import type { LampPlace } from '@/components/table/lamp';

/** From this many seconds on, the time takes the lamp from a player who has picked nothing. */
export const LAST_SECONDS = 10;

/** Where the lamp is to stand. The target is the name of an object on the table, in its data-lamp. */
export type LampAim<Target extends string = string> = {
    target: Target;
    pool: LampPlace['pool'];
    /** Something is picked, so the lamp has come down. */
    isDown: boolean;
};

/** What the lamp needs to know about a game, without naming one. Provisional until a second game uses it. */
export type LampState<Target extends string> = {
    /** Something is wrong: the message, or the control that solves it. Also a move that ended without an answer. */
    problem: Target | null;
    /** What this player decides about: the hand, the piles, the trips. Kept until the server has answered. */
    deciding: Target | null;
    /** The choice that is not yet confirmed. Kept until the server has answered. */
    picked: Target | null;
    /** What just happened. */
    lastEvent: Target | null;
    /** What lights the whole table for a moment: something that concerns everyone. */
    moment: Target | null;
    /** The seats that the table waits for. */
    actingSeats: Target[];
    /** A move is sent and the server has not answered. */
    isMovePending: boolean;
    isOver: boolean;
    /** Null without a deadline. */
    secondsLeft: number | null;
    names: { status: Target; clock: Target; result: Target };
};

/**
 * What the lamp shows now, by the order in section 3 of the design language. Null is no lamp, as while loading.
 *
 * While `isDown` the caller marks each object as part of the choice or not. The picked object, the cards that pay, the
 * control that confirms, the seats and all text on the ground stay clear. Everything else on the table is shaded.
 */
export function lampTarget<Target extends string>({
    problem,
    deciding,
    picked,
    lastEvent,
    moment,
    actingSeats,
    isMovePending,
    isOver,
    secondsLeft,
    names,
}: LampState<Target>): LampAim<Target> | null {
    const on = (target: Target, pool: LampPlace['pool'] = 'object') => ({
        target,
        pool,
        isDown: picked !== null,
    });

    if (problem !== null) {
        return on(problem);
    }

    if (picked !== null) {
        return on(picked);
    }

    if (
        deciding !== null &&
        !isMovePending &&
        secondsLeft !== null &&
        secondsLeft <= LAST_SECONDS
    ) {
        return on(names.clock);
    }

    if (moment !== null) {
        return on(moment, 'page');
    }

    if (deciding !== null) {
        return on(deciding, 'area');
    }

    if (actingSeats.length > 0) {
        return on(actingSeats.length === 1 ? actingSeats[0] : names.status);
    }

    if (isOver) {
        return on(names.result, 'page');
    }

    return lastEvent === null ? null : on(lastEvent);
}
