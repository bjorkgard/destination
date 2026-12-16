import { useSyncExternalStore } from 'react';
import { browserStorage, isGuideOffered, markGuideOffered } from '@/lib/guide';

const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
    listeners.add(callback);

    return () => listeners.delete(callback);
}

/** Whether the guide has been offered in this browser. The server knows nothing of it, so it renders no offer. */
export function useIsGuideOffered(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => isGuideOffered(browserStorage()),
        () => true,
    );
}

/** After an answer to the offer, at the end of the guide and when a game starts or is joined. */
export function rememberGuideOffered(): void {
    markGuideOffered(browserStorage());
    listeners.forEach((listener) => listener());
}
