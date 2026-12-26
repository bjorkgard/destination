import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { findRoute, findStation, middleOf } from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import type { GameMap } from '@/types/game';
import {
    DETAIL_SCALE,
    FRAME,
    centreOf,
    coveredHeight,
    firstView,
    fittingScales,
    isInPicture,
    markerSizes,
    pixelOf,
    pointAt,
    routeScale,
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

describe('the first view', () => {
    /** The board of each window, as TableGrid lays it out. */
    it.each([
        ['1440x900', 'wide', 962, 648, FRAME, 'wide', 0.757],
        ['1440x789', 'wide', 962, 537, FRAME, 'wide', 0.754],
        ['1435x789', 'wide', 957, 537, FRAME, 'wide', 0.75],
        ['1434x900', 'wide', 1074, 648, 0, 'wide', 0.883],
        ['1366x768', 'wide', 1006, 516, 0, 'wide', 0.826],
        ['1280x720', 'wide', 920, 468, 0, 'wide', 0.754],
        ['1275x720', 'wide', 915, 468, 0, 'wide', 0.75],
        ['1274x720', 'wide', 914, 468, 0, 'whole', 0.585],
        ['1024x768', 'wide', 664, 516, 0, 'whole', 0.553],
        ['1024x600', 'wide-low', 664, 348, 0, 'whole', 0.435],
        ['1023x900', 'tablet', 975, 450, 0, 'whole', 0.563],
        ['768x1024', 'tablet', 720, 566, 0, 'whole', 0.6],
        ['960x600', 'tablet-low', 960, 328, 0, 'whole', 0.41],
        ['1500x500', 'side', 1232, 432, 0, 'whole', 0.54],
        ['640x360', 'side', 372, 292, 0, 'whole', 0.31],
        ['360x640', 'phone', 360, 368, 0, 'whole', 0.3],
    ] as const)(
        'at %s (%s) has the right scale',
        (_, layout, width, height, frame, view, scale) => {
            const outer = { width, height };
            const first = firstView(outer, frame, layout);
            const { whole, wide, isWholeWide } = fittingScales(
                outer,
                { width: width - 15, height },
                frame,
            );

            expect(first).toBe(view);
            expect(first === 'whole' || isWholeWide ? whole : wide).toBeCloseTo(
                scale,
                2,
            );
        },
    );
});

describe('a picked route', () => {
    const map: GameMap = JSON.parse(
        readFileSync(
            new URL('../../../../maps/goteborg.json', import.meta.url),
            'utf8',
        ),
    );

    const endsOf = (id: string): Point[] => {
        const { from, to } = findRoute(map, id);

        return [findStation(map, from), findStation(map, to)];
    };

    /** The picture after the board has moved to the route. Under the board is room for the slip, so it can always go there. */
    function pictureOf(id: string, view: Size, from: number) {
        const scale = routeScale(endsOf(id), from, view);
        const { left, top } = scrollTo(middleOf(endsOf(id)), view, scale, 0);
        const inside = (wish: number, visible: number, total: number) =>
            Math.min(Math.max(wish, 0), Math.max(0, total - visible));

        return {
            scroll: {
                x: inside(left, view.width, 1200 * scale),
                y: inside(top, view.height, 800 * scale),
            },
            view,
            scale,
            frame: 0,
        };
    }

    it.each([
        ['360x640, over the slip', 360, 199],
        ['375x812, over the slip', 375, 388],
        ['768x1024, over the slip', 720, 399],
        ['640x360', 372, 292],
        ['1024x600', 664, 348],
    ])(
        'shows both its stations whole in the detail view at %s, for all 86',
        (_, width, height) => {
            const hidden = map.routes.filter(({ id }) => {
                const picture = pictureOf(id, { width, height }, 0.3);

                return (
                    picture.scale < DETAIL_SCALE ||
                    picture.scale > 1 ||
                    !isInPicture(endsOf(id), picture)
                );
            });

            expect(map.routes).toHaveLength(86);
            expect(hidden.map(({ id }) => id)).toEqual([]);
        },
    );

    it('keeps the scale of the detail view when it fits, and makes a long one smaller', () => {
        const view = { width: 700, height: 500 };

        expect(routeScale(endsOf('korsvagen-molndal-a'), 1, view)).toBe(1);
        expect(routeScale(endsOf('korsvagen-molndal-a'), 0.8, view)).toBe(0.8);
        expect(
            routeScale(endsOf('frolunda-torg-molndal'), 1.5, view),
        ).toBeLessThan(1.5);
    });

    it('is not in the picture when a part of a station is outside', () => {
        const picture = {
            scroll: { x: 0, y: 0 },
            view: { width: 200, height: 100 },
            scale: 1,
            frame: 0,
        };

        expect(isInPicture([{ x: 14, y: 14 }], picture)).toBe(true);
        expect(isInPicture([{ x: 186, y: 86 }], picture)).toBe(true);
        expect(isInPicture([{ x: 13, y: 50 }], picture)).toBe(false);
        expect(isInPicture([{ x: 50, y: 87 }], picture)).toBe(false);
        expect(
            isInPicture(
                [
                    { x: 50, y: 50 },
                    { x: 190, y: 50 },
                ],
                picture,
            ),
        ).toBe(false);
    });
});

it('finds the pixel of a place, also on a board that is smaller than the window on it', () => {
    const view = { width: 800, height: 400 };

    expect(
        pixelOf(
            { x: 600, y: 300 },
            { scroll: { x: 542, y: 292 }, view, scale: 1.5, frame: FRAME },
        ),
    ).toEqual({ x: 400, y: 200 });
    expect(
        pixelOf(
            { x: 0, y: 0 },
            { scroll: { x: 0, y: 0 }, view, scale: 0.25, frame: 0 },
        ),
    ).toEqual({ x: 250, y: 100 });
});

describe('how much of the board a slip lies over', () => {
    const board = { left: 0, right: 360, top: 100, bottom: 468 };

    it('is from its upper edge to the edge of the board', () => {
        expect(
            coveredHeight(board, {
                left: 8,
                right: 352,
                top: 300,
                bottom: 460,
            }),
        ).toBe(168);
    });

    it('is nothing beside the board', () => {
        expect(
            coveredHeight(board, {
                left: 360,
                right: 600,
                top: 300,
                bottom: 468,
            }),
        ).toBe(0);
    });

    it('is nothing below the board', () => {
        expect(
            coveredHeight(board, {
                left: 8,
                right: 352,
                top: 480,
                bottom: 600,
            }),
        ).toBe(0);
    });
});
