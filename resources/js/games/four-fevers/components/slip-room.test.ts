import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { NO_PAUSE, tableMoment } from '../lib/moment';
import type { Picked } from '../lib/moment';
import { inRoom, seenBy } from '../lib/room-match.test-helper';
import { event } from '../lib/saved.test-helper';
import { buttonsOf, textOf } from '../rooms.test-helper';
import type { MatchEvent, Table } from '../types';
import type { Message } from '../use-match';
import { Result } from './result';
import { Seats } from './seats';
import { Sheets } from './sheets';
import { Slip } from './slip';
import { StatusLine, statusText } from './status-line';

vi.mock('@inertiajs/react', async () => {
    const { createElement: create } = await import('react');

    return {
        Link: ({ href, children }: { href: { url: string }; children: [] }) =>
            create('a', { href: href.url }, children),
    };
});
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

const nothing = () => {};

type Options = {
    events?: MatchEvent[];
    time?: number;
    hasPressedWait?: boolean;
    message?: Message;
    picked?: Picked;
};

function slip(table: Table, options: Options = {}): string {
    const events = options.events ?? table.match.events;
    const { slip: kind } = tableMoment({
        match: table.match,
        events,
        picked: options.picked ?? null,
        pause: NO_PAUSE,
        isSheetOpen: false,
        isMovePending: false,
        hasMessage: false,
        isTabHidden: false,
        ending: 'new',
    });

    return renderToStaticMarkup(
        createElement(Slip, {
            kind,
            table,
            events,
            picked: options.picked ?? null,
            choice: null,
            cards: [],
            sending: null,
            message: options.message ?? null,
            secondsLeft: null,
            time: options.time ?? null,
            hasPressedWait: options.hasPressedWait ?? false,
            onSend: nothing,
            onDiscard: nothing,
            onStop: nothing,
            onPick: nothing,
            onChoose: nothing,
            onPressCity: nothing,
            onClose: nothing,
            onWait: nothing,
            onPass: nothing,
            onBegin: nothing,
            onFold: nothing,
            onOpenSheet: nothing,
            onShowResult: nothing,
            onTryAgain: nothing,
            onCheck: nothing,
            onDismiss: nothing,
            onAskNow: nothing,
            onTakeSeat: nothing,
        }),
    ).replaceAll('&#x27;', "'");
}

const titleOf = (html: string) =>
    textOf(/<h2[^>]*id="slip-title".*?<\/h2>/s.exec(html)![0]).trim();

/** Ingrid asks the person for a card. */
const asked = inRoom('asked-for-card', { clock: { kind: 'answer', seat: 0 } });

describe('a question', () => {
    it('is the slip with the answers for the one who is asked, with their time', () => {
        const html = slip(asked, { time: 60 });

        // The timer is in the status line, so that there is only one.
        expect(html).not.toContain('role="timer"');

        expect(titleOf(html)).toBe('Ingrid asks for your Riga card');
        expect(textOf(html)).toContain('No answer is a no.');
        expect(textOf(html)).toContain('Time left 1:00');
        expect(buttonsOf(html)).toEqual(['No', 'Yes']);
    });

    it.each([
        ['who asked', 1, 'You asked Anna about the Riga card'],
        ['who only looks on', 2, 'Ingrid asked Anna about the Riga card'],
    ])('is a slip without buttons for the one %s', (_, seat, text) => {
        const { match } = asked;
        const three = {
            ...asked,
            match: {
                ...match,
                seats: [
                    ...match.seats,
                    { ...match.seats[1], name: 'Maximilian' },
                ],
            },
        };
        const html = slip(seenBy(three, seat), { time: 42 });

        expect(titleOf(html)).toBe('Waiting for Anna');
        expect(textOf(html)).toContain(text);
        expect(textOf(html)).toContain('No answer is a no.');
        expect(textOf(html)).toContain('0:42');
        expect(buttonsOf(html)).toEqual([]);
    });
});

it('a question to someone else says why a bot asks', () => {
    const table = inRoom('asked-for-card', {
        clock: { kind: 'answer', seat: 0 },
    });
    const events = table.match.events.map((one) =>
        one.type === 'share_asked'
            ? event('share_asked', {
                  ...one.data,
                  why: { kind: 'cure', fever: 'ember' },
              })
            : one,
    );
    const text = (options?: Options) => textOf(slip(seenBy(table, 1), options));

    expect(text({ events })).toContain(
        'You asked Anna about the Riga card. To cure Ember. No answer is a no.',
    );
    expect(text()).toContain(
        'You asked Anna about the Riga card. No answer is a no.',
    );
});

