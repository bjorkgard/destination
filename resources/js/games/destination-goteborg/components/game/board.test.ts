import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { TableSurface } from '@/components/table/table-surface';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap } from '@/types/game';
import type { TableLayout } from '../../lib/table-layout';
import type { Slip } from '../../lib/table-moment';
import { Board, BoardButtons, BoardDrawing, shownButtons } from './board';
import { FRAME } from '../../lib/board-view';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const map: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

const game = {
    results: null,
    events: [],
    view: {
        seat: 0,
        seats: [
            { score: 0, claims: [] },
            { score: 12, claims: [] },
        ],
    },
} as unknown as GameData;

const rules = {
    routePoints: { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15 },
    closedParallelSeats: 3,
    longestRouteBonus: 10,
    lastRoundCars: 3,
};

/** Without a browser the board has no size, so this is all but the drawing. */
function board(layout: TableLayout, slip: Slip | null = null): string {
    return renderToStaticMarkup(
        createElement(
            TableSurface,
            { lamp: { target: 'hand', pool: 'area', isDown: false } },
            createElement(Board, {
                ref: null,
                map,
                game,
                rules,
                layout,
                claimable: new Set<string>(),
                selectedRouteId: null,
                selectedStationId: null,
                isShaded: false,
                trips: [],
                slip,
                message: null,
                onTapStation: () => {},
                onTapRoutes: () => {},
                onTapEmpty: () => {},
                onOpenRoutes: () => {},
                onDrop: () => {},
            }),
        ),
    );
}

const namesIn = (html: string) =>
    [...html.matchAll(/<button[^>]* aria-label="([^"]*)"/g)].map(
        ([, name]) => name,
    );

const buttons = (
    layout: TableLayout,
    isOverview: boolean,
    isOnlyWholeMap = false,
) =>
    namesIn(
        renderToStaticMarkup(
            createElement(BoardButtons, {
                layout,
                isOverview,
                isOnlyWholeMap,
                isShaded: false,
                onZoomOut: () => {},
                onZoomIn: () => {},
                onShowWhole: () => {},
                onReturn: () => {},
                onOpenRoutes: () => {},
            }),
        ),
    );

describe('the buttons on the board', () => {
    it.each([
        ['wide', ['Zoom out', 'Zoom in', 'Show whole map']],
        ['wide-low', ['Zoom out', 'Zoom in', 'Show whole map', 'Routes']],
    ] as const)('are the same in both views in %s windows', (layout, names) => {
        expect(buttons(layout, true)).toEqual(names);
        expect(buttons(layout, false)).toEqual(names);
    });

    it.each(['tablet', 'tablet-low', 'side', 'phone'] as const)(
        'are one for the view and "Routes" in %s windows',
        (layout) => {
            expect(buttons(layout, true)).toEqual(['Zoom in', 'Routes']);
            expect(buttons(layout, false)).toEqual([
                'Show whole map',
                'Routes',
            ]);
        },
    );

    it.each([
        ['phone', 'route', 0],
        ['phone', 'keep_trips', 0],
        ['phone', 'pass', 2],
        ['tablet-low', 'route', 0],
        ['side', 'keep_trips', 0],
        ['side', 'route', 2],
        ['tablet', 'route', 2],
        ['wide', 'route', 3],
    ] as const)(
        'in a %s window with the slip "%s" are %i',
        (layout, slip, count) => {
            expect(namesIn(board(layout, slip))).toHaveLength(count);
        },
    );

    it.each(['phone', 'tablet-low', 'side'] as const)(
        'keep the way back to the whole map while trips are chosen in %s windows',
        (layout) => {
            expect(shownButtons(layout, 'keep_trips', false)).toBe('whole-map');
            expect(shownButtons(layout, 'keep_trips', true)).toBe('none');
        },
    );

    it('are only "Show whole map" there, also under the detail scale', () => {
        expect(buttons('phone', true, true)).toEqual(['Show whole map']);
        expect(buttons('phone', false, true)).toEqual(['Show whole map']);
    });

    it.each(['phone', 'tablet-low'] as const)(
        'all go for a picked route in %s windows',
        (layout) => {
            expect(shownButtons(layout, 'route', false)).toBe('none');
        },
    );
});

describe('the board on the table', () => {
    it('has the lamp of the table on its own ground', () => {
        const html = board('wide');

        expect(html.match(/data-lamp-ground/g)).toHaveLength(2);
        expect(html).toMatch(/<div class="[^"]*\bdark-board\b/);
    });

    it('comes to the keyboard before its buttons', () => {
        const html = board('phone');

        expect(html.indexOf('Map. Use the arrow keys to move.')).toBeLessThan(
            html.indexOf('<button'),
        );
    });

    it('has the score track on its edge in the detail view only', () => {
        const draw = (scale: number, frame: number) =>
            renderToStaticMarkup(
                createElement(
                    'svg',
                    null,
                    createElement(BoardDrawing, {
                        map,
                        game,
                        rules,
                        scale,
                        frame,
                        claimable: new Set<string>(),
                        selectedRouteId: null,
                        selectedStationId: null,
                        trips: [],
                    }),
                ),
            );

        expect(draw(0.757, FRAME)).toContain('>95</text>');
        expect(draw(0.6, FRAME)).not.toContain('>95</text>');
        expect(draw(0.757, 0)).not.toContain('>95</text>');
    });
});
