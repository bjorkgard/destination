import type {
    EventData,
    LinkKind,
    MatchEvent,
    SheetCell,
    WorldMap,
} from '../types';
import {
    BOARD,
    CLOSE_SCALE,
    endOfLine,
    linkBetween,
    straightLink,
} from './map-view';
import type { Box, Point } from './map-view';

type Moved = EventData['pawn_moved'];

export type Vehicle = 'plane' | 'boat' | 'helicopter';

/** What shows on the map that a pawn travels. Over land it steps by itself. */
export type Carrier = Vehicle | 'pawn';

/** A kind of move that is new to the game does not compile until it has its vehicle here. */
const CARRIERS: Record<
    Moved['kind'],
    Vehicle | Readonly<Record<LinkKind, Carrier>>
> = {
    'drive-or-ferry': { land: 'pawn', sea: 'boat' },
    'direct-flight': 'plane',
    'charter-flight': 'plane',
    'shuttle-flight': 'plane',
    'station-flight': 'plane',
    'to-pawn': 'helicopter',
    airlift: 'helicopter',
};

/** A place on the way, in board units. */
export type TripPoint = Point & {
    /** How high over the map. Its shadow stays on it. */
    lift: number;
    /** Where it heads over the picture, in degrees clockwise from the right. It can pass a whole turn. */
    angle: number;
    opacity: number;
};

export type Trip = {
    /** Its place among all trips that were made at once. */
    id: number;
    seat: number;
    carrier: Carrier;
    /** One line, or two when it goes over the edge of the map. */
    lines: TripPoint[][];
    /** Which of the eight pictures of a vehicle it needs. Each is turned 45 degrees more than the one before. */
    headings: number[];
};

/** How many of its last trips each pawn shows. */
const SHOWN = 2;

/** How many parts a line has. Even, so that one point is the middle. */
const PARTS = 24;

/** How high a plane rises, as a share of the distance. */
const ARC = 0.22;
/** The shares of that arc to try, the highest first, when the map ends over it. */
const ARC_SHARES = Array.from({ length: 21 }, (_, index) => 1 - index / 20);

/** How long a vehicle is, in units of the sheet. */
const LENGTH = 40;

/** Between two pictures of a vehicle, in degrees. */
export const EIGHTH = 45;

/** Pixels for each unit of the sheet: a vehicle is 40 px long, and 28 px where the cities have numbers. */
export function sizeOf(scale: number): number {
    return scale < CLOSE_SCALE ? 0.7 : 1;
}

/** Null for a kind that this page does not know, as after a deploy. */
export function carrierOf({
    kind,
    link,
}: Pick<Moved, 'kind' | 'link'>): Carrier | null {
    if (!Object.hasOwn(CARRIERS, kind)) {
        return null;
    }

    const carrier = CARRIERS[kind];

    return typeof carrier === 'string'
        ? carrier
        : link !== null && Object.hasOwn(carrier, link)
          ? carrier[link]
          : null;
}

/**
 * How the pawns travelled in these events: the last trips of each seat in order, without what was taken back. What goes
 * between the same two cities at once goes beside each other.
 */
export function tripsOf(
    events: MatchEvent[],
    map: WorldMap,
    scale: number,
): Trip[] {
    const moves = withoutTakenBack(events).flatMap((event) =>
        event.type === 'pawn_moved' || event.type === 'pawn_moved_by_other'
            ? [event.data]
            : [],
    );
    const seats = [...new Set(moves.map(({ seat }) => seat))].map((seat) => {
        const own = moves.filter((move) => move.seat === seat);

        // After one that is not known the pawn is somewhere else.
        return own
            .slice(own.findLastIndex((move) => carrierOf(move) === null) + 1)
            .slice(-SHOWN);
    });

    return seats
        .flatMap((own, index) =>
            own.map((move) => {
                const others = seats
                    .slice(0, index)
                    .filter((earlier) =>
                        earlier.some((other) => pairOf(other) === pairOf(move)),
                    );

                return tripOf(move, others.length, map, scale);
            }),
        )
        .map((trip, id) => ({ id, ...trip }));
}

const pairOf = ({ from, to }: Moved) => [from, to].toSorted().join(' ');

/** The rule of TakenActions.php: taking back removes the last event that used an action, or the end of the actions. */
function withoutTakenBack(events: MatchEvent[]): MatchEvent[] {
    const steps: MatchEvent[] = [];
    const takenBack: (MatchEvent | undefined)[] = [];

    events.forEach((event, index) => {
        if (event.type === 'action_taken_back') {
            takenBack.push(steps.pop());
        } else if (usedAction(event, events[index - 1])) {
            steps.push(event);
        }
    });

    return events.filter((event) => !takenBack.includes(event));
}

