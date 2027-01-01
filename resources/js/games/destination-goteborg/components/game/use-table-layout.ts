import { useSyncExternalStore } from 'react';
import { NO_EDGE } from '../../lib/board-view';
import type { Edge } from '../../lib/board-view';
import { edgeOf, hasTicketRoom, tableLayout } from '../../lib/table-layout';
import type { TableLayout } from '../../lib/table-layout';

function subscribe(callback: () => void) {
    // A new text size of the browser is no resize, and Chrome sends no change of a media query for it. A length in rem follows it.
    const rem = document.createElement('div');
    const observer = new ResizeObserver(callback);

    rem.style.cssText = 'position: fixed; top: 0; width: 1rem';
    document.body.append(rem);
    observer.observe(rem);
    window.addEventListener('resize', callback);

    return () => {
        window.removeEventListener('resize', callback);
        observer.disconnect();
        rem.remove();
    };
}

/** Asks the media queries and not the window, whose own size can follow a pinch. They also know the text size of the browser. */
function isAtLeast(side: 'width' | 'height', pixels: number, rem = 0): boolean {
    return window.matchMedia(`(min-${side}: calc(${pixels}px + ${rem}rem))`)
        .matches;
}

function layoutNow(): TableLayout {
    return tableLayout(isAtLeast);
}

function edgeNow(): Edge {
    return edgeOf(layoutNow(), isAtLeast);
}

/** The layout of the match page in this window. Only for what differs in kind: the places come from CSS. */
export function useTableLayout(): TableLayout {
    return useSyncExternalStore(subscribe, layoutNow, () => 'phone');
}

/** Whether offered trips have room as tickets under the seats in the right column. */
export function useHasTicketRoom(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => hasTicketRoom(layoutNow(), isAtLeast),
        () => false,
    );
}

/** Which board this window has: without a frame, with it, or with the frame and the strip. */
export function useBoardEdge(): Edge {
    return useSyncExternalStore(subscribe, edgeNow, () => NO_EDGE);
}
