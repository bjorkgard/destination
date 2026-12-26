import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { TripPins } from '@/components/game/board-shapes';
import { findTrip, markedTrips } from '@/lib/game';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap } from '@/types/game';
import { PARALLEL_SHIFT } from '../../lib/board-view';
import type { TableLayout } from '../../lib/table-layout';
import { Ticket, TicketStack } from './ticket';
import { OfferedTrips } from './trip-chooser';
import { TripsSheet } from './trips-sheet';

// A portal needs a page. Here the sheet is drawn in place.
vi.mock('@radix-ui/react-dialog', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    Portal: ({ children }: { children: ReactNode }) => children,
}));

const map: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

const IDS = map.trips.map(({ id }) => id);

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function game(
    trips: string[],
    completedTripIds: string[] = [],
    offeredTrips: string[] = [],
): GameData {
    return {
        completedTripIds,
        results: null,
        legalActions: [{ kind: 'keep_trips', tripIds: offeredTrips }],
        view: { trips, offeredTrips, phase: 'choose_action' },
    } as unknown as GameData;
}

/** The letters on the tickets, in the order they lie. */
function lettersIn(html: string): string[] {
    return [...html.matchAll(/data-letter=""[^>]*>([^<]+)</g)].map(
        ([, letter]) => letter,
    );
}

function pinLetters(position: GameData): string[] {
    const html = renderToStaticMarkup(
        createElement(
            'svg',
            null,
            createElement(TripPins, {
                trips: markedTrips(position, map, [], null),
                map,
                parallelShift: PARALLEL_SHIFT,
                markers: new Map(),
                scale: 1,
                isOverview: true,
            }),
        ),
    );

    return [...html.matchAll(/<text[^>]*>([^<]+)</g)]
        .map(([, letter]) => letter)
        .toSorted();
}

const sheet = (position: GameData) =>
    renderToStaticMarkup(
        createElement(TripsSheet, {
            game: position,
            map,
            shownTripId: null,
            isOpen: true,
            onToggle: () => {},
            onClose: () => {},
            onCloseAutoFocus: () => {},
        }),
    );

describe('a ticket', () => {
    const trip = findTrip(map, IDS[0]);
    const markup = (isCompleted: boolean) =>
        renderToStaticMarkup(
            createElement(Ticket, { trip, map, letter: 'A', isCompleted }),
        );

    it('has the letter, both stations, the points and a map with every station', () => {
        const html = markup(false);

        expect(lettersIn(html)).toEqual(['A']);
        expect(html).toContain(`${trip.points} points`);
        expect(html.match(/<circle/g)).toHaveLength(34 + 2);
        expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
        expect(html).not.toContain('Completed');
    });

    it('has brass and says so when the trip is completed', () => {
        expect(markup(true)).toContain('bg-brass');
        expect(markup(true)).toContain('Completed');
    });
});

it('has the same letter as the two pins of its trip', () => {
    const position = game(IDS.slice(0, 5), [IDS[1]]);

    expect(lettersIn(sheet(position)).toSorted()).toEqual([
        'A',
        'B',
        'C',
        'D',
        'E',
    ]);
    // B is completed.
    expect(pinLetters(position)).toEqual([
        'A',
        'A',
        'C',
        'C',
        'D',
        'D',
        'E',
        'E',
    ]);
});

it('lies last when its trip is completed, in the list and in the stack', () => {
    const position = game(IDS.slice(0, 3), [IDS[0]]);
    const stack = renderToStaticMarkup(
        createElement(TicketStack, {
            game: position,
            map,
            layout: 'wide',
            onOpen: () => {},
        }),
    );

    expect(lettersIn(sheet(position)).at(-1)).toBe('A');
    expect(lettersIn(stack).at(-1)).toBe('A');
});

