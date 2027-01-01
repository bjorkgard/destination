import { isValidElement } from 'react';
import type { MouseEvent, ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { draw, leave } from '../fakes.test-helper';
import { edgeNamePlaces } from '../lib/city-picture';
import { BOARD, wholeScale } from '../lib/map-view';
import { saved } from '../lib/saved.test-helper';
import type { MapView } from './use-map-view';
import { useMapView } from './use-map-view';
import { WorldMap } from './world-map';

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../fakes.test-helper')).hooks,
}));

/** The window, the part of it that the board has, and whether the style sheet shows the whole board there. */
type Window = {
    width: number;
    height: number;
    board: { width: number; height: number };
    showsBoard: boolean;
};

/** How far down the row of numbers can be pressed in the close view, as the style sheet says. */
const ROW = 52;

const [WIDE, LOW, PHONE]: Window[] = [
    {
        width: 1366,
        height: 768,
        board: { width: 870, height: 580 },
        showsBoard: true,
    },
    {
        width: 1280,
        height: 720,
        board: { width: 798, height: 532 },
        showsBoard: true,
    },
    {
        width: 375,
        height: 812,
        board: { width: 375, height: 448 },
        showsBoard: false,
    },
];

const table = saved('start', { pieces: {}, stations: [] });
const cityAt = (id: string) => table.map.cities.find((city) => city.id === id)!;

let shown: Window;
let scroll: { scrollLeft: number; scrollTop: number };
let resized: (() => void)[];
let view: MapView;
let press: (event: MouseEvent) => void;
let pressed: string[] | null;
let goal: Parameters<typeof useMapView>[2];
let mapClass: string;

beforeEach(() => {
    scroll = { scrollLeft: 0, scrollTop: 0 };
    resized = [];
    pressed = null;
    goal = null;
    vi.stubGlobal('window', {
        matchMedia: (query: string) => globalThis.matchMedia(query),
    });
    // What the style sheet sets on the map.
    vi.stubGlobal('getComputedStyle', () => ({
        getPropertyValue: (name: string) =>
            shown.showsBoard
                ? { '--shows-board': '1', 'scroll-padding-top': `${ROW}px` }[
                      name
                  ]
                : { '--shows-board': '', 'scroll-padding-top': 'auto' }[name],
    }));
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches:
            [...query.matchAll(/min-(width|height): (\d+)px/g)].every(
                ([, side, least]) =>
                    shown[side as 'width' | 'height'] >= Number(least),
            ) && query.includes('min-'),
        addEventListener: () => {},
        removeEventListener: () => {},
    }));
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(private tell: (sizes: unknown[]) => void) {}

            observe() {
                const measure = () => this.tell([{ contentRect: shown.board }]);

                resized.push(measure);
                measure();
            }

            disconnect() {}
        },
    );
    vi.stubGlobal(
        'Image',
        class {
            decode = () => new Promise<void>(() => {});
        },
    );
});

afterEach(() => {
    leave();
    vi.unstubAllGlobals();
});

function find(at: unknown): ReactElement<Record<string, unknown>> | undefined {
    if (Array.isArray(at)) {
        return at.map(find).find((found) => found !== undefined);
    }

    if (!isValidElement<Record<string, unknown>>(at)) {
        return undefined;
    }

    return 'onClick' in at.props ? at : find(at.props.children);
}

function render() {
    const page = draw(() => {
        view = useMapView(table.map, 'goteborg', goal, 0);
        view.scroller.current ??= {
            get scrollLeft() {
                return scroll.scrollLeft;
            },
            get scrollTop() {
                return scroll.scrollTop;
            },
            // As far as there is something to scroll to.
            scrollTo: ({ left, top }: { left: number; top: number }) => {
                const { width, height } = view.part;
                const { above, below } = view.space;
                const within = (at: number, most: number) =>
                    Math.max(0, Math.min(at, most));

                scroll = {
                    scrollLeft: within(
                        left,
                        width * view.scale - shown.board.width,
                    ),
                    scrollTop: within(
                        top,
                        above +
                            height * view.scale +
                            below -
                            shown.board.height,
                    ),
                };
            },
        } as unknown as HTMLDivElement;

        return WorldMap({
            table,
            news: null,
            replays: 0,
            onPlay: () => {},
            view,
            marks: new Map(),
            picked: null,
            isShaded: false,
            onPress: (cityIds) => {
                pressed = cityIds;
            },
            onOpen: () => {},
        });
    });

    const region = find(page)!;

    press = region.props.onClick as typeof press;
    mapClass = region.props.className as string;
}

function resize(to: Window) {
    shown = to;
    resized.forEach((tell) => tell());
    render();
}

/** Presses the window where a point of the board is, so many pixels from the corner of the map in both directions. */
function pressOn(x: number, y: number, isOnPlace = false) {
    const { part, scale, space } = view;
    const corner = {
        x:
            Math.max(0, shown.board.width - part.width * scale) / 2 -
            scroll.scrollLeft,
        y: space.above - scroll.scrollTop,
    };

    press({
        target: { closest: () => (isOnPlace ? {} : null) },
        currentTarget: {
            querySelector: () => ({ getBoundingClientRect: () => corner }),
        },
        clientX: corner.x + x,
        clientY: corner.y + y,
    } as unknown as MouseEvent);

    return pressed;
}

