import { STATION_RADIUS, badgePlace, fitScale } from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import type { GameMap } from '@/types/game';
import { isWideLayout } from './table-layout';
import type { TableLayout } from './table-layout';

/** The map in board units. Stations stand in these with and without the frame. */
const MAP: Size = { width: 1200, height: 800 };

/** How wide the printed frame is on each side of the map, in board units. */
export const FRAME = 28;

/**
 * What the board has round the map, in board units: the printed frame on each side, and a strip of land on the right,
 * inside the frame. The top left corner of the map is the same place on every board.
 */
export type Edge = { frame: number; strip: number };

/** The three boards. Always these objects, so that two answers can be compared. */
export const NO_EDGE: Edge = { frame: 0, strip: 0 };
export const FRAME_EDGE: Edge = { frame: FRAME, strip: 0 };
export const STRIP_EDGE: Edge = { frame: FRAME, strip: 75 };

/** Under this scale the board is an overview, without names and types. */
export const DETAIL_SCALE = 0.75;

/** How far each of two parallel routes stands from the line between its stations, in board units. The same at every scale. */
export const PARALLEL_SHIFT = 10;

/** The owner's marker in the detail view, in board units. */
const MARKER = 20;

/** The marker in the overview, where it keeps its size at every scale, in pixels. */
const OVERVIEW_MARKER = 24;
const SMALL_MARKER = 16;

/** Under this scale all markers are small. */
const SMALL_MARKER_SCALE = 0.5;

/** The top left corner of the printed sign, in board units. The picture leaves this place free: "the sign" in resources/art/destination-goteborg/board.py. */
export const SIGN: Point = { x: 14, y: 78 };

/** The board buttons in the top left corner lie this far from the edge and from each other, and are this large, in pixels. */
export const BUTTON_GAP = 8;
export const BUTTON = 44;

/** Two zoom steps that are closer than this count as one. */
export const SCALE_STEP = 0.05;

/** The widest scrollbar that a browser takes from the board, in pixels. */
export const SCROLLBAR = 15;

/** The part of the board that shows. Scroll and view are in pixels. */
export type Picture = {
    scroll: Point;
    view: Size;
    scale: number;
    edge: Edge;
};

/** The map, its strip and its frame, in board units. */
export function shownSize({ frame, strip }: Edge): Size {
    return {
        width: MAP.width + strip + 2 * frame,
        height: MAP.height + 2 * frame,
    };
}

/**
 * The scales that show the whole board and its full width, and if the wide view shows the whole board too.
 * That choice reads only the outer size: the inner one is without the scrollbar, and the choice decides if there is one.
 */
export function fittingScales(
    outer: Size,
    inner: Size,
    edge: Edge,
): { whole: number; wide: number; isWholeWide: boolean } {
    const shown = shownSize(edge);
    const fullWidth = outer.width / shown.width;
    const whole = Math.min(fullWidth, outer.height / shown.height);
    const isWholeWide =
        whole === fullWidth ||
        (whole >= DETAIL_SCALE && whole > fullWidth - SCALE_STEP);

    return {
        whole,
        wide: isWholeWide ? whole : inner.width / shown.width,
        isWholeWide,
    };
}

/** The room for the full width. With the seats beside the board, the place of a scrollbar stays free where that lies over the page too. */
export function besideScrollbar(
    inner: Size,
    outerWidth: number,
    layout: TableLayout,
): Size {
    return layout === 'column'
        ? { ...inner, width: Math.min(inner.width, outerWidth - SCROLLBAR) }
        : inner;
}

/** The whole board and its full width by name, so that they follow the window. */
export type Zoom = 'whole' | 'wide' | number;

