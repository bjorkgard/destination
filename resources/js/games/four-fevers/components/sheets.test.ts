import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { event, saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import type { Message } from '../use-match';
import { Sheets, moved } from './sheets';
import type { Sheet } from './sheets';

// The real one draws in a portal, which has no place in static markup.
vi.mock('@/components/table/sheet-dialog', () => ({
    SheetDialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
        open ? children : null,
    SheetDialogContent: ({
        title,
        children,
    }: {
        title: string;
        children: ReactNode;
    }) => createElement('div', {}, createElement('h2', {}, title), children),
}));

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function sheet(
    name: string,
    open: Sheet,
    changes: Partial<Match> = {},
    goals: Map<string, 'free' | 'card'> | null = null,
    message: Message | null = null,
) {
    const table = saved(name, changes);

    return renderToStaticMarkup(
        createElement(Sheets, {
            sheet: open,
            table,
            events: table.match.events,
            goals,
            order: table.match.forecast ?? [],
            choice: null,
            sending: null,
            message,
            onTryAgain: () => {},
            onCheck: () => {},
            onDismiss: () => {},
            onClose: () => {},
            onCloseAutoFocus: () => {},
            onPressCity: () => {},
            onOrder: () => {},
            onChoose: () => {},
            onSend: () => {},
            onTakeBack: () => {},
        }),
    );
}

const plain = (html: string) =>
    html
        .replaceAll(/<[^>]*>/g, ' ')
        .replaceAll('&#x27;', "'")
        .replaceAll(/\s+/g, ' ')
        .trim();

describe('the sheets', () => {
    it('Cities has every city with what it holds and where it leads', () => {
        const html = sheet('start', { kind: 'cities' });

        expect(html.match(/<button/g)).toHaveLength(48);
        expect(plain(html)).toContain('You are here');
        expect(html.match(/Linked to/g)).toHaveLength(48);
    });

    it('Cities has only what can be chosen while something asks for a city', () => {
        const html = sheet(
            'start',
            { kind: 'cities' },
            {},
            new Map([['riga', 'free']]),
        );

        expect(html.match(/<button/g)).toHaveLength(1);
    });

    it('a player has the role, the cards by name and the other hands below', () => {
        const table = saved('stored-event');
        const html = plain(sheet('stored-event', { kind: 'player', seat: 1 }));

        expect(html.indexOf(table.match.seats[1].name)).toBe(0);
        expect(html).toContain('Contingency Planner');
        expect(html).toContain('Airlift');
    });

    it('the tracks, the fevers and the piles say what their numbers mean', () => {
        expect(plain(sheet('start', { kind: 'tracks' }))).toMatch(
            /The next epidemic makes it/,
        );
        expect(plain(sheet('second-epidemic', { kind: 'fevers' }))).toContain(
            'Cities with 3 pieces: Perth',
        );
        expect(
            plain(sheet('second-epidemic', { kind: 'player-cards' })),
        ).toMatch(/Epidemic cards: \d of 5 left/);
        expect(
            plain(sheet('second-epidemic', { kind: 'infection-cards' })),
        ).toContain('Left: 4');
    });

    it('what happened since the last move stands in order, each with its sentence', () => {
        const html = sheet(
            'start',
            { kind: 'since' },
            {
                events: ['riga', 'cebu'].map((cityId) =>
                    event('turn_started', { seat: cityId === 'riga' ? 1 : 0 }),
                ),
            },
        );

        expect(html.match(/<li/g)).toHaveLength(2);
        expect(plain(html)).toMatch(/turn .*Your turn$/);
        expect(
            plain(sheet('start', { kind: 'since' }, { events: [] })),
        ).toContain('Nothing has happened yet');
    });

    it('the turn lists the actions that are taken, over what happened since the last move', () => {
        const html = sheet('two-actions', { kind: 'since' });

        expect(plain(html)).toMatch(
            /^This turn You treated Glass in Göteborg and took away 2 You moved to Helsinki Take back Since your last move /,
        );
        expect(html.match(/<ol/g)).toHaveLength(2);
    });

    it('the turn has "Take back" only while the server allows it', () => {
        const turn = (name: string, changes: Partial<Match> = {}) =>
            plain(sheet(name, { kind: 'since' }, changes));

        expect(turn('start')).toContain('No action taken yet');
        expect(turn('start')).not.toContain('Take back');
        // In the turn of a bot that waits for the person.
        const ofBot = turn('turn-of-bot', {
            taken: [
                event('fever_treated', {
                    seat: 1,
                    cityId: 'riga',
                    fever: 'moss',
                    pieces: 1,
                }),
            ],
        });

        expect(ofBot).toContain('This turn Ingrid treated Moss in Riga');
        expect(ofBot).not.toContain('Take back');
        // To stop before any action can be taken back too.
        expect(turn('before-the-draw', { taken: [] })).toContain(
            'No action taken yet Take back',
        );
        expect(
            plain(sheet('two-actions', { kind: 'since' }, {}, null, 'expired')),
        ).not.toContain('Take back');
    });

    it('a Forecast has the cards with "Up" and "Down", and says which is turned first', () => {
        const html = sheet('forecast-of-three', { kind: 'forecast' });

        expect(html.match(/aria-label="Up: /g)).toHaveLength(3);
        expect(html.match(/aria-label="Down: /g)).toHaveLength(3);
        expect(plain(html)).toContain('Turned first');
        expect(plain(html)).toContain('Lay them back');
    });

    it('Resilient Population chooses no card', () => {
        const html = sheet('epidemic-in-turn-of-bot', {
            kind: 'resilient-population',
        });

        expect(html.match(/type="radio"/g)).toHaveLength(2);
        expect(html).not.toContain('checked');
        expect(html).toMatch(/aria-disabled="true".*Take it out of the match/);
    });
});

describe('a failure', () => {
    const forecast = (message: Message) =>
        sheet('forecast-of-three', { kind: 'forecast' }, {}, null, message);

    it('is told in the sheet, with the way on over the cards that stay', () => {
        const html = forecast('not_sent');

        expect(html).toContain('role="alert"');
        expect(plain(html)).toMatch(
            /Your move did not arrive\. Try again .*Lay them back/,
        );
    });

    it('leaves nothing to send when the match cannot be reached any more', () => {
        expect(plain(forecast('expired'))).not.toContain('Lay them back');
        expect(
            plain(
                sheet(
                    'epidemic-in-turn-of-bot',
                    { kind: 'resilient-population' },
                    {},
                    null,
                    'expired',
                ),
            ),
        ).not.toContain('Take it out');
    });
});

it('moves a card one place, and no further than the ends', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moved(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
});
