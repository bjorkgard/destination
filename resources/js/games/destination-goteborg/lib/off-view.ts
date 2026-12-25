import { badgePlace, claimedRoutes, findRoute, newRouteIds } from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import type { GameData, GameMap } from '@/types/game';
import { DETAIL_SCALE, PARALLEL_SHIFT, shownSize } from './board-view';
import type { TableMoment } from './table-moment';

/** From the edge of the picture to the middle of the marker: 8 px and half of its 24 px. */
const EDGE = 20;

/** The part of the board that shows. Scroll and view are in pixels. */
export type Picture = {
    scroll: Point;
    view: Size;
    scale: number;
    frame: number;
};

/** The middle of the marker in the picture, in pixels, and the way its arrow points, in degrees clockwise from the right. */
export type OffView = Point & { routeId: string; seat: number; angle: number };

/**
 * Where to mark the newest claim of another player when it lies outside the picture. A route is in the picture when its
 * owner's marker is, as that is what tells who claimed it. Null while a slip or a message shows.
 */
export function claimOffView({
    game,
    map,
    picture: { scroll, view, scale, frame },
    slip,
    message,
}: Pick<TableMoment, 'slip' | 'message'> & {
    game: GameData;
    map: GameMap;
    picture: Picture;
}): OffView | null {
    const routeId = newRouteIds(game).at(-1);

    if (
        routeId === undefined ||
        slip !== null ||
        message !== null ||
        scale < DETAIL_SCALE
    ) {
        return null;
    }

    const marker = badgePlace(
        { route: findRoute(map, routeId), map, parallelShift: PARALLEL_SHIFT },
        false,
    );
    const shown = shownSize(frame);
    // A side that is smaller than the picture lies in its middle.
    const inPicture = (
        place: number,
        from: number,
        visible: number,
        total: number,
    ) =>
        (place + frame) * scale -
        from +
        Math.max(0, visible - total * scale) / 2;
    const x = inPicture(marker.x, scroll.x, view.width, shown.width);
    const y = inPicture(marker.y, scroll.y, view.height, shown.height);

    if (x >= 0 && x <= view.width && y >= 0 && y <= view.height) {
        return null;
    }

    const inside = (place: number, visible: number) =>
        Math.min(Math.max(place, EDGE), visible - EDGE);
    const at = { x: inside(x, view.width), y: inside(y, view.height) };

    return {
        routeId,
        seat: claimedRoutes(game).get(routeId)!,
        ...at,
        angle: (Math.atan2(y - at.y, x - at.x) * 180) / Math.PI,
    };
}