/** A number that fits the width without a scrollbar also fits beside one: the scrollbar alone makes no board too wide. */
export function scaleOf(
    zoom: Zoom,
    { whole, wide }: { whole: number; wide: number },
    outerWidth: number,
    edge: Edge,
): number {
    if (typeof zoom === 'string') {
        return zoom === 'whole' ? whole : wide;
    }

    return shownSize(edge).width * zoom <= outerWidth
        ? Math.min(zoom, wide)
        : zoom;
}

/** What the zoom buttons step through, from the smallest scale. */
export function zoomSteps({
    whole,
    wide,
}: {
    whole: number;
    wide: number;
}): { zoom: Zoom; scale: number }[] {
    const steps: { zoom: Zoom; scale: number }[] = [
        { zoom: 'whole', scale: whole },
        // One view when they are the same, and the whole board is its name.
        ...(wide === whole ? [] : [{ zoom: 'wide' as const, scale: wide }]),
        { zoom: 1, scale: 1 },
        { zoom: 1.5, scale: 1.5 },
    ];

    return steps.sort((a, b) => a.scale - b.scale);
}

/** How far the board is scrolled, and the size of the window on it without the scrollbars and what is kept free for one. */
export function seenPart(
    element: Element,
    gutter = 0,
): Pick<Picture, 'scroll' | 'view'> {
    return {
        scroll: { x: element.scrollLeft, y: element.scrollTop },
        view: {
            width: element.clientWidth - gutter,
            height: element.clientHeight,
        },
    };
}

/** What the player sees first: the detail view if the full width gives it, also beside a scrollbar, and else the whole board. Where the cards lie on the board, all of it shows. */
export function firstView(
    { width }: Size,
    edge: Edge,
    layout: TableLayout,
): 'wide' | 'whole' {
    return layout !== 'board' &&
        isWideLayout(layout) &&
        width - SCROLLBAR >= DETAIL_SCALE * shownSize(edge).width
        ? 'wide'
        : 'whole';
}

/** The scale that shows a picked route in the detail view: the one there is, or 1 from the overview, and less for a long route. */
export function routeScale(ends: Point[], scale: number, view: Size): number {
    return fitScale(ends, scale < DETAIL_SCALE ? 1 : scale, DETAIL_SCALE, view);
}

/** Where a place on the map is in the picture, in pixels. A side of the board that is smaller than the picture lies in its middle. */
export function pixelOf(
    place: Point,
    { scroll, view, scale, edge }: Picture,
): Point {
    const shown = shownSize(edge);

    return {
        x:
            (place.x + edge.frame) * scale -
            scroll.x +
            Math.max(0, view.width - shown.width * scale) / 2,
        y:
            (place.y + edge.frame) * scale -
            scroll.y +
            Math.max(0, view.height - shown.height * scale) / 2,
    };
}

/**
 * How far the board buttons stand from the edge of the window beside their usual gap, in pixels. The printed frame has
 * the score track, so while the full width shows they stand on the map, wherever the board stands in its window and
 * however far it is scrolled down.
 */
export function buttonInset(view: Size, scale: number, edge: Edge): Point {
    // Half a pixel, because the scale that fits is rounded.
    const isFullWidth = shownSize(edge).width * scale <= view.width + 0.5;

    // The corner of the map in the window.
    return isFullWidth && edge.frame > 0
        ? pixelOf({ x: 0, y: 0 }, { scroll: { x: 0, y: 0 }, view, scale, edge })
        : { x: 0, y: 0 };
}

/**
 * Whether the board buttons leave the sign free while the board is scrolled to its top. It counts every button of the
 * layout, also those that are away for a slip, so that the sign does not come and go with them.
 */
export function isSignClear(
    /** The part of the window on the map that no slip lies over. */
    view: Size,
    scale: number,
    edge: Edge,
    buttonCount: number,
    /** How far the buttons stand from the edge beside their usual gap, in pixels. */
    inset: Point,
): boolean {
    const { x, y } = pixelOf(SIGN, {
        scroll: { x: 0, y: 0 },
        view,
        scale,
        edge,
    });

    return (
        x >= inset.x + buttonCount * (BUTTON + BUTTON_GAP) ||
        y >= inset.y + BUTTON_GAP + BUTTON
    );
}