const pressOnCity = (id: string) =>
    pressOn(
        (cityAt(id).x - view.part.left) * view.scale,
        cityAt(id).y * view.scale,
    );

const BOTH_SIDES = ['anchorage', 'guayaquil', 'sapporo', 'auckland'];

function expectEachSide() {
    for (const id of BOTH_SIDES) {
        expect(pressOnCity(id)).toEqual([id]);
    }
}

it('means the city under it at both sides of the map, before and after a zoom, another crop and another size', () => {
    resize(WIDE);
    expect(view.part.left).toBe(-75);
    expectEachSide();

    view.toggle();
    render();
    expect(view.isWhole).toBe(false);
    expect(scroll.scrollLeft).toBeGreaterThan(0);
    expectEachSide();

    // Close, in a window that shows the middle only.
    resize(PHONE);
    expect(view.part.left).toBe(0);
    expectEachSide();

    view.toggle();
    render();
    expectEachSide();

    resize(LOW);
    expect(view.part.left).toBe(-75);
    expectEachSide();
});

it('shows the own city in the middle of a close view, in the board and in its middle', () => {
    for (const size of [WIDE, PHONE]) {
        resize(size);
        view.toggle();
        render();

        const { x } = cityAt('goteborg');

        expect(
            (x - view.part.left) * view.scale - scroll.scrollLeft,
        ).toBeCloseTo(size.board.width / 2);
        view.toggle();
        leave();
        resized = [];
    }
});

it('means no city on a deck, a track or a fever', () => {
    resize(WIDE);

    expect(pressOn(200, 200, true)).toBeNull();
    expect(pressOn(200, 200)).toEqual(expect.any(Array));
});

it.each([
    ['1366 x 768', WIDE],
    ['1280 x 720', LOW],
])('means the city of each of the six names at the edge, at %s', (_, size) => {
    resize(size);

    for (const { cityId, side, x, middle } of edgeNamePlaces(
        table.map,
        view.scale,
        view.part,
    )) {
        const inside = side === 'left' ? 15 : -15;

        expect(
            pressOn(x + inside - view.part.left * view.scale, middle),
        ).toEqual([cityId]);
    }
});

it('shows the whole board where the style sheet does', () => {
    for (const [showsBoard, left] of [
        [true, -75],
        [false, 0],
    ] as const) {
        resize({ ...WIDE, showsBoard });

        expect(view.part.left).toBe(left);
    }
});

/** How far a city lies from the upper edge of what shows. */
const heightOf = (id: string) =>
    view.space.above + cityAt(id).y * view.scale - scroll.scrollTop;

it('has free room for the row of numbers over the close map, and none over the whole one', () => {
    resize(WIDE);
    expect(view.space.above).toBe(0);

    view.toggle();
    render();
    scroll.scrollTop = 0;

    expect(view.space.above).toBe(ROW);

    for (const id of ['goteborg', 'reykjavik', 'helsinki']) {
        expect(pressOnCity(id)).toEqual([id]);
        expect(heightOf(id)).toBeGreaterThan(ROW + 54 * view.scale);
    }

    resize(PHONE);
    expect(view.space.above).toBe(0);
});

const pick = (cityId: string, fromId: string) => {
    goal = { cityId, fromId };
    render();
    render();
};

/** With the highest pawn or piece that can stand there. */
function expectClear(id: string) {
    expect(heightOf(id)).toBeGreaterThan(ROW + 54 * view.scale - 0.01);
    expect(heightOf(id)).toBeLessThanOrEqual(WIDE.board.height - 24);
}

it('shows both ends of a near picked move under the row of numbers', () => {
    resize(WIDE);
    view.toggle();
    render();
    pick('tunis', 'helsinki');

    expectClear('tunis');
    expectClear('helsinki');
});

it('keeps the map close for a far pick, also after it and after the whole map', () => {
    resize(WIDE);
    const least = wholeScale(WIDE.board, BOARD) * 1.25;
    view.toggle();
    render();
    pick('cape-town', 'helsinki');

    expect(view.scale).toBeGreaterThanOrEqual(least);
    expectClear('cape-town');

    goal = null;
    render();
    render();
    expect(view.scale).toBeGreaterThanOrEqual(least);

    view.toggle();
    render();
    view.toggle();
    render();
    expect(view.scale).toBeGreaterThanOrEqual(least);
});

it('leaves as much room to scroll as the row of numbers is high', () => {
    resize(WIDE);

    // The style sheet is not read here, so the class of the map stands for it: 4 px for each step.
    const [, steps] = /four-fevers-board:scroll-pt-(\d+)/.exec(mapClass) ?? [];

    expect(Number(steps) * 4).toBe(ROW);
});
