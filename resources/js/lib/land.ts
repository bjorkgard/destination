import type { GameMap } from '@/types/game';
import { findStation } from './game';
import type { Point } from './game';

/** A shape on the board, in board units. A corner named by a station stands on that station, so a landing sits exactly on the shore. */
export type BoardShape =
    | { kind: 'polygon'; corners: (Point | string)[] }
    | { kind: 'ellipse'; centre: Point; rx: number; ry: number };

function polygon(...corners: (Point | string)[]): BoardShape {
    return { kind: 'polygon', corners };
}

function ellipse(x: number, y: number, rx: number, ry: number): BoardShape {
    return { kind: 'ellipse', centre: { x, y }, rx, ry };
}

function at(x: number, y: number): Point {
    return { x, y };
}

/** Hisingen first, then the mainland and the islands. Everything else is water. */
export const LAND: BoardShape[] = [
    polygon(
        at(60, 0),
        at(722, 0),
        at(706, 110),
        at(692, 190),
        at(670, 228),
        at(624, 248),
        at(560, 258),
        'lundbystrand',
        at(502, 296),
        at(494, 326),
        'lindholmen',
        at(412, 318),
        'eriksberg',
        at(326, 392),
        at(250, 404),
        at(180, 400),
        at(150, 360),
        at(120, 250),
        at(90, 120),
    ),
    polygon(
        at(782, 0),
        at(1200, 0),
        at(1200, 800),
        at(238, 800),
        at(230, 720),
        'saltholmen',
        at(244, 636),
        at(276, 604),
        at(308, 582),
        at(323, 548),
        'klippan',
        at(405, 452),
        at(470, 446),
        at(505, 432),
        at(524, 398),
        'stenpiren',
        at(600, 306),
        at(655, 292),
        at(715, 282),
        at(744, 246),
        at(755, 190),
        at(768, 110),
    ),
    ellipse(100, 660, 34, 26),
    ellipse(50, 772, 30, 22),
];

/** Slottsskogen, between routes so that none crosses it, and the Delsjön area. */
export const PARKS: BoardShape[] = [
    polygon(at(454, 545), at(534, 538), at(464, 594)),
    ellipse(1030, 520, 90, 70),
];

/** The corners of a polygon on the board. An ellipse has none. */
export function cornersOf(
    shape: BoardShape,
    map: Pick<GameMap, 'stations'>,
): Point[] {
    if (shape.kind === 'ellipse') {
        return [];
    }

    return shape.corners.map((corner) => {
        if (typeof corner !== 'string') {
            return corner;
        }

        const { x, y } = findStation(map, corner);

        return { x, y };
    });
}

export function shapePath(
    shape: BoardShape,
    map: Pick<GameMap, 'stations'>,
): string {
    if (shape.kind === 'ellipse') {
        const { centre, rx, ry } = shape;
        const arc = (x: number) => `A${rx} ${ry} 0 1 0 ${x} ${centre.y}`;

        return `M${centre.x - rx} ${centre.y}${arc(centre.x + rx)}${arc(centre.x - rx)}Z`;
    }

    return `M${cornersOf(shape, map)
        .map(({ x, y }) => `${x} ${y}`)
        .join('L')}Z`;
}
