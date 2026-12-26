import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { TypeBadge } from '@/components/game/badges';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap, Phase, Rules } from '@/types/game';
import { RoutesSheet, isListed } from './routes-sheet';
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
    onSelect?: ((routeId: string) => void) | null;
} = {}): string {
    return renderToStaticMarkup(
        createElement(
            RoutesSheet,
            sheetProps({
                claimable,
                filter,
                phase,
                isRoom,
                note,
                isOpen,
                onSelect,
            }),
        ),
    );
}

function sheetProps({
    claimable,
    filter,
    phase,
    isRoom,
    note,
    isOpen,
    onSelect,
}: {
    claimable: string[];
    filter: RouteFilter;
    phase: Phase;
    isRoom: boolean;
    note?: string;
    isOpen: boolean;
    onSelect: ((routeId: string) => void) | null;
}): Parameters<typeof RoutesSheet>[0] {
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

    return {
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
    };
}

/** Presses the first row. The parts that are given `onSelect` are called as they are, inside a render for their state. */
function pressRow(props: Parameters<typeof RoutesSheet>[0]): void {
    const find = (node: ReactNode): ReactElement | undefined => {
        if (Array.isArray(node)) {
            return node.map(find).find((found) => found !== undefined);
        }

        if (!isValidElement<{ children?: ReactNode }>(node)) {
            return undefined;
        }

        if (node.type === 'button') {
            return node;
        }

        return typeof node.type === 'function' && 'onSelect' in node.props
            ? find((node.type as (props: object) => ReactNode)(node.props))
            : find(node.props.children);
    };

    renderToStaticMarkup(
        createElement(() => {
            (
                find(RoutesSheet(props)) as ReactElement<{
                    onClick: () => void;
                }>
            ).props.onClick();

            return null;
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
        // The guide points at it.
        expect(html).toContain('data-show-all');
        expect(markup()).not.toContain('data-show-all');
    });

    it('lists the routes that lie close to each other', () => {
        const html = markup({ filter: { routeIds: ['a-g', 'a-b'] } });

        expect(html).toContain('Routes here');
        expect(rows(html).toSorted()).toEqual(['a-b', 'a-g']);
    });

    it.each<[string, RouteFilter, string[]]>([
        ['without a filter', null, ['a-b', 'b-g', 'a-g']],
        ['for a station', { stationId: 'g' }, ['b-g', 'a-g']],
        ['for some routes', { routeIds: ['a-b'] }, ['a-b']],
    ])('knows which routes it has %s', (_, filter, ids) => {
        expect(
            map.routes
                .filter((route) => isListed(route, filter))
                .map(({ id }) => id),
        ).toEqual(ids);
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

    it('tells the page which route was pressed', () => {
        const onSelect = vi.fn();

        pressRow(
            sheetProps({
                claimable: ['a-b'],
                filter: null,
                phase: 'choose_action',
                isRoom: false,
                isOpen: true,
                onSelect,
            }),
        );

        expect(onSelect).toHaveBeenCalledExactlyOnceWith('a-b');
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

describe('the badge of a route in the list', () => {
    it.each([
        ['1', 'round'],
        [null, 'round'],
        ['ferry', 'square'],
    ] as const)('of type %s is %s', (type, shape) => {
        expect(
            renderToStaticMarkup(createElement(TypeBadge, { type })),
        ).toContain(shape === 'round' ? 'rx="14"' : 'rx="6"');
    });
});