function usedAction(
    event: MatchEvent,
    before: MatchEvent | undefined,
): boolean {
    switch (event.type) {
        case 'pawn_moved':
        case 'pawn_moved_by_other':
            return event.data.kind !== 'airlift';
        case 'station_built':
            return !(
                before?.type === 'event_played' &&
                before.data.event === 'government-grant'
            );
        case 'fever_treated':
        case 'card_shared':
        case 'cure_found':
        case 'event_stored':
        case 'passed':
            return true;
        default:
            return false;
    }
}

function tripOf(
    move: Moved,
    place: number,
    map: WorldMap,
    scale: number,
): Omit<Trip, 'id'> {
    const carrier = carrierOf(move)!;
    const length = (LENGTH * sizeOf(scale)) / scale;
    const isOnLink = carrier === 'pawn' || carrier === 'boat';
    const lines = linesOf(move.from, move.to, map, isOnLink).map((line) =>
        carrier === 'pawn' ? line : beside(line, move, map, place * length),
    );
    const way = withAngles(
        carrier === 'plane'
            ? [inArc(lines[0], map.sheet.objects, scale)]
            : lines.map((line) => line.map((point) => ({ ...point, lift: 0 }))),
    );

    return {
        seat: move.seat,
        carrier,
        lines: clearAtEdge(way, length),
        headings: [...new Set(way.flat().map(({ angle }) => headingOf(angle)))],
    };
}

/** What goes along two lines goes clear at the edge of the board, where it jumps to the other one, over this distance. */
export function clearAtEdge<Place extends Point>(
    lines: Place[][],
    over: number,
): (Place & { opacity: number })[][] {
    return lines.map((line, index) =>
        line.map((point) => ({
            ...point,
            opacity:
                lines.length === 1
                    ? 1
                    : Math.min(
                          1,
                          distance(
                              point,
                              index === 0 ? line.at(-1)! : line[0],
                          ) / over,
                      ),
        })),
    );
}

/** The picture that heads most in this direction. */
export function headingOf(angle: number): number {
    return ((Math.round(angle / EIGHTH) % 8) + 8) % 8;
}

/** The lines on the map from one city to the other: those of linkPaths() along a link, and else a straight one. */
export function linesOf(
    from: string,
    to: string,
    map: WorldMap,
    isOnLink = true,
): Point[][] {
    const link = isOnLink ? linkBetween(from, to, map) : straightLink(from, to);
    const [start, end] = [link.from, link.to].map((id) => cityOf(id, map));
    const { curve, edges } = link;
    const lines =
        edges === null
            ? [
                  sampled((t) =>
                      curve === null
                          ? between(start, end, t)
                          : between(
                                between(start, pointOf(curve), t),
                                between(pointOf(curve), end, t),
                                t,
                            ),
                  ),
              ]
            : [
                  sampled((t) =>
                      between(start, endOfLine(start, edges[0], BOARD), t),
                  ),
                  sampled((t) =>
                      between(endOfLine(end, edges[1], BOARD), end, t),
                  ),
              ];

    return link.from === from
        ? lines
        : lines.toReversed().map((line) => line.toReversed());
}

const sampled = <Place>(place: (t: number) => Place): Place[] =>
    Array.from({ length: PARTS + 1 }, (_, index) => place(index / PARTS));

const pointOf = ([x, y]: readonly [number, number]): Point => ({ x, y });

const between = (from: Point, to: Point, t: number): Point => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
});

export const distance = (one: Point, other: Point) =>
    Math.hypot(one.x - other.x, one.y - other.y);

export function cityOf(id: string, { cities }: WorldMap): Point {
    const { x, y } = cities.find((city) => city.id === id)!;

    return { x, y };
}

/** So far to the side of the two cities where the middle of the board is, whichever way it goes. */
function beside(
    line: Point[],
    { from, to }: Moved,
    map: WorldMap,
    away: number,
): Point[] {
    const [one, other] = [from, to].toSorted().map((id) => cityOf(id, map));
    const length = distance(one, other);
    const side = {
        x: (one.y - other.y) / length,
        y: (other.x - one.x) / length,
    };
    const middle = between(one, other, 0.5);
    const isInwards =
        side.x * (BOARD.left + BOARD.width / 2 - middle.x) +
            side.y * (BOARD.height / 2 - middle.y) >=
        0;
    const push = isInwards ? away : -away;

    return line.map(({ x, y }) => ({
        x: x + push * side.x,
        y: y + push * side.y,
    }));
}

