import { useSyncExternalStore } from 'react';
import { tableLayout } from '../../lib/table-layout';
import type { TableLayout } from '../../lib/table-layout';

function subscribe(callback: () => void) {
    window.addEventListener('resize', callback);

    return () => window.removeEventListener('resize', callback);
}

/** Asks the media queries and not the window, whose own size can follow a pinch. */
function layoutNow(): TableLayout {
    return tableLayout(
        (side, pixels) =>
            window.matchMedia(`(min-${side}: ${pixels}px)`).matches,
    );
}

/** The layout of the match page in this window. Only for what differs in kind: the places come from CSS. */
export function useTableLayout(): TableLayout {
    return useSyncExternalStore(subscribe, layoutNow, () => 'phone');
}