// Added by gstack-ship coverage audit.
// Value: protects=unfinished tickets lie with the most points first; fails_when=the points sort is dropped or turned around;
// why_new=the test above covers only completed last; seam=none; no_claim=none beyond protects
it('lies with the most points first', () => {
    const [least, most] = map.trips
        .toSorted((a, b) => a.points - b.points)
        .filter((trip, index, all) => trip.points !== all[index - 1]?.points)
        .map(({ id }) => id);

    expect(lettersIn(sheet(game([least, most])))).toEqual(['B', 'A']);
});

// Added by gstack-ship coverage audit.
// Value: protects=a ticket's button says its letter first, as the pins show it; fails_when=the letter leaves the name or
// belongs to another trip; why_new=only the printed letter was checked; seam=none; no_claim=not a real screen reader
it('says the letter first in the name of its button', () => {
    const html = sheet(game(IDS.slice(0, 2)));
    const names = [...html.matchAll(/aria-label="(\w+): /g)].map(
        ([, letter]) => letter,
    );

    expect(names).toEqual(lettersIn(html));
    expect(names.toSorted()).toEqual(['A', 'B']);
});

describe.each([
    ['tickets', false],
    ['rows', true],
])('the offered trips as %s', (_, isRows) => {
    const markup = (selectedTripIds: string[] = [], isSending = false) =>
        renderToStaticMarkup(
            createElement(OfferedTrips, {
                game: game(IDS.slice(0, 2), [], IDS.slice(2, 5)),
                map,
                selectedTripIds,
                isRows,
                isSending,
                onToggle: () => {},
            }),
        );

    it('go on after the letters of the held trips', () => {
        const html = markup();

        expect(lettersIn(html)).toEqual(['C', 'D', 'E']);
        expect(html.match(/data-lamp="offer"/g)).toHaveLength(1);

        for (const id of IDS.slice(2, 5)) {
            expect(html).toContain(`data-trip="${id}"`);
        }
    });

    it('have the points and a box that tells whether they are kept', () => {
        const html = markup([IDS[3]]);
        const states = [
            ...html.matchAll(/role="checkbox" aria-checked="(\w+)"/g),
        ].map(([, state]) => state);

        expect(html).toContain(`${findTrip(map, IDS[2]).points} points`);
        expect(states).toEqual(['false', 'true', 'false']);
    });

    it('cannot be changed while they are being sent', () => {
        expect(markup()).not.toContain('aria-disabled');
        expect(markup([], true).match(/aria-disabled="true"/g)).toHaveLength(3);
    });
});

describe('the stack', () => {
    const markup = (count: number, layout: TableLayout = 'wide') =>
        renderToStaticMarkup(
            createElement(TicketStack, {
                game: game(IDS.slice(0, count)),
                map,
                layout,
                onOpen: () => {},
            }),
        );

    it('names each ticket that shows, and the number of the others, for the light of a completed trip', () => {
        expect(
            [...markup(5).matchAll(/data-ticket="([^"]*)"/g)].map(
                ([, id]) => id,
            ),
        ).toEqual(
            IDS.slice(0, 5)
                .toSorted(
                    (a, b) => findTrip(map, b).points - findTrip(map, a).points,
                )
                .slice(0, 3),
        );
        expect(markup(5)).toMatch(/data-tickets="".*data-more=""/s);
        expect(markup(3)).not.toContain('data-more');
    });

    it('shows three edges and counts the rest', () => {
        expect(lettersIn(markup(3))).toHaveLength(3);
        expect(markup(3)).not.toContain('>+');
        expect(lettersIn(markup(5))).toHaveLength(3);
        expect(markup(5)).toContain('>+2<');
        expect(markup(5)).toContain(
            'aria-label="Your trips (0 of 5 completed)"',
        );
    });

    it('is one edge with a count in its small place on a phone on its side', () => {
        expect(lettersIn(markup(3, 'side'))).toHaveLength(1);
        expect(markup(3, 'side')).toContain('>+2<');
        expect(markup(1, 'side')).not.toContain('>+');
    });

    it('is a dashed place without trips', () => {
        expect(markup(0)).toMatch(/border-dashed[^>]*>No trips</);
        expect(markup(0)).not.toContain('<button');
    });
});
