import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Size } from '@/lib/game';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap } from '@/types/game';
import {
    FRAME,
    FRAME_EDGE,
    NO_EDGE,
    STRIP_EDGE,
    shownSize,
} from '../../lib/board-view';
import type { Edge } from '../../lib/board-view';
import type { TableLayout } from '../../lib/table-layout';
import { Board } from './board';

type View = { zoom: unknown; centre: unknown };

const { page } = vi.hoisted(() => ({
    page: {
        edge: { frame: 0, strip: 0 } as Edge,
        layout: 'wide' as TableLayout,
        cards: undefined as ((scale: number) => ReactNode) | undefined,
        outer: { width: 0, height: 0 },
        /** What a scrollbar takes from the width. */
        scrollbar: 0,
        view: { zoom: 'first', centre: null } as View,
        press: {} as Record<string, () => void>,
        tellWhole: vi.fn(),
    },
}));

// Without a browser: the board gets the size of its window from here, and keeps the view that its buttons choose.
vi.mock('react', async (importOriginal) => {
    const react = await importOriginal<typeof import('react')>();
    const inner = () => ({
        width: page.outer.width - page.scrollbar,
        height: page.outer.height,
    });

    return {
        ...react,
        useRef: (first: unknown) => ({
            current:
                first === null
                    ? {
                          scrollLeft: 0,
                          scrollTop: 0,
                          clientWidth: inner().width,
                          clientHeight: inner().height,
                      }
                    : first,
        }),
        // A static render runs no effects. This is the one that tells the page.
        useLayoutEffect: (effect: () => void, reads: unknown[] = []) => {
            if (reads.includes(page.tellWhole)) {
                effect();
            }
        },
        useState: (first: unknown) => {
            const [kept, keep] = react.useState(first);
            const isObject = typeof kept === 'object' && kept !== null;

            if (isObject && 'zoom' in kept) {
                return [page.view, (next: View) => (page.view = next)];
            }

            if (!isObject || !('width' in kept)) {
                return [kept, keep];
            }

            // The size inside the scrollbar comes first, and is the first value of the outer one.
            return [kept.width === 0 ? inner() : page.outer, keep];
        },
    };
});

vi.mock('./use-table-layout', () => ({ useBoardEdge: () => page.edge }));

vi.mock('@/components/table/tactile-button', () => ({
    TactileButton: ({
        'aria-label': name,
        onClick,
        children,
    }: {
        'aria-label': string;
        onClick: () => void;
        children: ReactNode;
    }) => {
        page.press[name] = onClick;

        return children;
    },
}));

const map: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

const game = {
    results: null,
    events: [],
    view: { seat: 0, seats: [{ score: 0, claims: [] }] },
} as unknown as GameData;

/** Draws the board, and reads how wide it is, where its buttons stand and if it has the sign. */
function look() {
    page.press = {};

    const html = renderToStaticMarkup(
        createElement(Board, {
            ref: null,
            map,
            game,
            rules: {
                routePoints: { 1: 1 },
                closedParallelSeats: 3,
                longestRouteBonus: 10,
                lastRoundCars: 3,
            },
            layout: page.layout,
            cards: page.cards,
            claimable: new Set<string>(),
            selectedRouteId: null,
            selectedStationId: null,
            isShaded: false,
            trips: [],
            slip: null,
            message: null,
            onTapStation: () => {},
            onTapRoutes: () => {},
            onTapEmpty: () => {},
            onOpenRoutes: () => {},
            onDrop: () => {},
            onWholeChange: page.tellWhole,
        }),
    );
    const [, width] = html.match(
        /<div class="relative" style="width:([\d.]+)px;height:/,
    )!;
    const [, x, y] = html.match(
        /style="margin-inline-start:([\d.]+)(?:px)?;margin-top:([\d.]+)(?:px)?"/,
    )!;

    return {
        html,
        width: Number(width),
        inset: { x: Number(x), y: Number(y) },
        hasSign: html.includes('>Göteborg</text>'),
    };
}

function open(outer: Size, edge: Edge) {
    Object.assign(page, {
        outer,
        edge,
        layout: 'wide',
        scrollbar: 0,
        view: { zoom: 'whole', centre: null },
    });

    return look();
}

/** The corner of the map in the window, over a board that is higher than that. */
function cornerOfMap(width: number) {
    const frame = (FRAME * width) / shownSize(page.edge).width;

    return {
        x: expect.closeTo(
            (page.outer.width - page.scrollbar - width) / 2 + frame,
            5,
        ),
        y: expect.closeTo(frame, 5),
    };
}

