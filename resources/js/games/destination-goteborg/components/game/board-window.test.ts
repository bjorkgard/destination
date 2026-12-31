import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Size } from '@/lib/game';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap } from '@/types/game';
import { FRAME } from '../../lib/board-view';
import { Board } from './board';

type View = { zoom: unknown; centre: unknown };

const { page } = vi.hoisted(() => ({
    page: {
        frame: 0,
        outer: { width: 0, height: 0 },
        /** What a scrollbar takes from the width. */
        scrollbar: 0,
        view: { zoom: 'first', centre: null } as View,
        press: {} as Record<string, () => void>,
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

vi.mock('./use-frame', () => ({ useFrame: () => page.frame }));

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
            layout: 'wide',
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
        }),
    );
    const [, width] = html.match(
        /<div class="relative" style="width:([\d.]+)px;height:/,
    )!;
    const [, x, y] = html.match(
        /style="margin-inline-start:([\d.]+)(?:px)?;margin-top:([\d.]+)(?:px)?"/,
    )!;

    return {
        width: Number(width),
        inset: { x: Number(x), y: Number(y) },
        hasSign: html.includes('>Göteborg</text>'),
    };
}

function open(outer: Size, frame: number) {
    Object.assign(page, {
        outer,
        frame,
        scrollbar: 0,
        view: { zoom: 'whole', centre: null },
    });

    return look();
}

/** The corner of the map in the window, over a board that is higher than that. */
function cornerOfMap(width: number) {
    const frame = (FRAME * width) / 1256;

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
        expect(open({ width: 1442, height: 828 }, FRAME).hasSign).toBe(true);
        expect(open({ width: 920, height: 468 }, 0).hasSign).toBe(false);
    });

    it('has its buttons in the corner of the map while the full width shows, and of the window when it does not', () => {
        // Scale 1, which is not the widest that fits.
        open({ width: 1442, height: 698 }, FRAME);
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

    it('fits its width again when a scrollbar comes or goes, and when the window grows', () => {
        open({ width: 1442, height: 828 }, FRAME);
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
});
