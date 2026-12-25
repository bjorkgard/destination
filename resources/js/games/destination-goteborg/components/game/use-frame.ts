import { useSyncExternalStore } from 'react';
import { FRAME } from '../../lib/board-view';

/** From this width the board has its printed frame, unless the window is so low that the table lies as on a phone. Section 3 of the game's table-design.md. */
const mql =
    typeof window === 'undefined'
        ? undefined
        : window.matchMedia('(min-width: 1435px) and (min-height: 560px)');

function subscribe(callback: () => void) {
    mql?.addEventListener('change', callback);

    return () => mql?.removeEventListener('change', callback);
}

/** How wide the frame of the board is in this window, in board units. */
export function useFrame(): number {
    return useSyncExternalStore(
        subscribe,
        () => (mql?.matches ? FRAME : 0),
        () => 0,
    );
}