beforeEach(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

describe('the board in its window', () => {
    it('has the sign only where the buttons leave it free', () => {
        expect(open({ width: 1442, height: 828 }, FRAME_EDGE).hasSign).toBe(
            true,
        );
        expect(open({ width: 920, height: 468 }, NO_EDGE).hasSign).toBe(false);
    });

    it('has its buttons in the corner of the map while the full width shows, and of the window when it does not', () => {
        // Scale 1, which is not the widest that fits.
        open({ width: 1442, height: 698 }, FRAME_EDGE);
        page.press['Zoom in']();
        page.scrollbar = 15;

        const atOne = look();

        expect(atOne.width).toBe(1256);
        expect(atOne.inset).toEqual(cornerOfMap(1256));

        // The full width, and then more than that.
        page.press['Zoom in']();

        const atWide = look();

        expect(atWide.width).toBeCloseTo(1427, 5);
        expect(atWide.inset).toEqual(cornerOfMap(atWide.width));

        page.press['Zoom in']();

        expect(look()).toMatchObject({ width: 1884, inset: { x: 0, y: 0 } });
    });

    it('gives every part the strip when the board has one', () => {
        const { html, width, inset } = open(
            { width: 1080, height: 694 },
            STRIP_EDGE,
        );

        expect(width).toBeCloseTo((694 / 856) * 1331, 5);
        expect(inset).toEqual(cornerOfMap(width));
        // The two of the ground, and the one of the drawing.
        expect(html.match(/viewBox="-28 -28 1331 856"/g)).toHaveLength(3);
        expect(html).toContain('>99</text>');
    });

    it('has the cards beside the drawing that takes taps, from the corner of the map and at its scale', () => {
        page.cards = (scale) =>
            createElement('button', { id: 'card' }, `at ${scale}`);

        const { html, width } = open({ width: 1080, height: 694 }, STRIP_EDGE);
        const zoomedIn = (page.press['Zoom in'](), look());

        page.cards = undefined;

        const scale = width / 1331;
        const before = html.slice(0, html.indexOf('<button id="card"'));

        expect(html).toContain(`>at ${scale}</button>`);
        expect(zoomedIn.html).toContain('>at 1</button>');
        // The drawing has ended, so a press on a card is no tap on the map.
        expect(before).toContain('role="img"');
        expect(before.match(/<svg/g)).toHaveLength(
            before.match(/<\/svg>/g)!.length,
        );
        expect(before).toMatch(
            new RegExp(
                `<div class="[^"]*absolute[^"]*" style="left:${FRAME * scale}px;top:${FRAME * scale}px">$`,
            ),
        );
        // They move with the board: only its buttons come after what scrolls.
        expect(html.indexOf('id="card"')).toBeLessThan(
            html.indexOf('margin-inline-start:'),
        );
    });

    it('leaves the place of a scrollbar free on its right with the seats there, also where that lies over the page', () => {
        page.layout = 'column';
        Object.assign(page, {
            outer: { width: 1080, height: 617 },
            edge: FRAME_EDGE,
            scrollbar: 0,
            view: { zoom: 'first', centre: null },
        });

        const over = look();

        page.scrollbar = 15;

        const beside = look();
        const corner = {
            x: expect.closeTo((FRAME * 1065) / 1256, 5),
            y: expect.closeTo((FRAME * 1065) / 1256, 5),
        };

        expect(over.width).toBeCloseTo(1065, 5);
        expect(over.inset).toEqual(corner);
        expect(over.html).toContain('padding-inline-end:15px');
        expect(beside.width).toBeCloseTo(1065, 5);
        expect(beside.inset).toEqual(corner);
        expect(beside.html).toContain('padding-inline-end:0');
    });

    it('fits its width again when a scrollbar comes or goes, and when the window grows', () => {
        open({ width: 1442, height: 828 }, FRAME_EDGE);
        page.press['Zoom in']();

        expect(look().width).toBeCloseTo(1442, 5);

        page.scrollbar = 15;

        const beside = look();

        expect(beside.width).toBeCloseTo(1427, 5);
        expect(beside.inset).toEqual(cornerOfMap(beside.width));

        page.scrollbar = 0;

        expect(look().width).toBeCloseTo(1442, 5);

        page.outer = { width: 1500, height: 828 };

        expect(look().width).toBeCloseTo(1500, 5);
    });

    it('tells the page if all of it shows, whatever was pressed last', () => {
        const isWhole = () => {
            look();

            return page.tellWhole.mock.lastCall![0];
        };

        open({ width: 1080, height: 694 }, STRIP_EDGE);

        expect(isWhole()).toBe(true);

        page.press['Zoom in']();

        expect(isWhole()).toBe(false);

        // The window grows until all of the same scale has room, and is made smaller again.
        page.outer = { width: 1560, height: 920 };

        expect(isWhole()).toBe(true);

        page.outer = { width: 1080, height: 694 };

        expect(isWhole()).toBe(false);

        page.press['Show whole map']();

        expect(isWhole()).toBe(true);
    });
});
