import { STATION_RADIUS, badgePlace, fitScale } from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import type { GameMap } from '@/types/game';
import { isWideLayout } from './table-layout';
import type { TableLayout } from './table-layout';

/** The map in board units. Stations stand in these with and without the frame. */
const MAP: Size = { width: 1200, height: 800 };

/** How wide the printed frame is on each side of the map, in board units. Without a frame it is 0. */
export const FRAME = 28;

/** Under this scale the board is an overview, without names and types. */
export const DETAIL_SCALE = 0.75;

/** How far each of two parallel routes stands from the line between its stations, in board units. The same at every scale. */
export const PARALLEL_SHIFT = 10;

/** The owner's marker in the detail view, in board units. */
const MARKER = 24;

/** The marker in the overview, where it keeps its size at every scale, in pixels. */
const OVERVIEW_MARKER = 24;
const SMALL_MARKER = 16;

/** Under this scale all markers are small. */
const SMALL_MARKER_SCALE = 0.5;

/** Two zoom steps that are closer than this count as one. */
export const SCALE_STEP = 0.05;

/** The widest scrollbar that a browser takes from the board, in pixels. */
const SCROLLBAR = 15;

/** The part of the board that shows. Scroll and view are in pixels. */
export type Picture = {
    scroll: Point;
    view: Size;
    scale: number;
    frame: number;
};

/** The map and its frame, in board units. */
export function shownSize(frame: number): Size {
    return { width: MAP.width + 2 * frame, height: MAP.height + 2 * frame };
}

/**
 * The scales that show the whole board and its full width, and if the wide view shows the whole board too.
 * That choice reads only the outer size: the inner one is without the scrollbar, and the choice decides if there is one.
 */
export function fittingScales(
    outer: Size,
    inner: Size,
    frame: number,
): { whole: number; wide: number; isWholeWide: boolean } {
    const shown = shownSize(frame);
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

/** How far the board is scrolled, and the size of the window on it without the scrollbars. */
export function seenPart(element: Element): Pick<Picture, 'scroll' | 'view'> {
    return {
        scroll: { x: element.scrollLeft, y: element.scrollTop },
        view: { width: element.clientWidth, height: element.clientHeight },
    };
}

/** What the player sees first: the detail view if the full width gives it, also beside a scrollbar, and else the whole board. */
export function firstView(
    { width }: Size,
    frame: number,
    layout: TableLayout,
): 'wide' | 'whole' {
    return isWideLayout(layout) &&
        width - SCROLLBAR >= DETAIL_SCALE * shownSize(frame).width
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
    { scroll, view, scale, frame }: Picture,
): Point {
    const shown = shownSize(frame);

    return {
        x:
            (place.x + frame) * scale -
            scroll.x +
            Math.max(0, view.width - shown.width * scale) / 2,
        y:
            (place.y + frame) * scale -
            scroll.y +
            Math.max(0, view.height - shown.height * scale) / 2,
    };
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
export function pointAt(pixel: Point, scale: number, frame: number): Point {
    return { x: pixel.x / scale - frame, y: pixel.y / scale - frame };
}

/** How far to scroll so that a place on the map is in the middle of the window on it. */
export function scrollTo(
    centre: Point,
    view: Size,
    scale: number,
    frame: number,
): { left: number; top: number } {
    return {
        left: (centre.x + frame) * scale - view.width / 2,
        top: (centre.y + frame) * scale - view.height / 2,
    };
}

/** The place on the map in the middle of the window on it. A side that shows whole has its own middle there. */
export function centreOf(
    scroll: Point,
    view: Size,
    scale: number,
    frame: number,
): Point {
    const shown = shownSize(frame);
    const middle = (from: number, visible: number, total: number) =>
        total <= visible ? total / 2 : from + visible / 2;

    return pointAt(
        {
            x: middle(scroll.x, view.width, shown.width * scale),
            y: middle(scroll.y, view.height, shown.height * scale),
        },
        scale,
        frame,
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