/** Whether all of these stations show whole. */
export function isInPicture(stations: Point[], picture: Picture): boolean {
    const radius = STATION_RADIUS * picture.scale;

    return stations.every((station) => {
        const { x, y } = pixelOf(station, picture);

        return (
            x >= radius &&
            x <= picture.view.width - radius &&
            y >= radius &&
            y <= picture.view.height - radius
        );
    });
}

/** The place on the map of a pixel, counted from the corner of what is shown. On the frame it lies outside the map. */
export function pointAt(pixel: Point, scale: number, edge: Edge): Point {
    return { x: pixel.x / scale - edge.frame, y: pixel.y / scale - edge.frame };
}

/** How far to scroll so that a place on the map is in the middle of the window on it. */
export function scrollTo(
    centre: Point,
    view: Size,
    scale: number,
    edge: Edge,
): { left: number; top: number } {
    return {
        left: (centre.x + edge.frame) * scale - view.width / 2,
        top: (centre.y + edge.frame) * scale - view.height / 2,
    };
}

/** The place on the map in the middle of the window on it. A side that shows whole has its own middle there. */
export function centreOf(
    scroll: Point,
    view: Size,
    scale: number,
    edge: Edge,
): Point {
    const shown = shownSize(edge);
    const middle = (from: number, visible: number, total: number) =>
        total <= visible ? total / 2 : from + visible / 2;

    return pointAt(
        {
            x: middle(scroll.x, view.width, shown.width * scale),
            y: middle(scroll.y, view.height, shown.height * scale),
        },
        scale,
        edge,
    );
}

/**
 * How large the marker of each claimed route is, in board units. In the overview one that touches a station or another
 * marker is small. A route has none when its small one still touches a station, or one earlier in the order of the map.
 */
export function markerSizes(
    map: GameMap,
    owners: Map<string, number>,
    scale: number,
): Map<string, number> {
    const isOverview = scale < DETAIL_SCALE;
    const small = SMALL_MARKER / scale;
    const startSize = !isOverview
        ? MARKER
        : scale < SMALL_MARKER_SCALE
          ? small
          : OVERVIEW_MARKER / scale;
    const markers = map.routes
        .filter(({ id }) => owners.has(id))
        .map((route) => ({
            id: route.id,
            size: startSize,
            ...badgePlace(
                { route, map, parallelShift: PARALLEL_SHIFT },
                isOverview,
            ),
        }));

    type Marker = (typeof markers)[number];

    const touches = (one: Marker, { x, y }: Point, radius: number) =>
        Math.hypot(one.x - x, one.y - y) < one.size / 2 + radius;
    const touchesStation = (one: Marker) =>
        map.stations.some((station) => touches(one, station, STATION_RADIUS));
    const touchesOneOf = (one: Marker, others: Marker[]) =>
        others.some(
            (other) =>
                other.id !== one.id && touches(one, other, other.size / 2),
        );

    const shown = !isOverview
        ? markers
        : markers
              .map((one) =>
                  touchesStation(one) || touchesOneOf(one, markers)
                      ? { ...one, size: small }
                      : one,
              )
              .filter((one) => !touchesStation(one))
              .reduce<Marker[]>(
                  (kept, one) =>
                      touchesOneOf(one, kept) ? kept : [...kept, one],
                  [],
              );

    return new Map(shown.map(({ id, size }) => [id, size]));
}

type Edges = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/** How much of the board a slip lies over, from the board's bottom edge, in pixels. Nothing for a slip beside it. */
export function coveredHeight(board: Edges, slip: Edges): number {
    const isBeside = slip.left >= board.right || slip.right <= board.left;

    return isBeside ? 0 : Math.max(0, board.bottom - slip.top);
}
