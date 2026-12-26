import { badgePlace, claimedRoutes, findRoute, newRouteIds } from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import type { GameData, GameMap } from '@/types/game';
import { DETAIL_SCALE, PARALLEL_SHIFT, pixelOf } from './board-view';
import type { Picture } from './board-view';
import type { TableMoment } from './table-moment';

/** From the edge of the picture to the middle of the marker: 8 px and half of its 24 px. */
const EDGE = 20;

/** The buttons in the top left corner lie this far from the edge, are this large, and stand this far apart, in pixels. */
const BUTTON_GAP = 8;
const BUTTON = 44;

/** Half of the place that "Show move" may take at the bottom, also with larger text, in pixels. */
const SHOW_MOVE = 110;

/** From an edge to the middle of a marker that stands past the buttons there. */
const PAST_BUTTONS = BUTTON_GAP + BUTTON + EDGE;

/** The middle of the marker in the picture, in pixels, and the way its arrow points, in degrees clockwise from the right. */
export type OffView = Point & { routeId: string; seat: number; angle: number };

type Knowledge = Pick<TableMoment, 'slip' | 'message'> & {
    game: GameData;
    map: GameMap;
    picture: Picture;
};

/** A route is in the picture when its owner's marker is, as that is what tells who claimed it. */
function markerPixel(
    routeId: string,
    { map, picture }: Pick<Knowledge, 'map' | 'picture'>,
): Point & { isInside: boolean } {
    const { x, y } = pixelOf(
        badgePlace(
            {
                route: findRoute(map, routeId),
                map,
                parallelShift: PARALLEL_SHIFT,
            },
            false,
        ),
        picture,
    );
    const { width, height } = picture.view;

    return { x, y, isInside: x >= 0 && x <= width && y >= 0 && y <= height };
}

/** Where to mark the newest claim of another player when it lies outside the picture. Null while a slip or a message shows. */
export function claimOffView(knowledge: Knowledge): OffView | null {
    const { game, picture, slip, message } = knowledge;
    const { view, scale } = picture;
    const routeId = newRouteIds(game).at(-1);

    if (
        routeId === undefined ||
        slip !== null ||
        message !== null ||
        scale < DETAIL_SCALE
    ) {
        return null;
    }

    const { x, y, isInside } = markerPixel(routeId, knowledge);

    if (isInside) {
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

/** What the person knows of the newest claim of another player. */
export type ClaimWatch = {
    /** It has been in the picture, or the person asked to see it. */
    seenId: string | null;
    offView: OffView | null;
};

/** Follows the newest claim. One that has been seen is not marked again, also when the board has moved away from it. */
export function watchClaims(
    { seenId }: ClaimWatch,
    knowledge: Knowledge,
): ClaimWatch {
    const routeId = newRouteIds(knowledge.game).at(-1);

    // The route may lie under the slip then.
    if (
        routeId === undefined ||
        routeId === seenId ||
        knowledge.slip !== null ||
        knowledge.message !== null
    ) {
        return { seenId, offView: null };
    }

    return markerPixel(routeId, knowledge).isInside
        ? { seenId: routeId, offView: null }
        : { seenId, offView: claimOffView(knowledge) };
}

/** Moves the marker inwards, past the buttons in the corner and "Show move", which would lie over it. */
export function besideButtons(
    { x, y }: Point,
    { width, height }: Size,
    buttonCount: number,
    inset = 0,
): Point {
    const isUnderCorner =
        x < inset + buttonCount * (BUTTON + BUTTON_GAP) + EDGE &&
        y < inset + PAST_BUTTONS;
    const isUnderShowMove =
        Math.abs(x - width / 2) < SHOW_MOVE && y > height - PAST_BUTTONS;

    return {
        x,
        y: isUnderCorner
            ? inset + PAST_BUTTONS
            : isUnderShowMove
              ? height - PAST_BUTTONS
              : y,
    };
}
