import { useLayoutEffect, useState } from 'react';
import { coveredHeight } from '../../lib/board-view';

/** How much of the board the paper lies over, in pixels. It follows both as they change size. */
export function useCoveredHeight(paper: HTMLElement | null): number {
    const [height, setHeight] = useState(0);

    useLayoutEffect(() => {
        const board = document.querySelector('[data-board]');

        if (paper === null || board === null) {
            return;
        }

        const sizes = new ResizeObserver(() =>
            setHeight(
                coveredHeight(
                    board.getBoundingClientRect(),
                    paper.getBoundingClientRect(),
                ),
            ),
        );

        sizes.observe(paper);
        sizes.observe(board);

        return () => {
            sizes.disconnect();
            setHeight(0);
        };
    }, [paper]);

    return height;
}
