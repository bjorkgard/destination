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
import { FRAME_EDGE, NO_EDGE, STRIP_EDGE } from '../../lib/board-view';
import type { Edge } from '../../lib/board-view';
import { CardBack } from './card-back';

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
function board(
    layout: TableLayout,
    slip: Slip | null = null,
    isGuide = false,
): string {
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
                isGuide,
                message: null,
                onTapStation: () => {},
                onTapRoutes: () => {},
                onTapEmpty: () => {},
                onOpenRoutes: () => {},
                onDrop: () => {},
                onWholeChange: () => {},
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
        ['board', ['Zoom out', 'Zoom in', 'Show whole map']],
        ['column', ['Zoom out', 'Zoom in', 'Show whole map']],
        ['wide', ['Zoom out', 'Zoom in', 'Show whole map']],
        ['wide-low', ['Zoom out', 'Zoom in', 'Show whole map', 'Routes']],
    ] as const)('are the same in both views in %s windows', (layout, names) => {
        expect(buttons(layout, true)).toEqual(names);
        expect(buttons(layout, false)).toEqual(names);
    });

    it('have "Routes" beside the cards on the board while the guide or offered trips take its place', () => {
        expect(namesIn(board('board'))).not.toContain('Routes');
        expect(namesIn(board('board', 'route'))).not.toContain('Routes');
        expect(namesIn(board('board', 'keep_trips'))).toContain('Routes');
        expect(namesIn(board('board', null, true))).toContain('Routes');
        // There it is among the piles.
        expect(namesIn(board('column', null, true))).not.toContain('Routes');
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
    });

    it('has colours of its own, and the card backs keep the dark ones', () => {
        const back = renderToStaticMarkup(
            createElement(CardBack, { kind: 'cards', count: 47 }),
        );

        expect(board('wide')).toMatch(/<div class="[^"]*\bgoteborg-board\b/);
        expect(board('wide')).not.toContain('dark-board');
        expect(back).toMatch(/^<span class="[^"]*\bdark-board\b/);
        expect(back).not.toContain('goteborg-board');
    });

    it('has no ground of its own, so that the table shows round the map without a seam', () => {
        const [, classes] = board('wide').match(
            /<div class="([^"]*\bgoteborg-board\b[^"]*)"/,
        )!;

        expect(classes.split(' ')).toContain('bg-transparent');
        expect(classes.split(' ')).toContain('bg-none!');
        expect(classes).not.toMatch(/(^| )bg-(felt|game-navy)/);
        expect(classes).not.toContain('game-navy');
    });

    it('comes to the keyboard before its buttons', () => {
        const html = board('phone');

        expect(html.indexOf('Map. Use the arrow keys to move.')).toBeLessThan(
            html.indexOf('<button'),
        );
    });

    it('has the score track on its edge in the detail view only', () => {
        const draw = (scale: number, edge: Edge) =>
            renderToStaticMarkup(
                createElement(
                    'svg',
                    null,
                    createElement(BoardDrawing, {
                        map,
                        game,
                        rules,
                        scale,
                        edge,
                        claimable: new Set<string>(),
                        selectedRouteId: null,
                        selectedStationId: null,
                        trips: [],
                    }),
                ),
            );

        expect(draw(0.757, FRAME_EDGE)).toContain('>95</text>');
        expect(draw(0.6, FRAME_EDGE)).not.toContain('>95</text>');
        expect(draw(0.757, NO_EDGE)).not.toContain('>95</text>');
    });

    it('has its shade and its score track out to the edge of the strip', () => {
        const html = renderToStaticMarkup(
            createElement(
                'svg',
                null,
                createElement(BoardDrawing, {
                    map,
                    game,
                    rules,
                    scale: 1,
                    edge: STRIP_EDGE,
                    claimable: new Set<string>(),
                    selectedRouteId: null,
                    selectedStationId: null,
                    trips: [],
                    isShaded: true,
                }),
            ),
        );

        expect(html).toMatch(
            /<rect x="-28" y="-28" width="1331" height="856" class="[^"]*fill-shade-down/,
        );
        expect(html).toContain('<text x="1289" y="20" dy="0.35em">30</text>');
    });

    it('has the score track under the shade of the board, numbers and markers', () => {
        const html = renderToStaticMarkup(
            createElement(
                'svg',
                null,
                createElement(BoardDrawing, {
                    map,
                    game,
                    rules,
                    scale: 1,
                    edge: FRAME_EDGE,
                    claimable: new Set<string>(),
                    selectedRouteId: null,
                    selectedStationId: null,
                    trips: [],
                    isShaded: true,
                }),
            ),
        );
        const { index: shade } = html.match(
            /<rect x="-28" y="-28" width="1256" height="856" class="[^"]*fill-shade-down/,
        )!;

        expect(html.indexOf('>95</text>')).toBeLessThan(shade!);
        // The markers of the two seats. No route is claimed, so no other lies on the board.
        expect(html.match(/<svg viewBox="0 0 24 24"/g)).toHaveLength(2);
        expect(html.lastIndexOf('<svg viewBox="0 0 24 24"')).toBeLessThan(
            shade!,
        );
    });

    it('has pale scrollbars, and a focus line that is both dark and white', () => {
        const [, classes] = board('wide').match(
            /<div role="region"[^>]* class="([^"]*)"/,
        )!;

        expect(classes.split(' ')).toContain('scheme-light');
        expect(classes.split(' ')).toContain('focus-visible:focus-table-inset');
        expect(classes).not.toContain('ring-white');
    });

    it('has a dark band under the white dashes of the guide', () => {
        const html = board('phone');

        expect(html).toContain('[--guide-pointer:white]');
        expect(html).toMatch(
            /<div class="[^"]*has-data-guide-pointer:shadow-\[0_0_0_8px_var\(--color-strip\)\][^"]*"><button/,
        );
    });
});
