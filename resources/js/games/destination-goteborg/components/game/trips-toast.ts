import type { CSSProperties } from 'react';
import { toast } from 'sonner';
import type { GameData, GameMap } from '@/types/game';
import { completedTripsText } from '../../lib/table-effects';
import { isWideLayout } from '../../lib/table-layout';
import type { TableLayout } from '../../lib/table-layout';

/** The room between the toast and what is around it, in pixels. */
const MARGIN = 8;

const MAX_WIDTH = 356;

/** The buttons at the top of the board, with room above and under them. They grow with the text. */
const BUTTONS = '3.75rem';

/** Room for three trips. With very large text the board can lie under the edge of the window. */
const IN_SIGHT = '100dvh - 150px';

/** With the result it lies low and wide under the first place, also on a phone on its side. */
const UNDER_RESULT: CSSProperties = {
    position: 'fixed',
    bottom: MARGIN,
    left: MARGIN,
    right: MARGIN,
    width: 'fit-content',
    marginInline: 'auto',
    padding: '8px 12px',
};

/** Tells which of your trips were completed. The toast never takes a press, since it can lie over something that does. */
export function tellCompletedTrips(
    page: Element,
    game: GameData,
    map: GameMap,
    tripIds: string[],
    layout: TableLayout,
): void {
    const text = completedTripsText(game, map, tripIds);
    const isOver = game.results !== null;
    const place = isOver
        ? UNDER_RESULT
        : isWideLayout(layout)
          ? null
          : placeOnBoard(page);

    toast(isOver ? text.replaceAll('\n', ' · ') : text, {
        className: 'whitespace-pre-line',
        // From below, so that also on its way in it is not over the seats.
        position: place === null ? undefined : 'bottom-left',
        style: { pointerEvents: 'none', ...place },
    });
}

/** Over the board, under its buttons. Everything else on a small table is needed at once. */
function placeOnBoard(page: Element): CSSProperties {
    const { left, top, width } = page
        .querySelector('[data-board]')!
        .getBoundingClientRect();
    const ownWidth = Math.min(MAX_WIDTH, width - 2 * MARGIN);

    return {
        position: 'fixed',
        top: `min(${top}px + ${BUTTONS}, ${IN_SIGHT})`,
        bottom: 'auto',
        left: left + (width - ownWidth) / 2,
        width: ownWidth,
    };
}
