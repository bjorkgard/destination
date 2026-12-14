import { useSyncExternalStore } from 'react';

/** The same limit as the lg: variant, so that the order of the content follows the layout. */
const mql =
    typeof window === 'undefined'
        ? undefined
        : window.matchMedia('(min-width: 64rem)');

function subscribe(callback: () => void) {
    mql?.addEventListener('change', callback);

    return () => mql?.removeEventListener('change', callback);
}

export function useIsDesktop(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => mql?.matches ?? false,
        () => false,
    );
}
