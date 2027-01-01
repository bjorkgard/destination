import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { findRoute, findStation, middleOf } from '@/lib/game';
import type { Point, Size } from '@/lib/game';
import type { GameMap } from '@/types/game';
import {
    BUTTON,
    BUTTON_GAP,
    DETAIL_SCALE,
    FRAME_EDGE,
    NO_EDGE,
    STRIP_EDGE,
    buttonInset,
    centreOf,
    coveredHeight,
    besideScrollbar,
    firstView,
    fittingScales,
    isInPicture,
    isSignClear,
    markerSizes,
    pixelOf,
    pointAt,
    routeScale,
    scaleOf,
    scrollTo,
    shownSize,
    zoomSteps,
} from './board-view';
import type { Edge } from './board-view';
import { scoreSpaces } from './score-edge';
import { tableLayout } from './table-layout';

const goteborg: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

describe('board view', () => {
    it('adds the frame on every side of the map, and the strip on the right', () => {
        expect(shownSize(NO_EDGE)).toEqual({ width: 1200, height: 800 });
        expect(shownSize(FRAME_EDGE)).toEqual({ width: 1256, height: 856 });
        expect(shownSize(STRIP_EDGE)).toEqual({ width: 1331, height: 856 });
    });

    it.each([
        ['without the frame', NO_EDGE, { x: 150, y: 75 }],
        ['with the frame', FRAME_EDGE, { x: 206, y: 131 }],
        ['with the strip', STRIP_EDGE, { x: 206, y: 131 }],
    ])('turns a tap into the same place on the map %s', (_, edge, tap) => {
        expect(pointAt(tap, 2, edge)).toEqual({ x: 75, y: 37.5 });
    });

    it('puts a tap on the frame outside the map', () => {
        expect(pointAt({ x: 14, y: 21 }, 0.5, FRAME_EDGE)).toEqual({
            x: 0,
            y: 14,
        });
        expect(pointAt({ x: 0, y: 0 }, 0.5, FRAME_EDGE)).toEqual({
            x: -28,
            y: -28,
        });
    });

    it.each([
        ['without the frame', NO_EDGE, { left: 500, top: 250 }],
        ['with the frame', FRAME_EDGE, { left: 542, top: 292 }],
        ['with the strip', STRIP_EDGE, { left: 542, top: 292 }],
    ])('scrolls a place to the middle %s', (_, edge, scroll) => {
        expect(
            scrollTo(
                { x: 600, y: 300 },
                { width: 800, height: 400 },
                1.5,
                edge,
            ),
        ).toEqual(scroll);
    });

    it.each([
        ['without the frame', NO_EDGE, { x: 500, y: 250 }],
        ['with the frame', FRAME_EDGE, { x: 542, y: 292 }],
        ['with the strip', STRIP_EDGE, { x: 542, y: 292 }],
    ])('finds the place in the middle of what shows %s', (_, edge, scroll) => {
        expect(
            centreOf(scroll, { width: 800, height: 400 }, 1.5, edge),
        ).toEqual({ x: 600, y: 300 });
    });

    it.each([
        ['loses its frame', FRAME_EDGE, NO_EDGE, { left: 618, top: 398 }],
        ['gets its frame', NO_EDGE, FRAME_EDGE, { left: 702, top: 482 }],
        ['gets the strip', FRAME_EDGE, STRIP_EDGE, { left: 660, top: 440 }],
    ])(
        'keeps the place in the middle when the board %s',
        (_, before, after, scroll) => {
            const view = { width: 1080, height: 680 };
            const place = centreOf({ x: 660, y: 440 }, view, 1.5, before);

            expect(scrollTo(place, view, 1.5, after)).toEqual(scroll);
        },
    );

    it.each([NO_EDGE, FRAME_EDGE])(
        'takes the middle of the map when all of it shows, with a frame of $frame',
        (edge) => {
            expect(
                centreOf(
                    { x: 0, y: 0 },
                    { width: 1000, height: 700 },
                    0.75,
                    edge,
                ),
            ).toEqual({ x: 600, y: 400 });
        },
    );

    it.each(
        [NO_EDGE, FRAME_EDGE, STRIP_EDGE].flatMap((edge) =>
            [1081, 1096, 921].map((width) => ({ width, edge })),
        ),
    )(
        'chooses the same view with and without a scrollbar, $width px wide with $edge',
        ({ width, edge }) => {
            const heights = Array.from({ length: 501 }, (_, i) => 400 + i);
            const changing = heights.filter((height) => {
                const outer = { width, height };
                const bare = fittingScales(outer, outer, edge);
                const barred = fittingScales(
                    outer,
                    { width: width - 15, height },
                    edge,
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
            FRAME_EDGE,
        );

        expect(isWholeWide).toBe(false);
        expect(wide).toBe(1081 / 1256);
        expect(wide).toBeGreaterThan(DETAIL_SCALE);
    });

    it('shows the whole board when its full width already does', () => {
        const outer = { width: 600, height: 700 };
        const inner = { width: 585, height: 685 };

        expect(fittingScales(outer, inner, NO_EDGE)).toEqual({
            whole: 0.5,
            wide: 0.5,
            isWholeWide: true,
        });
    });
});

describe.each([
    ['without the frame', NO_EDGE],
    ['with the frame', FRAME_EDGE],
    ['with the strip', STRIP_EDGE],
])('a zoom %s', (_, edge) => {
    const view = { width: 240, height: 160 };

    it.each(['korsvagen', 'brunnsparken', 'ostra-sjukhuset'])(
        'keeps the station %s under the same point',
        (id) => {
            const station = findStation(goteborg, id);
            const middle = { x: 120, y: 80 };
            let centre: Point = station;

            for (const scale of [1, 1.5, 0.8]) {
                const { left, top } = scrollTo(centre, view, scale, edge);
                const scroll = { x: left, y: top };
                const shown = pixelOf(station, { scroll, view, scale, edge });
                const under = pointAt(
                    { x: left + middle.x, y: top + middle.y },
                    scale,
                    edge,
                );

                // The browser can scroll there.
                expect(left).toBeGreaterThanOrEqual(0);
                expect(left + view.width).toBeLessThanOrEqual(
                    shownSize(edge).width * scale,
                );
                expect(shown.x).toBeCloseTo(middle.x, 6);
                expect(shown.y).toBeCloseTo(middle.y, 6);
                expect(under.x).toBeCloseTo(station.x, 6);
                expect(under.y).toBeCloseTo(station.y, 6);

                centre = centreOf(scroll, view, scale, edge);
            }
        },
    );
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

    it('is always small under half scale, and 20 units in the detail view', () => {
        expect(sizes([0], 200, 0.4)).toEqual([16]);
        expect(sizes([0, 1], 0, DETAIL_SCALE)).toEqual([15, 15]);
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
        ['1440x719', 'wide', 962, 467, FRAME_EDGE, 'wide', 0.754],
        ['1435x700', 'wide', 957, 448, FRAME_EDGE, 'wide', 0.75],
        ['1434x700', 'wide', 1074, 448, NO_EDGE, 'wide', 0.883],
        ['1275x700', 'wide', 915, 448, NO_EDGE, 'wide', 0.75],
        ['1274x700', 'wide', 914, 448, NO_EDGE, 'whole', 0.56],
        ['1024x700', 'wide', 664, 448, NO_EDGE, 'whole', 0.553],
        ['1024x600', 'wide-low', 664, 348, NO_EDGE, 'whole', 0.435],
        ['1023x900', 'tablet', 975, 450, NO_EDGE, 'whole', 0.563],
        ['768x1024', 'tablet', 720, 566, NO_EDGE, 'whole', 0.6],
        ['960x600', 'tablet-low', 960, 328, NO_EDGE, 'whole', 0.41],
        ['1500x500', 'side', 1232, 432, NO_EDGE, 'whole', 0.54],
        ['640x360', 'side', 372, 292, NO_EDGE, 'whole', 0.31],
        ['360x640', 'phone', 360, 368, NO_EDGE, 'whole', 0.3],
    ] as const)(
        'at %s (%s) has the right scale',
        (window, layout, width, height, edge, view, scale) => {
            const [across, down] = window.split('x').map(Number);

            expect(
                tableLayout(
                    (side, pixels, rem = 0) =>
                        (side === 'width' ? across : down) >= pixels + rem * 16,
                ),
            ).toBe(layout);

            const outer = { width, height };
            const first = firstView(outer, edge, layout);
            const { whole, wide, isWholeWide } = fittingScales(
                outer,
                { width: width - 15, height },
                edge,
            );

            expect(first).toBe(view);
            expect(first === 'whole' || isWholeWide ? whole : wide).toBeCloseTo(
                scale,
                2,
            );
        },
    );
});

describe('the first view with the seats in the right column', () => {
    const grid = readFileSync(
        new URL('../components/game/table-grid.tsx', import.meta.url),
        'utf8',
    );

    /** The one value that all classes of this kind have. */
    function classValue(pattern: RegExp): number {
        const values = new Set(
            [...grid.matchAll(pattern)].map(([, value]) => Number(value)),
        );

        expect(values.size, String(pattern)).toBe(1);

        return [...values][0];
    }

    /** What the window has beside and over or under the board: the column, the margins, the gap and the hand. */
    function around(layout: 'board' | 'column') {
        const column =
            layout === 'board'
                ? classValue(/table-board:grid-cols-\[[^\]]*_([\d.]+)rem\]/g) *
                  16
                : classValue(/table-column:grid-cols-\[[^\]]*_(\d+)px\]/g);
        const hand = classValue(
            new RegExp(`table-${layout}:grid-rows-\\[[^\\]]*_(\\d+)px\\]`, 'g'),
        );
        // Tailwind counts in steps of 4 px. Both layouts take these from `table-wide`.
        const gap = classValue(/table-wide:gap-(\d+)/g) * 4;
        const side = classValue(/table-wide:px-(\d+)/g) * 4;
        const top = classValue(/table-wide:pt-(\d+)/g) * 4;

        expect(grid).not.toMatch(/table-(board|column):(gap|p[xytblr]?)-/);

        return { width: column + 2 * side + gap, height: top + gap + hand };
    }

    it.each(['board', 'column'] as const)(
        'leaves the board of `%s` what the classes of the table do not take',
        (layout) => {
            expect(around(layout)).toEqual({ width: 360, height: 172 });
        },
    );

    /** The board of a window. */
    const boardOf = (
        width: number,
        height: number,
        layout: 'board' | 'column',
    ) => ({
        width: width - around(layout).width,
        height: height - around(layout).height,
    });

    function look(
        window: [number, number],
        layout: 'board' | 'column',
        edge: Edge,
        scrollbar: number,
    ) {
        const outer = boardOf(...window, layout);
        const inner = { ...outer, width: outer.width - scrollbar };
        const { whole, wide, isWholeWide } = fittingScales(
            outer,
            besideScrollbar(inner, outer.width, layout),
            edge,
        );
        const view = firstView(outer, edge, layout);
        const scale = view === 'whole' || isWholeWide ? whole : wide;

        return {
            view,
            scale,
            seen: outer.height / (shownSize(edge).height * scale),
            free: outer.width - shownSize(edge).width * scale,
        };
    }

    it.each<[[number, number], number]>([
        [[1359, 814], 0.75],
        [[1440, 900], 0.81],
        [[1920, 1080], 1.06],
        [[1359, 1400], 0.75],
        [[3000, 814], 0.75],
    ])(
        'is the whole board with its names at %j where the cards lie on it',
        (window, least) => {
            const { view, scale, seen } = look(window, 'board', STRIP_EDGE, 0);

            expect(view).toBe('whole');
            expect(scale).toBeGreaterThanOrEqual(least);
            expect(seen).toBeGreaterThanOrEqual(1);
        },
    );

    it.each([0, 15])(
        'shows 90%% of the height at 1366 x 768 with a scrollbar that takes %i px',
        (scrollbar) => {
            const { view, scale, seen, free } = look(
                [1366, 768],
                'column',
                NO_EDGE,
                scrollbar,
            );

            expect(view).toBe('wide');
            expect(scale).toBeCloseTo(0.826, 3);
            expect(seen).toBeGreaterThanOrEqual(0.9);
            expect(free).toBeCloseTo(15, 5);
        },
    );

    it('keeps no room for a scrollbar where the whole board shows', () => {
        expect(look([1300, 1000], 'column', NO_EDGE, 0).free).toBeCloseTo(0, 5);
    });

    it.each<[number, 'wide' | 'whole']>([
        [1275, 'wide'],
        [1274, 'whole'],
    ])('at %i x 720 is the %s', (width, view) => {
        expect(look([width, 720], 'column', NO_EDGE, 0).view).toBe(view);
    });
});