describe('a Forecast', () => {
    const own = inRoom('forecast-of-three', {
        clock: { kind: 'forecast', seat: 0 },
        forecastDraft: ['salvador', 'havana', 'denver'],
    });
    const other = seenBy(own, 1);
    const sheet = (table: Table, order: string[]) =>
        renderToStaticMarkup(
            createElement(Sheets, {
                sheet: { kind: 'forecast' },
                table,
                events: [],
                goals: null,
                order,
                choice: null,
                sending: null,
                message: null,
                time: 30,
                onTryAgain: nothing,
                onCheck: nothing,
                onDismiss: nothing,
                onClose: nothing,
                onCloseAutoFocus: nothing,
                onPressCity: nothing,
                onOrder: nothing,
                onChoose: nothing,
                onSend: nothing,
                onTakeBack: nothing,
                onShowProtected: nothing,
            }),
        );

    it('is ordered by its player, who sees their time in the sheet', () => {
        expect(buttonsOf(slip(own))).toEqual(['Order the cards']);

        const html = sheet(own, ['denver', 'havana', 'salvador']);

        expect(textOf(html)).toContain('0:30');
        expect(buttonsOf(html)).toContain('Lay them back');
        expect(textOf(html)).toMatch(/1\. Denver.*2\. Havana.*3\. Salvador/);
    });

    it('can be seen by the others as it is laid, and not changed', () => {
        expect(titleOf(slip(other))).toBe('Anna orders the infection cards');
        expect(buttonsOf(slip(other))).toEqual(['See the cards']);

        const html = sheet(other, []);

        expect(textOf(html)).toMatch(/1\. Salvador.*2\. Havana.*3\. Denver/);
        expect(buttonsOf(html)).toEqual([]);
    });
});

it('a hand over the limit says to the others whom the match waits for', () => {
    const own = inRoom('over-the-limit', {
        clock: { kind: 'discard', seat: 0 },
    });

    expect(titleOf(slip(own))).toBe('8 cards, the limit is 7');
    expect(titleOf(slip(seenBy(own, 1)))).toBe('Waiting for Anna to discard');
});

describe('a pause for an event', () => {
    const holder = (clock: object, canWait = true) =>
        inRoom('turn-of-bot', {
            holders: [0],
            canWait,
            clock: { seat: null, kind: 'pause', ...clock },
        });

    it('offers "Wait" and "Do not play" in the turn of a bot, with the time', () => {
        const html = slip(holder({}), { time: 20 });

        expect(titleOf(html)).toBe('You can play an event now');
        expect(textOf(html)).toContain('0:20');
        expect(buttonsOf(html)).toEqual([
            'Choose an event',
            'Wait',
            'Do not play',
            'Close',
        ]);
    });

    it('has nothing to say no to in the turn of a person, who goes on when they like', () => {
        expect(buttonsOf(slip(holder({ seat: 1, kind: 'turn' })))).toEqual([
            'Choose an event',
            'Wait',
            'Close',
        ]);
    });

    it('waits for whoever pressed "Wait", until they play or say no', () => {
        const html = slip(holder({ seat: 0, kind: 'event' }, false), {
            hasPressedWait: true,
            time: 30,
        });

        expect(textOf(html)).toContain('The match waits for you.');
        expect(buttonsOf(html)).toEqual(['Choose an event', 'Do not play']);
    });

    it('tells the others whom the match waits for', () => {
        const html = slip(
            seenBy(holder({ seat: 0, kind: 'event' }, false), 1),
            { time: 12 },
        );

        expect(titleOf(html)).toBe('Waiting for Anna');
        expect(textOf(html)).toContain('0:12');
        expect(buttonsOf(html)).toEqual([]);
    });
});

describe('the slip when the match begins', () => {
    const html = slip(inRoom('start'));

    it('has the own role, who starts and why, and the Epidemic cards', () => {
        expect(titleOf(html)).toBe('You are the Quarantine Specialist');
        expect(textOf(html)).toContain('Protects the city');
        expect(textOf(html)).toContain(
            'You start, with the city card that has the most people.',
        );
        expect(textOf(html)).toMatch(/[456] Epidemic cards are in the match\./);
        expect(buttonsOf(html)).toEqual(['To the table']);
    });

    it('has the portrait of the own role', () => {
        expect(html.match(/data-picture="[^"]+"/g)).toEqual([
            'data-picture="quarantine-specialist"',
        ]);
    });

    it('names another who starts', () => {
        const table = inRoom('start');
        const events = table.match.events.map((one) =>
            one.type === 'game_started'
                ? event('game_started', { ...one.data, startingSeat: 1 })
                : one,
        );

        expect(textOf(slip(table, { events }))).toContain(
            'Ingrid starts, with the city card that has the most people.',
        );
    });

    it('grows with the window, as the list of actions does', () => {
        const heights = (markup: string) => markup.match(/ max-h-\S+/g);

        expect(heights(html)).toEqual(
            heights(slip(inRoom('scientist'), { picked: { kind: 'actions' } })),
        );
        expect(heights(html)).not.toEqual(heights(slip(asked)));
    });

    it('is not there later', () => {
        expect(slip(inRoom('start', { events: [] }))).toBe('');
    });
});

