import { describe, expect, it } from 'vite-plus/test';
import type { GameMap } from '@/types/game';
import {
    DETAIL_SCALE,
    FRAME,
    centreOf,
    fittingScales,
    markerSizes,
    pointAt,
    scrollTo,
    shownSize,
} from './board-view';

describe('board view', () => {
    it('adds the frame on every side of the map', () => {
        expect(shownSize(0)).toEqual({ width: 1200, height: 800 });
        expect(shownSize(FRAME)).toEqual({ width: 1256, height: 856 });
    });

    it.each([
        ['without the frame', 0, { x: 150, y: 75 }],
        ['with the frame', FRAME, { x: 206, y: 131 }],
    ])('turns a tap into the same place on the map %s', (_, frame, tap) => {
        expect(pointAt(tap, 2, frame)).toEqual({ x: 75, y: 37.5 });
    });

    it('puts a tap on the frame outside the map', () => {
        expect(pointAt({ x: 14, y: 21 }, 0.5, FRAME)).toEqual({
            x: 0,
            y: 14,
        });
        expect(pointAt({ x: 0, y: 0 }, 0.5, FRAME)).toEqual({
            x: -28,
            y: -28,
        });
    });

    it.each([
        ['without the frame', 0, { left: 500, top: 250 }],
        ['with the frame', FRAME, { left: 542, top: 292 }],
    ])('scrolls a place to the middle %s', (_, frame, scroll) => {
        expect(
            scrollTo(
                { x: 600, y: 300 },
                { width: 800, height: 400 },
                1.5,
                frame,
            ),
        ).toEqual(scroll);
    });

    it.each([
        ['without the frame', 0, { x: 500, y: 250 }],
        ['with the frame', FRAME, { x: 542, y: 292 }],
    ])('finds the place in the middle of what shows %s', (_, frame, scroll) => {
        expect(
            centreOf(scroll, { width: 800, height: 400 }, 1.5, frame),
        ).toEqual({ x: 600, y: 300 });
    });

    it.each([
        ['loses', FRAME, 0, { left: 618, top: 398 }],
        ['gets', 0, FRAME, { left: 702, top: 482 }],
    ])(
        'keeps the place in the middle when the board %s its frame',
        (_, before, after, scroll) => {
            const view = { width: 1080, height: 680 };
            const place = centreOf({ x: 660, y: 440 }, view, 1.5, before);

            expect(scrollTo(place, view, 1.5, after)).toEqual(scroll);
        },
    );

    it.each([0, FRAME])(
        'takes the middle of the map when all of it shows, with a frame of %i',
        (frame) => {
            expect(
                centreOf(
                    { x: 0, y: 0 },
                    { width: 1000, height: 700 },
                    0.75,
                    frame,
                ),
            ).toEqual({ x: 600, y: 400 });
        },
    );

    it.each(
        [0, FRAME].flatMap((frame) =>
            [1081, 1096, 921].map((width) => [width, frame]),
        ),
    )(
        'chooses the same view with and without a scrollbar, %i px wide with a frame of %i',
        (width, frame) => {
            const heights = Array.from({ length: 501 }, (_, i) => 400 + i);
            const changing = heights.filter((height) => {
                const outer = { width, height };
                const bare = fittingScales(outer, outer, frame);
                const barred = fittingScales(
                    outer,
                    { width: width - 15, height },
                    frame,
                );

                return bare.isWholeWide !== barred.isWholeWide;
            });

            expect(changing).toEqual([]);
        },
    );

    it('fits the full width beside the scrollbar', () => {
        const { wide, isWholeWide } = fittingScales(
            { width: 1096, height: 700 },
            { width: 1081, height: 700 },
            FRAME,
        );

        expect(isWholeWide).toBe(false);
        expect(wide).toBe(1081 / 1256);
        expect(wide).toBeGreaterThan(DETAIL_SCALE);
    });

    it('shows the whole board when its full width already does', () => {
        const outer = { width: 600, height: 700 };
        const inner = { width: 585, height: 685 };

        expect(fittingScales(outer, inner, 0)).toEqual({
            whole: 0.5,
            wide: 0.5,
            isWholeWide: true,
        });
    });
});

describe('the size of the markers', () => {
    /** Level routes of 1000 units, so that each marker is in the middle. The last station has no route. */
    function mapOf(heights: number[], alone: number): GameMap {
        return {
            stations: [
                ...heights.flatMap((y, index) => [
                    { id: `from-${index}`, name: '', x: 0, y },
                    { id: `to-${index}`, name: '', x: 1000, y },
                ]),
                { id: 'alone', name: '', x: 500, y: alone },
            ],
            trips: [],
            routes: heights.map((_, index) => ({
                id: `${index}`,
                from: `from-${index}`,
                to: `to-${index}`,
                type: null,
                length: 6,
                parallel: null,
            })),
        };
    }

    function sizes(heights: number[], alone: number, scale: number) {
        const found = markerSizes(
            mapOf(heights, alone),
            new Map(heights.map((_, index) => [`${index}`, 0])),
            scale,
        );

        // In pixels, as the design gives them.
        return heights.map((_, index) => {
            const size = found.get(`${index}`);

            return size && size * scale;
        });
    }

    it.each([
        ['with room', [0], 200, [24]],
        ['that touches a station', [0], 35, [16]],
        ['that touches a station also when small', [0], 20, [undefined]],
        ['with room beside another', [0, 50], 200, [24, 24]],
        ['that touches another', [0, 40], 200, [16, 16]],
        ['that touches another also when small', [0, 30], 200, [16, undefined]],
        // The one between them is gone, so the third has room again.
        ['after one that is left out', [0, 30, 60], 200, [16, undefined, 16]],
        ['beside one left out at a station', [0, 30], -10, [undefined, 16]],
    ])('at half scale, for one %s', (_, heights, alone, expected) => {
        expect(sizes(heights, alone, 0.5)).toEqual(expected);
    });

    it('is always small under half scale, and 24 units in the detail view', () => {
        expect(sizes([0], 200, 0.4)).toEqual([16]);
        expect(sizes([0, 1], 0, DETAIL_SCALE)).toEqual([18, 18]);
    });

    it('is only for claimed routes', () => {
        const map = mapOf([0, 50], 200);

        for (const scale of [0.5, 1]) {
            expect([
                ...markerSizes(map, new Map([['1', 0]]), scale).keys(),
            ]).toEqual(['1']);
        }
    });
});