/** The highest arc that keeps the picture of the plane on the map, or as far on it as without an arc. */
function inArc(
    line: Point[],
    objects: Record<string, SheetCell>,
    scale: number,
): (Point & { lift: number })[] {
    const height = ARC * distance(line[0], line.at(-1)!);
    const arc = (share: number) =>
        line.map((point, index) => {
            const t = index / (line.length - 1);

            return { ...point, lift: 4 * share * height * t * (1 - t) };
        });
    const top = (share: number) =>
        Math.min(
            ...withAngles([arc(share)])[0].map(
                ({ y, lift, angle }) =>
                    (y - lift) * scale +
                    objects[`plane-${headingOf(angle)}`].covers[1] *
                        sizeOf(scale),
            ),
        );
    const highest = Math.min(0, top(0));

    return arc(ARC_SHARES.find((share) => top(share) >= highest)!);
}

/** Gives each point the direction from the one before to the one after. It never turns the long way round. */
function withAngles<Place extends Point & { lift: number }>(
    lines: Place[][],
): (Place & { angle: number })[][] {
    let last: number | null = null;

    return lines.map((line) =>
        line.map((point, index) => {
            const from = line[Math.max(0, index - 1)];
            const to = line[Math.min(line.length - 1, index + 1)];
            const angle =
                (Math.atan2(
                    to.y - to.lift - (from.y - from.lift),
                    to.x - from.x,
                ) *
                    180) /
                Math.PI;

            last =
                last === null
                    ? angle
                    : angle - 360 * Math.round((angle - last) / 360);

            return { ...point, angle: last };
        }),
    );
}

/**
 * What of a trip there is to see in this part of the board. When the start does not show, it begins where it last comes into
 * the picture, so that all of its time is seen. Null when none of it shows.
 */
export function inPicture(trip: Trip, box: Box, scale: number): Trip | null {
    const { lines } = trip;
    const half = (LENGTH / 2) * (sizeOf(scale) / scale);
    const wide: Box = {
        left: box.left - half,
        right: box.right + half,
        top: box.top - half,
        bottom: box.bottom + half,
    };

    if (isIn(lines[0][0], wide)) {
        return trip;
    }

    for (const [index, line] of [...lines.entries()].toReversed()) {
        const first = line.findLastIndex(
            (point, at) =>
                isIn(point, wide) && (at === 0 || !isIn(line[at - 1], wide)),
        );

        if (first !== -1) {
            return {
                ...trip,
                lines: [
                    [
                        ...(first === 0
                            ? []
                            : [entry(line[first - 1], line[first], wide)]),
                        ...line.slice(first),
                    ],
                    ...lines.slice(index + 1),
                ],
            };
        }
    }

    return null;
}

const isIn = ({ x, y, lift }: TripPoint, { left, right, top, bottom }: Box) =>
    x >= left && x <= right && y - lift >= top && y - lift <= bottom;

/** Where the line from a point outside the box to one in it comes in. */
function entry(from: TripPoint, to: TripPoint, box: Box): TripPoint {
    const [start, end] = [from, to].map(({ x, y, lift }) => ({
        x,
        y: y - lift,
    }));
    const t = Math.max(
        start.x < box.left ? (box.left - start.x) / (end.x - start.x) : 0,
        start.x > box.right ? (box.right - start.x) / (end.x - start.x) : 0,
        start.y < box.top ? (box.top - start.y) / (end.y - start.y) : 0,
        start.y > box.bottom ? (box.bottom - start.y) / (end.y - start.y) : 0,
    );
    const part = (one: number, other: number) => one + (other - one) * t;

    return {
        x: part(from.x, to.x),
        y: part(from.y, to.y),
        lift: part(from.lift, to.lift),
        angle: part(from.angle, to.angle),
        opacity: part(from.opacity, to.opacity),
    };
}

/** Every point with the share of the time when it is there, by how far it has come over the map. */
export function withOffsets<Place extends Point>(
    lines: Place[][],
): (Place & { offset: number })[] {
    let gone = 0;
    const points = lines.flatMap((line) =>
        line.map((point, index) => {
            gone += index === 0 ? 0 : distance(line[index - 1], point);

            return { ...point, offset: gone };
        }),
    );

    // Never 0, also for a trip that only touches the picture.
    return points.map((point) => ({
        ...point,
        offset: point.offset / (gone || 1),
    }));
}
