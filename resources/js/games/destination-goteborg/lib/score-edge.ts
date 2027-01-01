import type { Point, Size } from '@/lib/game';
import { FRAME } from './board-view';
import type { Edge } from './board-view';

/** From one marker of 20 px to the next where they share a space, in pixels: a radius and half a shape, so that each shape shows. */
const MARKER_STEP = 14;

type Side = {
    spaces: number;
    /** How long a space is along the frame, in board units. It is as wide as the frame. */
    space: number;
    start: Point;
    way: Point;
};

/** Along the middle of the frame, clockwise from the top left. The corners between them are empty. */
function sidesOf({ strip }: Edge): Side[] {
    const width = 1200 + strip;
    const across = { spaces: 30, space: width / 30 };
    const down = { spaces: 20, space: 40 };

    return [
        { ...across, start: { x: 0, y: -FRAME / 2 }, way: { x: 1, y: 0 } },
        { ...down, start: { x: width + FRAME / 2, y: 0 }, way: { x: 0, y: 1 } },
        {
            ...across,
            start: { x: width, y: 800 + FRAME / 2 },
            way: { x: -1, y: 0 },
        },
        { ...down, start: { x: -FRAME / 2, y: 800 }, way: { x: 0, y: -1 } },
    ];
}

/** The score that the first space of each side stands for. */
const FIRST_SPACES = [0, 30, 50, 80];

function pointOn({ start, way }: Side, along: number): Point {
    return { x: start.x + way.x * along, y: start.y + way.y * along };
}

/** The 100 spaces, 0 to 99, in the units of the map. The frame lies outside it. */
export function scoreSpaces(edge: Edge): (Point & Size & { space: number })[] {
    return sidesOf(edge).flatMap((side, index) =>
        Array.from({ length: side.spaces }, (_, place) => {
            const middle = pointOn(side, (place + 0.5) * side.space);
            const width = side.way.x === 0 ? FRAME : side.space;
            const height = side.way.x === 0 ? side.space : FRAME;

            return {
                space: FIRST_SPACES[index] + place,
                x: middle.x - width / 2,
                y: middle.y - height / 2,
                width,
                height,
            };
        }),
    );
}

/**
 * The middle of each marker, in the units of the map. After 99 a score goes round again, and one under 0 stands on 0.
 * Markers that would cover each other's shape move apart along the track, but never round a corner.
 */
export function scoreMarkers(
    players: readonly { seat: number; score: number }[],
    scale: number,
    edge: Edge,
): (Point & { seat: number })[] {
    return sidesOf(edge).flatMap((side, index) => {
        const first = FIRST_SPACES[index];
        const here = players
            .map(({ seat, score }) => ({
                seat,
                place: (Math.max(score, 0) % 100) - first,
            }))
            .filter(({ place }) => place >= 0 && place < side.spaces)
            .sort((a, b) => a.place - b.place);
        const places = movedApart(
            here.map(({ place }) => (place + 0.5) * side.space),
            MARKER_STEP / scale,
            side.spaces * side.space,
        );

        return here.map(({ seat }, order) => ({
            seat,
            ...pointOn(side, places[order]),
        }));
    });
}

/** Moves places in rising order at least a step apart, each group around the middle of where it belongs. */
function movedApart(wished: number[], step: number, length: number): number[] {
    const startOf = (group: number[]) => {
        const middle =
            group.reduce((sum, place) => sum + place, 0) / group.length;
        const reach = (group.length - 1) * step;

        return Math.max(
            -FRAME / 2,
            Math.min(middle - reach / 2, length + FRAME / 2 - reach),
        );
    };
    const groups: number[][] = [];

    for (const place of wished) {
        let group = [place];
        let before = groups.at(-1);

        while (
            before !== undefined &&
            startOf(before) + before.length * step > startOf(group)
        ) {
            group = [...before, ...group];
            groups.pop();
            before = groups.at(-1);
        }

        groups.push(group);
    }

    return groups.flatMap((group) =>
        group.map((_, order) => startOf(group) + order * step),
    );
}
