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
        at(795, 0),
        at(785, 80),
        at(770, 180),
        at(760, 250),
        at(720, 280),
        at(660, 290),
        at(610, 305),
        'lundbystrand',
        'lindholmen',
        at(470, 386),
        'eriksberg',
        at(330, 416),
        at(250, 422),
        at(180, 410),
        at(150, 360),
        at(120, 250),
        at(90, 120),
    ),
    polygon(
        at(850, 0),
        at(1200, 0),
        at(1200, 800),
        at(250, 800),
        at(240, 720),
        at(225, 650),
        'saltholmen',
        at(262, 578),
        at(318, 545),
        at(340, 500),
        'klippan',
        at(420, 432),
        at(480, 425),
        at(545, 415),
        at(590, 392),
        'stenpiren',
        at(690, 330),
        at(740, 318),
        at(790, 300),
        at(805, 270),
        at(820, 200),
        at(835, 120),
    ),
    ellipse(100, 660, 34, 26),
    ellipse(50, 772, 30, 22),
];

/** Slottsskogen, between routes so that none crosses it, and the Delsjön area. */
export const PARKS: BoardShape[] = [
    polygon(at(478, 526), at(562, 521), at(507, 572)),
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
