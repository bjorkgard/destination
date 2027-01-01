import { FRAME_EDGE, NO_EDGE, STRIP_EDGE } from './board-view';
import type { Edge } from './board-view';

/**
 * How the match page lies in the window. Sections 3 to 5 of the game's table-design.md. `board` has room for the cards on
 * the board, and it and `column` have the seats beside the board.
 */
export type TableLayout =
    | 'board'
    | 'column'
    | 'wide'
    | 'wide-low'
    | 'tablet'
    | 'tablet-low'
    | 'side'
    | 'phone';

/** Whether a side of the window is at least so many pixels, and so many rem of the text size of the browser on top. */
type IsAtLeast = (
    side: 'width' | 'height',
    pixels: number,
    rem?: number,
) => boolean;

/** The layout of a window. The table-* variants in app.css have the same limits, so that the places and the parts agree. */
export function tableLayout(isAtLeast: IsAtLeast): TableLayout {
    if (!isAtLeast('height', 560)) {
        return isAtLeast('width', 560) ? 'side' : 'phone';
    }

    if (isAtLeast('width', 999, 22.5) && isAtLeast('height', 642, 10.75)) {
        return 'board';
    }

    if (isAtLeast('width', 1024)) {
        // The second one is for larger text, where the seats take three rows and the notes on the taxis more lines.
        if (isAtLeast('height', 548, 10.75) && isAtLeast('height', 240, 30)) {
            return 'column';
        }

        return isAtLeast('height', 662) ? 'wide' : 'wide-low';
    }

    if (isAtLeast('width', 640)) {
        return isAtLeast('height', 834) ? 'tablet' : 'tablet-low';
    }

    return 'phone';
}

/** Which board a window with this layout has. Every part takes the answer from here. */
export function edgeOf(layout: TableLayout, isAtLeast: IsAtLeast): Edge {
    if (layout === 'board') {
        return STRIP_EDGE;
    }

    return isWideLayout(layout) && isAtLeast('width', 1435)
        ? FRAME_EDGE
        : NO_EDGE;
}

/** The board has all its buttons, and the slip lies beside it. */
export function isWideLayout(layout: TableLayout): boolean {
    return (
        layout === 'board' ||
        layout === 'column' ||
        layout === 'wide' ||
        layout === 'wide-low'
    );
}

/** The piles have cards with a picture, and offered trips lie there as tickets if they have room. */
export function isFullLayout(layout: TableLayout): boolean {
    return layout === 'column' || layout === 'wide' || layout === 'tablet';
}

/** Whether three tickets and the slip fit in the right column, for the layouts that ask in needsTripRows. In `wide-low` whether the rows and their text do. */
export function hasTicketRoom(
    layout: TableLayout,
    isAtLeast: IsAtLeast,
): boolean {
    // 662 px with the usual text, the lowest window of `wide`. With 18 px or more it is above the highest one.
    if (layout === 'wide') {
        return isAtLeast('height', -298, 60);
    }

    // 560 px with the usual text, the lowest window of `wide-low`. With 17 px or more it is above the highest one.
    if (layout === 'wide-low') {
        return isAtLeast('height', -1072, 102);
    }

    return isAtLeast('height', 0, layout === 'board' ? 60 : 45);
}

/** Offered trips are rows on the slip. In a wide layout the tickets share a column with the slip, which has no room for a message too. */
export function needsTripRows(
    layout: TableLayout,
    hasMessage: boolean,
    hasRoom: boolean,
): boolean {
    const areTickets =
        layout === 'board' || layout === 'column' || layout === 'wide'
            ? hasRoom
            : isFullLayout(layout);

    return !areTickets || (hasMessage && isWideLayout(layout));
}

/** "Routes" is a button on the board, and not beside it. The guide and offered trips take its place in the column of `board`. */
export function hasRoutesOnBoard(
    layout: TableLayout,
    hasGuideOrOffer: boolean,
): boolean {
    return layout === 'board'
        ? hasGuideOrOffer
        : layout !== 'column' && layout !== 'wide';
}

/** Small cards in the hand, and little of the board left while trips are chosen. */
export function isSmallLayout(layout: TableLayout): boolean {
    return layout === 'tablet-low' || layout === 'side' || layout === 'phone';
}
