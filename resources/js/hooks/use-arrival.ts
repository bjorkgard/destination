import { router } from '@inertiajs/react';
import { useEffect, useEffectEvent } from 'react';

let hasVisited = false;

/** Call it once when the app starts, before the first visit. */
export function trackVisits() {
    router.on('start', () => {
        hasVisited = true;
    });
}

/**
 * Runs when a page appears through a visit inside the app, which drops the focus. After a normal page load the browser's
 * own behaviour counts.
 */
export function useArrival(handleArrival: () => void) {
    const arrive = useEffectEvent(handleArrival);

    useEffect(() => {
        if (hasVisited) {
            arrive();
        }
    }, []);
}
