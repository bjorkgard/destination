/** How the match page lies in the window. Sections 3 to 5 of the game's table-design.md. */
export type TableLayout =
    | 'wide'
    | 'wide-low'
    | 'tablet'
    | 'tablet-low'
    | 'side'
    | 'phone';

/**
 * The layout of a window, told by whether a side of it is at least so many pixels. The table-* variants in app.css have
 * the same limits, so that the places and the parts agree.
 */
export function tableLayout(
    isAtLeast: (side: 'width' | 'height', pixels: number) => boolean,
): TableLayout {
    if (!isAtLeast('height', 560)) {
        return isAtLeast('width', 560) ? 'side' : 'phone';
    }

    if (isAtLeast('width', 1024)) {
        return isAtLeast('height', 662) ? 'wide' : 'wide-low';
    }

    if (isAtLeast('width', 640)) {
        return isAtLeast('height', 834) ? 'tablet' : 'tablet-low';
    }

    return 'phone';
}

/** The piles lie beside the board, which has all its buttons. */
export function isWideLayout(layout: TableLayout): boolean {
    return layout === 'wide' || layout === 'wide-low';
}

/** The piles have cards of full size, so offered trips lie there as tickets. */
export function isFullLayout(layout: TableLayout): boolean {
    return layout === 'wide' || layout === 'tablet';
}

/** Offered trips are rows on the slip. In a wide layout the tickets share a column with the slip, which has no room for a message too. */
export function needsTripRows(
    layout: TableLayout,
    hasMessage: boolean,
): boolean {
    return !isFullLayout(layout) || (hasMessage && isWideLayout(layout));
}

/** Places of 44 px for the piles, small cards in the hand, and little of the board left while trips are chosen. */
export function isSmallLayout(layout: TableLayout): boolean {
    return layout === 'tablet-low' || layout === 'side' || layout === 'phone';
}
