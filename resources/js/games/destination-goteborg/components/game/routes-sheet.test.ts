import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap, Phase, Rules } from '@/types/game';
import { RoutesSheet } from './routes-sheet';
import type { RouteFilter } from './routes-sheet';

// A portal needs a page. Here the sheet is drawn in place.
vi.mock('@radix-ui/react-dialog', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    Portal: ({ children }: { children: ReactNode }) => children,
}));

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const rules: Rules = {
    routePoints: { 1: 1, 2: 2 },
    closedParallelSeats: 3,
    longestRouteBonus: 10,
    lastRoundCars: 3,
};

const map: GameMap = {
    stations: ['Alfa', 'Beta', 'Gamma'].map((name, index) => ({
        id: name[0].toLowerCase(),
        name,
        x: index * 100,
        y: 100,
    })),
    routes: [
        ['a', 'b'],
        ['b', 'g'],
        ['a', 'g'],
    ].map(([from, to]) => ({
        id: `${from}-${to}`,
        from,
        to,
        length: 1,
        type: '3',
        parallel: null,
    })),
    trips: [],
};

function markup({
    claimable = ['a-b'],
    filter = null,
    phase = 'choose_action',
    isRoom = false,
    note,
    isOpen = true,
    onSelect = () => {},
}: {
    claimable?: string[];
    filter?: RouteFilter;
    phase?: Phase;
    isRoom?: boolean;
    note?: string;
    isOpen?: boolean;
    /** Null while nothing can be picked. */
    onSelect?: (() => void) | null;
} = {}): string {
    const game = {
        isRoom,
        results: null,
        legalActions: isRoom ? [] : [{ kind: 'draw_blind' }],
        seats: [{ name: 'You' }, { name: 'Anna' }],
        view: {
            seat: 0,
            phase,
            cards: [],
            seats: [
                { carsLeft: 45, claims: [] },
                { carsLeft: 45, claims: [{ routeId: 'b-g' }] },
            ],
        },
    } as unknown as GameData;

    return renderToStaticMarkup(
        createElement(RoutesSheet, {
            game,
            map,
            rules,
            claimable: new Set(claimable),
            filter,
            deadline: null,
            note,
            isOpen,
            onSelect: onSelect ?? undefined,
            onShowAll: () => {},
            onClose: () => {},
            onCloseAutoFocus: () => {},
        }),
    );
}

const rows = (html: string) =>
    [...html.matchAll(/id="route-row-([^"]+)"/g)].map(([, id]) => id);

describe('the sheet of routes', () => {
    it('lists the routes you can claim, and has a way to all that are open', () => {
        const html = markup();

        expect(html).toContain('Routes you can claim (1)');
        expect(rows(html)).toEqual(['a-b']);
        expect(html).toContain('Show all open routes');
    });

    it('says a whole row in its name', () => {
        expect(markup()).toContain(
            'aria-label="Alfa to Beta, Line 3, 1 car, 1 point"',
        );
    });

    it('says why the list is empty', () => {
        expect(markup({ claimable: [] })).toContain(
            'You cannot pay for any route yet. Draw more cards.',
        );
        expect(markup({ claimable: [], isRoom: true })).toContain(
            'Wait for your turn.',
        );
    });

    it.each<[Phase, string]>([
        ['choose_trips', 'Choose your trips first.'],
        ['choose_second_card', 'You can claim routes on your next turn.'],
    ])('has no list in %s', (phase, text) => {
        const html = markup({ phase });

        expect(html).toContain(text);
        expect(rows(html)).toEqual([]);
    });

    it('lists every route of the place that was pressed on the board, also claimed ones', () => {
        const html = markup({ filter: { stationId: 'b' } });

        expect(html).toContain('Routes from Beta');
        expect(rows(html).toSorted()).toEqual(['a-b', 'b-g']);
        expect(html).toContain('claimed by Anna');
        expect(html).toContain('>Show all<');
    });

    it('lists the routes that lie close to each other', () => {
        const html = markup({ filter: { routeIds: ['a-g', 'a-b'] } });

        expect(html).toContain('Routes here');
        expect(rows(html).toSorted()).toEqual(['a-b', 'a-g']);
    });

    it('only tells the facts while nothing can be picked', () => {
        const html = markup({
            phase: 'choose_trips',
            filter: { routeIds: ['a-b'] },
            onSelect: null,
        });

        expect(html).toContain('Routes here');
        expect(html).toContain('Alfa to Beta, Line 3, 1 car, 1 point');
        expect(html.match(/Alfa – Beta/g)).toHaveLength(1);
        expect(html).not.toContain('Beta – Gamma');
        // "Show all" and the cross.
        expect(html.match(/<button/g)).toHaveLength(2);
    });

    it('repeats what the guide says, which it covers', () => {
        const html = markup({ note: 'Claim a route.' });

        expect(html.indexOf('Claim a route.')).toBeLessThan(
            html.indexOf('route-row-'),
        );
        expect(html).toContain('Claim a route.');
    });

    it('is not there while it is closed', () => {
        expect(markup({ isOpen: false })).toBe('');
    });
});
