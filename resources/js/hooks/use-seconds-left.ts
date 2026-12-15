import { useSyncExternalStore } from 'react';
import { secondsLeft } from '@/lib/live';

/** Often enough that a second never seems to last two. */
const TICK = 250;

function tick(callback: () => void) {
    const timer = setInterval(callback, TICK);

    return () => clearInterval(timer);
}

function neverTick() {
    return () => {};
}

/**
 * Null without a deadline, and on the server. The deadline is a time of performance.now(), which stays right when the clock
 * of the computer is set.
 */
export function useSecondsLeft(deadline: number | null): number | null {
    return useSyncExternalStore(
        deadline === null ? neverTick : tick,
        () =>
            deadline === null ? null : secondsLeft(deadline, performance.now()),
        () => null,
    );
}

/** Renders only when the answer changes, not every second. */
export function useIsTimeUp(deadline: number | null): boolean {
    return useSyncExternalStore(
        deadline === null ? neverTick : tick,
        () => deadline !== null && performance.now() >= deadline,
        () => false,
    );
}
