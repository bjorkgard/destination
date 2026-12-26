import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import {
    claimedRoutes,
    findRoute,
    newRouteIds,
    routeLine,
    turnedBack,
} from '@/lib/game';
import { RAISED_BY } from '@/lib/motion';
import type { GameData, GameMap } from '@/types/game';
import { PARALLEL_SHIFT } from '../../lib/board-view';

/** A piece that is new on the board, and where it falls from. */
export type FallingPiece = { element: Element; from: Keyframe };

/**
 * Hands over the pieces of each route that was claimed since the board was last drawn. It remembers routes and not elements,
 * so nothing drops when the page opens, on a zoom, or when a route is picked. At scale 0 there is no board yet. The
 * page drops them, in one order with everything else that moves.
 */
export function usePieceDrop(
    board: RefObject<Element | null>,
    game: GameData,
    map: GameMap,
    scale: number,
    onDrop: (pieces: FallingPiece[]) => void,
): void {
    const drop = useEffectEvent(onDrop);
    const drawnIds = useRef<string[] | null>(null);

    useLayoutEffect(() => {
        if (scale === 0) {
            return;
        }

        const routeIds = routesToDrop(drawnIds.current, game);
        drawnIds.current = [...claimedRoutes(game).keys()];
        drop(fallingPieces(board.current!, routeIds, map, scale));
    }, [board, game, map, scale]);
}

/** The routes claimed since the last drawing, in the order they were claimed. Before the first drawing there is none. */
export function routesToDrop(
    drawnIds: string[] | null,
    game: GameData,
): string[] {
    if (drawnIds === null) {
        return [];
    }

    // Your own claim is not in this list, and those in it came after it.
    const others = newRouteIds(game);

    return [...claimedRoutes(game).keys()]
        .filter((id) => !drawnIds.includes(id))
        .toSorted((a, b) => others.indexOf(a) - others.indexOf(b));
}

/** The pieces fall straight down on the screen, whatever way their route runs. */
export function fallingPieces(
    board: Element,
    routeIds: string[],
    map: GameMap,
    scale: number,
): FallingPiece[] {
    return routeIds.flatMap((id) => {
        const { angle } = routeLine(findRoute(map, id), map, PARALLEL_SHIFT);
        const { x, y } = turnedBack({ x: 0, y: -RAISED_BY / scale }, angle);
        const from = { translate: `${x}px ${y}px`, opacity: 0 };

        return Array.from(
            board.querySelectorAll(`[data-route="${id}"] [data-piece]`),
            (element) => ({ element, from }),
        );
    });
}
