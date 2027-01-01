import { describe, expect, it } from 'vite-plus/test';
import { DETAIL_SCALE, FRAME_EDGE, STRIP_EDGE } from './board-view';
import type { Edge } from './board-view';
import { scoreMarkers, scoreSpaces } from './score-edge';

/** How near two markers of 20 px may stand before one hides the shape of the other: its radius and half a shape. */
const SHAPE_SHOWS = 14;

const at = (...scores: number[]) =>
    scores.map((score, seat) => ({ seat, score }));

const middleOf = (space: number, edge: Edge) => {
    const { x, y, width, height } = scoreSpaces(edge)[space];

    return { x: x + width / 2, y: y + height / 2 };
};

/** The least distance between two markers, in pixels. */
function closest(scores: number[], scale: number, edge: Edge): number {
    const markers = scoreMarkers(at(...scores), scale, edge);

    return Math.min(
        ...markers.flatMap((one, index) =>
            markers
                .slice(index + 1)
                .map(
                    (other) =>
                        Math.hypot(one.x - other.x, one.y - other.y) * scale,
                ),
        ),
    );
}

describe('the score track on the edge', () => {
    it.each([FRAME_EDGE, STRIP_EDGE])('has 100 spaces, with %o', (edge) => {
        expect(scoreSpaces(edge).map(({ space }) => space)).toEqual(
            Array.from({ length: 100 }, (_, space) => space),
        );
    });

    it.each([
        ['starts at the top left', 0, 0, -28, 40, 28],
        ['ends the top', 29, 1160, -28, 40, 28],
        ['starts down the right side', 30, 1200, 0, 28, 40],
        ['ends the right side', 49, 1200, 760, 28, 40],
        ['starts back along the bottom', 50, 1160, 800, 40, 28],
        ['ends the bottom', 79, 0, 800, 40, 28],
        ['starts up the left side', 80, -28, 760, 28, 40],
        ['ends the left side', 99, -28, 0, 28, 40],
    ])('%s', (_, space, x, y, width, height) => {
        expect(scoreSpaces(FRAME_EDGE)[space]).toEqual({
            space,
            x,
            y,
            width,
            height,
        });
    });

    it.each([
        ['starts at the top left', 0, 0, -28, 42.5, 28],
        ['ends the top', 29, 1232.5, -28, 42.5, 28],
        ['starts down the right side', 30, 1275, 0, 28, 40],
        ['ends the right side', 49, 1275, 760, 28, 40],
        ['starts back along the bottom', 50, 1232.5, 800, 42.5, 28],
        ['ends the bottom', 79, 0, 800, 42.5, 28],
        ['starts up the left side', 80, -28, 760, 28, 40],
        ['ends the left side', 99, -28, 0, 28, 40],
    ])('%s of the board with the strip', (_, space, x, y, width, height) => {
        expect(scoreSpaces(STRIP_EDGE)[space]).toEqual({
            space,
            x,
            y,
            width,
            height,
        });
    });
});

describe.each([
    ['with the frame', FRAME_EDGE],
    ['with the strip', STRIP_EDGE],
])('the markers on the score track %s', (_, edge) => {
    it.each([
        [0, 0],
        [29, 29],
        [30, 30],
        [49, 49],
        [50, 50],
        [79, 79],
        [80, 80],
        [99, 99],
        [100, 0],
        [131, 31],
        [-7, 0],
        [-107, 0],
    ])('puts a score of %i on space %i', (score, space) => {
        expect(scoreMarkers(at(score), DETAIL_SCALE, edge)).toEqual([
            { seat: 0, ...middleOf(space, edge) },
        ]);
    });

    it.each([0, 14, 29, 30, 49, 50, 79, 80, 99])(
        'fans out five markers on space %i so that each shape shows',
        (space) => {
            for (const scale of [DETAIL_SCALE, 1.5]) {
                expect(
                    closest(Array(5).fill(space), scale, edge),
                ).toBeGreaterThanOrEqual(SHAPE_SHOWS - 1e-6);
            }
        },
    );

    it.each([0, 29, 49, 79])(
        'leaves the markers on the space after %i free',
        (space) => {
            for (const here of [1, 2, 3, 4]) {
                const scores = Array.from({ length: 5 }, (_, seat) =>
                    seat < here ? space : space + 1,
                );

                expect(
                    closest(scores, DETAIL_SCALE, edge),
                ).toBeGreaterThanOrEqual(SHAPE_SHOWS - 1e-6);
            }
        },
    );

    it('fans out along the track, around the middle of the space', () => {
        const [first, second, third] = scoreMarkers(at(40, 40, 40), 1, edge);

        expect(second).toEqual({ seat: 1, ...middleOf(40, edge) });
        expect([first.x, third.x]).toEqual([second.x, second.x]);
        expect(second.y - first.y).toBe(SHAPE_SHOWS);
        expect(third.y - second.y).toBe(SHAPE_SHOWS);
    });

    it('keeps every marker on the frame', () => {
        for (const space of [0, 29, 30, 49, 50, 79, 80, 99]) {
            for (const { x, y } of scoreMarkers(
                at(...Array(5).fill(space)),
                DETAIL_SCALE,
                edge,
            )) {
                expect(x).toBeGreaterThanOrEqual(-14);
                expect(x).toBeLessThanOrEqual(1214 + edge.strip);
                expect(y).toBeGreaterThanOrEqual(-14);
                expect(y).toBeLessThanOrEqual(814);
            }
        }
    });
});