describe('a picked route', () => {
    const map = goteborg;

    const endsOf = (id: string): Point[] => {
        const { from, to } = findRoute(map, id);

        return [findStation(map, from), findStation(map, to)];
    };

    /** The picture after the board has moved to the route. Under the board is room for the slip, so it can always go there. */
    function pictureOf(id: string, view: Size, from: number) {
        const scale = routeScale(endsOf(id), from, view);
        const { left, top } = scrollTo(
            middleOf(endsOf(id)),
            view,
            scale,
            NO_EDGE,
        );
        const inside = (wish: number, visible: number, total: number) =>
            Math.min(Math.max(wish, 0), Math.max(0, total - visible));

        return {
            scroll: {
                x: inside(left, view.width, 1200 * scale),
                y: inside(top, view.height, 800 * scale),
            },
            view,
            scale,
            edge: NO_EDGE,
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
            edge: NO_EDGE,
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
            { scroll: { x: 542, y: 292 }, view, scale: 1.5, edge: FRAME_EDGE },
        ),
    ).toEqual({ x: 400, y: 200 });
    expect(
        pixelOf(
            { x: 0, y: 0 },
            { scroll: { x: 0, y: 0 }, view, scale: 0.25, edge: NO_EDGE },
        ),
    ).toEqual({ x: 250, y: 100 });
    // The board is 332.75 px wide, and the map starts 7 px inside it.
    expect(
        pixelOf(
            { x: 0, y: 0 },
            { scroll: { x: 0, y: 0 }, view, scale: 0.25, edge: STRIP_EDGE },
        ),
    ).toEqual({ x: 240.625, y: 100 });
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

/** The free part of the board in the windows named, as Chrome lays the page out. */
describe('the room for the sign beside the board buttons', () => {
    it.each([
        // The buttons would lie over the top 5.8, 1.0 and 3.6 px of the plate.
        ['1280 x 720, whole map', 920, 468, 0.585, NO_EDGE, 3, 0, false],
        ['1366 x 768, whole map', 1006, 516, 0.645, NO_EDGE, 3, 0, false],
        ['768 x 1024, over a slip', 720, 482, 0.6, NO_EDGE, 2, 0, false],
        // The map stands lower there.
        ['768 x 1024', 720, 566, 0.6, NO_EDGE, 2, 0, true],
        ['1024 x 768', 664, 516, 0.5533, NO_EDGE, 3, 0, true],
        ['1280 x 720, detail view', 920, 468, 0.7667, NO_EDGE, 3, 0, true],
        ['1440 x 900', 962, 648, 0.757, FRAME_EDGE, 3, 21.2, true],
        ['1920 x 1080', 1442, 828, 1.1481, FRAME_EDGE, 3, 32.1, true],
        [
            '1920 x 1080, whole map',
            1442,
            828,
            0.9673,
            FRAME_EDGE,
            3,
            27.1,
            true,
        ],
        [
            'a wide one, with the map beside the buttons',
            1600,
            468,
            0.585,
            NO_EDGE,
            3,
            0,
            true,
        ],
    ])(
        'is told from the sizes, in %s',
        (_, width, height, scale, edge, count, inset, isClear) => {
            expect(
                isSignClear({ width, height }, scale, edge, count, {
                    x: inset,
                    y: inset,
                }),
            ).toBe(isClear);
        },
    );
});

describe('the board buttons beside the score track', () => {
    it.each([
        [
            '1920 x 1080, whole map',
            { width: 1442, height: 828 },
            0.967,
            FRAME_EDGE,
        ],
        ['1440 x 900', { width: 962, height: 648 }, 0.757, FRAME_EDGE],
        [
            '1920 x 950, at full size',
            { width: 1427, height: 698 },
            1,
            FRAME_EDGE,
        ],
        [
            '1920 x 1080, full width',
            { width: 1427, height: 828 },
            1427 / 1256,
            FRAME_EDGE,
        ],
        [
            '2560 x 1300, zoomed in',
            { width: 2067, height: 1048 },
            1.5,
            FRAME_EDGE,
        ],
        [
            'the strip, whole map',
            { width: 1080, height: 694 },
            0.81,
            STRIP_EDGE,
        ],
        [
            'the strip, full width',
            { width: 1065, height: 600 },
            1065 / 1331,
            STRIP_EDGE,
        ],
    ])(
        'lie on no space of it while the full width shows, at %s',
        (_, view, scale, edge) => {
            const inset = buttonInset(view, scale, edge);
            const end = Math.max(
                0,
                shownSize(edge).height * scale - view.height,
            );
            const covered = [0, end / 2, end].flatMap((top) => {
                const picture = {
                    scroll: { x: 0, y: top },
                    view,
                    scale,
                    edge,
                };

                return [0, 1, 2].flatMap((place) => {
                    const left =
                        inset.x + BUTTON_GAP + place * (BUTTON + BUTTON_GAP);
                    const upper = inset.y + BUTTON_GAP;

                    return scoreSpaces(edge).filter((space) => {
                        const { x, y } = pixelOf(space, picture);

                        return (
                            x < left + BUTTON &&
                            x + space.width * scale > left &&
                            y < upper + BUTTON &&
                            y + space.height * scale > upper
                        );
                    });
                });
            });

            expect(covered.map(({ space }) => space)).toEqual([]);
        },
    );

    it('keep their place without a frame, also beside a map in the middle', () => {
        expect(
            buttonInset({ width: 1600, height: 468 }, 0.585, NO_EDGE),
        ).toEqual({
            x: 0,
            y: 0,
        });
    });

    it('keep their place when the board is wider than its window', () => {
        expect(
            buttonInset({ width: 1427, height: 828 }, 1.5, FRAME_EDGE),
        ).toEqual({
            x: 0,
            y: 0,
        });
        expect(
            buttonInset({ width: 1427, height: 828 }, 1.14, FRAME_EDGE),
        ).toEqual({
            x: 0,
            y: 0,
        });
    });
});

describe('the zoom of the board', () => {
    const scales = (width: number, height: number, scrollbar = 0) =>
        fittingScales(
            { width, height },
            { width: width - scrollbar, height },
            FRAME_EDGE,
        );

    it('has steps in the order of their scale, with names for the two that follow the window', () => {
        expect(zoomSteps(scales(1442, 698)).map(({ zoom }) => zoom)).toEqual([
            'whole',
            1,
            'wide',
            1.5,
        ]);
        expect(zoomSteps(scales(2082, 1048)).map(({ zoom }) => zoom)).toEqual([
            1,
            'whole',
            1.5,
            'wide',
        ]);
        // One view, and its name is the one of the whole board.
        expect(zoomSteps(scales(962, 900)).map(({ zoom }) => zoom)).toEqual([
            'whole',
            1,
            1.5,
        ]);
    });

    it('follows the window by name, and keeps a number', () => {
        const fitting = scales(1442, 828, 15);

        expect(scaleOf('whole', fitting, 1442, FRAME_EDGE)).toBe(828 / 856);
        expect(scaleOf('wide', fitting, 1442, FRAME_EDGE)).toBe(1427 / 1256);
        expect(scaleOf(1, fitting, 1442, FRAME_EDGE)).toBe(1);
        expect(scaleOf(1.5, fitting, 1442, FRAME_EDGE)).toBe(1.5);
    });

    it('makes no number too wide only because of the scrollbar', () => {
        expect(scaleOf(1, scales(1260, 700), 1260, FRAME_EDGE)).toBe(1);
        expect(scaleOf(1, scales(1260, 700, 15), 1260, FRAME_EDGE)).toBe(
            1245 / 1256,
        );
        // It did not fit without one either.
        expect(scaleOf(1, scales(1250, 700, 15), 1250, FRAME_EDGE)).toBe(1);
    });
});