describe('a message', () => {
    const say = (message: Message) => {
        const html = slip(inRoom('scientist'), { message });

        return [textOf(html).trim(), buttonsOf(html)];
    };

    it.each<[Message, string, string[]]>([
        ['too_late', 'The answer came too late.', ['OK']],
        ['lost', 'Connection lost. Trying again…', ['Try now']],
        [
            'seat_held',
            'A bot plays for you. If it still has your seat at the end, the match does not count as a win for you.',
            ['Take back my seat'],
        ],
        [
            { note: 'Anna said no. Nothing was used.' },
            'Anna said no. Nothing was used.',
            ['OK'],
        ],
    ])('%j says so, with the way on', (message, text, buttons) => {
        const [said, pressed] = say(message);

        expect(said).toContain(text);
        expect(pressed).toEqual(buttons);
    });
});

describe('the seats', () => {
    const seats = (table: Table, seconds: number | null = null) =>
        renderToStaticMarkup(
            createElement(Seats, { ...table, seconds, onOpen: nothing }),
        );

    it('have the time on the one that the match waits for', () => {
        const [, first, second] = seats(
            inRoom('start', { clock: { seat: 1 } }),
            75,
        ).split('<button');

        expect(textOf(`<${first}`)).not.toContain('1:15');
        expect(textOf(`<${second}`)).toContain('1:15');
        expect(second).toContain('aria-current');
    });

    it('lay the shape flat with a bot sign where a bot plays for someone', () => {
        const table = inRoom('start');
        const html = seats({
            ...table,
            match: {
                ...table.match,
                seats: table.match.seats.map((seat, index) => ({
                    ...seat,
                    heldByBot: index === 1,
                })),
            },
        });

        expect([...html.matchAll(/data-flat/g)]).toHaveLength(1);
        expect(html).toMatch(/aria-label="Ingrid \(Bot is playing\), /);
        expect([...seats(table).matchAll(/data-flat/g)]).toHaveLength(0);
    });
});

describe('the status line', () => {
    it.each<[string, Table, string, string]>([
        ['a person', inRoom('turn-of-bot'), "Ingrid's turn", '4 actions left'],
        ['the asked', asked, "Ingrid's turn", 'Ingrid asks you'],
        ['the asker', seenBy(asked, 1), 'Your turn', 'Waiting for Anna'],
        [
            'a Forecast of another',
            seenBy(
                inRoom('forecast-of-three', {
                    clock: { kind: 'forecast', seat: 0 },
                }),
                1,
            ),
            "Anna's turn",
            'Anna orders the infection cards',
        ],
        [
            'another over the limit',
            seenBy(
                inRoom('over-the-limit', {
                    clock: { kind: 'discard', seat: 0 },
                }),
                1,
            ),
            "Anna's turn",
            'Waiting for Anna to discard',
        ],
        [
            'an event of another',
            seenBy(
                inRoom('turn-of-bot', { clock: { kind: 'event', seat: 0 } }),
                1,
            ),
            'Your turn',
            'Waiting for Anna',
        ],
        [
            'a turn that a bot finishes for the person',
            inRoom('start', {
                botTurn: 0,
                clock: { kind: 'bot', endsAt: null },
            }),
            'Your turn',
            'A bot finishes your turn',
        ],
        [
            'a turn that a bot finishes for another',
            seenBy(
                inRoom('start', {
                    botTurn: 0,
                    clock: { kind: 'bot', endsAt: null },
                }),
                1,
            ),
            "Anna's turn (bot)",
            '4 actions left',
        ],
        [
            'a turn that a bot finishes, while someone has pressed "Wait"',
            inRoom('start', { botTurn: 0, clock: { kind: 'event', seat: 1 } }),
            'Your turn',
            'A bot finishes your turn',
        ],
    ])('of %s says so', (_, { match, rules }, title, line) => {
        expect(statusText(match, rules)).toEqual({ title, line });
    });

    it('has the time for a screen reader', () => {
        const table = inRoom('start');
        const html = renderToStaticMarkup(
            createElement(StatusLine, {
                ...table,
                seconds: 61,
                onOpenSince: nothing,
                onLeave: nothing,
            }),
        );

        expect(html).toMatch(/role="timer"[^>]*>[^<]*Time left 1:01/);
    });
});

it('the result says that a held seat gives no win, and leads to a new room', () => {
    const table = inRoom('won');
    const result = (heldByBot: boolean) =>
        textOf(
            renderToStaticMarkup(
                createElement(Result, {
                    table: {
                        ...table,
                        match: {
                            ...table.match,
                            seats: table.match.seats.map((seat) => ({
                                ...seat,
                                heldByBot,
                            })),
                        },
                    },
                    events: table.match.events,
                    onSeeBoard: nothing,
                }),
            ),
        );
    const text =
        'A bot had your seat at the end, so the match does not count as a win for you.';

    expect(result(true)).toContain(text);
    expect(result(false)).not.toContain(text);
});
