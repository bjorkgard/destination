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
