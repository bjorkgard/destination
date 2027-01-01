import { createElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { NO_PAUSE, tableMoment } from '../lib/moment';
import type { Picked } from '../lib/moment';
import { SAVED, event, saved } from '../lib/saved.test-helper';
import type { Match, MatchEvent } from '../types';
import type { Message } from '../use-match';
import { Slip } from './slip';
import { Pawn } from './pawn';
import { Station } from './station';

vi.mock('@inertiajs/react', async () => {
    const { createElement: create } = await import('react');

    return {
        Link: ({ href, children }: { href: { url: string }; children: [] }) =>
            create('a', { href: href.url }, children),
    };
});

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

type Options = {
    picked?: Picked;
    choice?: string;
    cards?: string[];
    changes?: Partial<Match>;
    sending?: number;
    message?: Message;
    secondsLeft?: number;
    hasPressedWait?: boolean;
    hasShowAgain?: boolean;
};

function slip(name: string, options: Options = {}): string {
    const table = saved(name, options.changes);
    const { match } = table;
    const picked = options.picked ?? null;
    const { slip: kind } = tableMoment({
        match,
        events: match.events,
        picked,
        pause: NO_PAUSE,
        isSheetOpen: false,
        isMovePending: false,
        hasMessage: false,
        isTabHidden: false,
        ending: 'new',
    });
    const nothing = () => {};

    return renderToStaticMarkup(
        createElement(Slip, {
            kind,
            table,
            events: match.events,
            picked,
            choice: options.choice ?? null,
            cards: options.cards ?? [],
            sending: options.sending ?? null,
            message: options.message ?? null,
            secondsLeft: options.secondsLeft ?? null,
            hasPressedWait: options.hasPressedWait ?? false,
            onSend: nothing,
            onDiscard: nothing,
            onStop: nothing,
            onPick: nothing,
            onChoose: nothing,
            onPressCity: nothing,
            onClose: nothing,
            onWait: nothing,
            onFold: nothing,
            onShowAgain: options.hasShowAgain ? nothing : undefined,
            onOpenSheet: nothing,
            onShowResult: nothing,
            onTryAgain: nothing,
            onCheck: nothing,
            onDismiss: nothing,
        }),
    );
}

const plain = (html: string) =>
    html
        .replaceAll(/<[^>]*>/g, ' ')
        .replaceAll('&#x27;', "'")
        .replaceAll(/\s+/g, ' ')
        .trim();

/** The buttons in order, with a mark on those that wait. */
const buttons = (html: string) =>
    [...html.matchAll(/<button(.*?)>(.*?)<\/button>/g)].map(
        ([, attributes, inside]) =>
            `${attributes.includes('aria-disabled="true"') ? '(waits) ' : ''}${plain(inside)}`,
    );

/** What an icon draws, whatever its size and place. */
const shapeOf = (icon: ReactElement) =>
    /<path.*?>/.exec(renderToStaticMarkup(icon))![0];

const title = (html: string) => plain(/<h2.*?<\/h2>/.exec(html)![0]);
const radios = (html: string) => [...html.matchAll(/type="radio"/g)].length;

describe('every slip', () => {
    it.each(SAVED)('of %s names itself by its title', (name) => {
        const html = slip(name);

        if (html !== '') {
            expect(html).toContain('aria-labelledby="slip-title"');
            expect(html).toMatch(/<h2 id="slip-title" tabindex="-1"/i);
            expect(title(html)).not.toBe('');
        }
    });
});

describe('a journey', () => {
    const riga = (name: string, options: Options = {}) =>
        slip(name, {
            ...options,
            picked: { kind: 'city', cityId: 'riga', pawn: null },
        });

    it('has every way with its price, the cheapest chosen, and one button', () => {
        const html = slip('six-cards-for-cure', {
            picked: {
                kind: 'city',
                cityId: saved('six-cards-for-cure').match.legalActions.flatMap(
                    (action) =>
                        action.kind === 'move' && action.way === 'direct-flight'
                            ? [action.cityId]
                            : [],
                )[0],
                pawn: null,
            },
        });

        expect(buttons(html)).toEqual(['Fly there', 'Close']);
        expect(plain(html)).toMatch(/1 action/);
        expect(plain(html)).toMatch(/Direct flight, \S+ card/);
    });

    it('has the facts and no button where the pawn cannot go', () => {
        const html = riga('quiet-night');

        expect(title(html)).toBe('Riga');
        expect(buttons(html)).toEqual(['Close']);
    });

    it("never chooses the card for the Operations Expert's flight", () => {
        const picked = {
            kind: 'city',
            cityId: 'cebu',
            pawn: null,
            way: 'station-flight',
        } satisfies Picked;
        const card = saved('operations-expert').match.legalActions.flatMap(
            (action) =>
                action.kind === 'move' && action.way === 'station-flight'
                    ? [action.card!]
                    : [],
        )[0];

        expect(buttons(slip('operations-expert', { picked }))).toContain(
            '(waits) Fly there',
        );
        expect(
            buttons(slip('operations-expert', { picked, choice: card })),
        ).toContain('Fly there');
    });
});

describe('the actions', () => {
    it('ask which fever, and name it on the button', () => {
        const html = slip('six-cards-for-cure', { picked: { kind: 'treat' } });

        expect(radios(html)).toBe(3);
        expect(html.match(/<input type="radio"[^>]*checked=""/g)).toHaveLength(
            1,
        );
        expect(buttons(html)[0]).toMatch(/^Treat /);
    });

    it('show the house on the field of the stations to move, and on no other', () => {
        const house = shapeOf(createElement(Station));
        const html = slip('six-stations', { picked: { kind: 'build' } });
        const paying = slip('operations-expert', {
            picked: {
                kind: 'city',
                cityId: 'cebu',
                pawn: null,
                way: 'station-flight',
            },
        });

        expect(html).toMatch(
            /<svg[^>]*aria-hidden="true"[^>]*><path d="M12 1L/,
        );
        expect(html).toContain(house);
        expect(html).toContain('<option value="goteborg">Göteborg</option>');
        expect(radios(paying)).toBeGreaterThan(0);
        expect(paying).not.toContain(house);
    });

    it('do not choose a trade or a station, but the one card that pays for building is no choice', () => {
        expect(
            buttons(slip('researcher', { picked: { kind: 'share' } }))[0],
        ).toMatch(/^\(waits\)/);
        expect(
            buttons(slip('six-stations', { picked: { kind: 'build' } }))[0],
        ).toBe('(waits) Move it here');
        expect(
            buttons(
                slip('six-stations', {
                    picked: { kind: 'build' },
                    choice: saved('six-stations').match.stations[0],
                }),
            )[0],
        ).toBe('Move it here');
        expect(
            buttons(slip('stored-event', { picked: { kind: 'build' } }))[0],
        ).toBe('Build here');
    });

    it('name whom to ask for a card', () => {
        const [trade] = saved('beside-researcher').match.legalActions.flatMap(
            (action, place) =>
                action.kind === 'share_knowledge' ? [place] : [],
        );

        expect(
            buttons(
                slip('beside-researcher', {
                    picked: { kind: 'share' },
                    choice: String(trade),
                }),
            )[0],
        ).toMatch(/^Ask /);
    });

    it('wait with a cure until the right number of cards is chosen', () => {
        const cure = (cards: string[]) =>
            slip('six-cards-for-cure', { picked: { kind: 'cure' }, cards });
        const action = saved('six-cards-for-cure').match.legalActions.find(
            ({ kind }) => kind === 'find_cure',
        );
        const paying = action?.kind === 'find_cure' ? action.cards : [];

        expect(buttons(cure(paying))[0]).toBe('Use these 5 cards');
        expect(plain(cure(paying))).toMatch(/You keep \S+\./);
        expect(buttons(cure(paying.slice(1)))[0]).toMatch(/^\(waits\)/);
        expect(plain(cure(paying.slice(1)))).toContain('Choose 1 more');
    });

    it('ask before the turn ends early', () => {
        const html = slip('start', {
            picked: { kind: 'stop' },
            changes: { actionsLeft: 2 },
        });

        expect(title(html)).toBe('Stop with 2 actions left?');
        expect(buttons(html)).toEqual(['End actions and draw', 'Close']);
    });

    it('list the pawns for the Dispatcher, and the events for the Contingency Planner', () => {
        const pawns = slip('dispatcher', { picked: { kind: 'role' } });

        expect(buttons(pawns).length).toBeGreaterThan(1);
        expect(plain(pawns)).toContain(saved('dispatcher').match.seats[1].name);

        const events = slip('contingency-planner', {
            picked: { kind: 'role' },
        });

        expect(radios(events)).toBe(2);
        expect(buttons(events)[0]).toBe('(waits) Put it on my card');
    });

    it('stand as rows in the list where that is no part of the table', () => {
        const html = slip('start', { picked: { kind: 'actions' } });

        // The title names the slip, so the list in it does not say the same again.
        expect(title(html)).toBe('What you can do now');
        expect(html).not.toContain('aria-label="What you can do now"');
        expect(buttons(html)).toHaveLength(6);
    });
});

describe('the actions that are taken', () => {
    const actions = (name: string) =>
        slip(name, { picked: { kind: 'actions' } });

    it('stand first on the slip with the actions, with the way back', () => {
        expect(plain(actions('two-actions'))).toMatch(
            /^What you can do now You treated Glass in Göteborg and took away 2 You moved to Helsinki by boat Take back Treat a fever/,
        );
        expect(buttons(actions('two-actions'))[0]).toBe('Take back');
    });

    it('leave no trace before the first one', () => {
        expect(buttons(actions('start'))).not.toContain('Take back');
        expect(actions('start')).not.toContain('<ol');
    });
});

describe('a press that can mean several cities', () => {
    it('names them, and chooses none', () => {
        const html = slip('start', {
            picked: {
                kind: 'cities',
                cityIds: ['riga', 'prague'],
                before: null,
            },
        });

        expect(buttons(html)).toEqual(['Riga', 'Prague', 'Close']);
    });
});

describe('an event', () => {
    const played = (
        name: string,
        picked: Extract<Picked, { kind: 'event' }>,
        choice?: string,
    ) => slip(name, { picked, choice });

    it('shows the pawn and the symbol of the role beside each name, for the Dispatcher too, and says no more', () => {
        for (const [name, picked, names] of [
            [
                'dispatcher',
                { kind: 'role' },
                ['Ingrid in Porto', 'Maximilian in Tunis'],
            ],
            [
                'turn-of-bot',
                { kind: 'event', event: 'airlift', cityId: null },
                ['You in Göteborg', 'Ingrid in Riga'],
            ],
        ] satisfies [string, Picked, string[]][]) {
            const { seats } = saved(name).match;
            const html = slip(name, { picked });
            const inside = [
                ...html.matchAll(/<button.*?>(.*?)<\/button>/g),
            ].map(([, text]) => text);

            for (const text of names) {
                const button = inside.find((one) => plain(one) === text)!;
                const seat = seats.findIndex((one) =>
                    text.startsWith(one.name),
                );

                expect(button).toContain(
                    shapeOf(createElement(Pawn, { seat })),
                );
                expect(button).toContain(`data-role="${seats[seat].role}"`);
                expect(button).not.toMatch(/<svg(?![^>]*aria-hidden="true")/);
            }
        }
    });

    it('has the pawns in two equal columns, and a long name takes two lines at most', () => {
        const long = 'W'.repeat(20);
        const { seats } = saved('dispatcher').match;
        const html = slip('dispatcher', {
            picked: { kind: 'role' },
            changes: { seats: seats.map((seat) => ({ ...seat, name: long })) },
        });
        const [, grid] = /<div class="([^"]*)"><button/.exec(html)!;

        expect(grid.split(' ')).toEqual(
            expect.arrayContaining(['grid', 'w-full', 'grid-cols-2']),
        );
        // The name breaks inside and ends after two lines, and only for the eye.
        expect(html).toMatch(
            new RegExp(`<span class="line-clamp-2 wrap-anywhere">${long}<`),
        );
        // "in" stands with the city, and not with the name.
        expect(html).toContain('<span class="block">in Tunis</span>');
    });

    it('asks for the pawn, then for the city, and then flies', () => {
        const airlift = {
            kind: 'event',
            event: 'airlift',
            cityId: null,
        } as const;

        expect(buttons(played('turn-of-bot', airlift))).toHaveLength(3);
        expect(
            plain(played('turn-of-bot', { ...airlift, pawn: null })),
        ).toContain('Press a city on the map');
        expect(
            buttons(
                played('turn-of-bot', {
                    ...airlift,
                    pawn: null,
                    cityId: 'cebu',
                }),
            )[0],
        ).toBe('Fly there');
    });

    it('never chooses the station that Government Grant moves', () => {
        const grant = {
            kind: 'event',
            event: 'government-grant',
            cityId: 'cebu',
        } as const;

        expect(buttons(played('researcher', grant))[0]).toBe('Build here');
        expect(buttons(played('six-stations', grant))[0]).toBe(
            '(waits) Move it here',
        );
        expect(
            buttons(
                played(
                    'six-stations',
                    grant,
                    saved('six-stations').match.stations[2],
                ),
            )[0],
        ).toBe('Move it here');
    });

    it('that needs no choice has its one button', () => {
        expect(
            buttons(
                played('turn-of-bot', {
                    kind: 'event',
                    event: 'one-quiet-night',
                    cityId: null,
                }),
            ),
        ).toEqual(['Play it', 'Close']);
    });

    it('is chosen in a list when there are several', () => {
        expect(
            buttons(slip('turn-of-bot', { picked: { kind: 'events' } })).map(
                (text) => text.replace(/ (Move|The) .*/, ''),
            ),
        ).toEqual(['Airlift', 'One Quiet Night', 'Close']);
    });
});

describe('the pauses', () => {
    it("offer the events in a bot's turn, with the time that is left", () => {
        const html = slip('turn-of-bot', { secondsLeft: 17 });

        expect(title(html)).toBe('You can play an event now');
        expect(buttons(html)).toEqual([
            'Choose an event',
            'Wait',
            'Go on',
            'Close',
        ]);
        expect(plain(html)).toContain('17 seconds left');
    });

    it('give the reason of a bot also when its move made several events', () => {
        const [first, ...others] = saved('turn-of-bot').match.events;
        const events = [
            { ...first, data: { ...first.data, why: { kind: 'danger' } } },
            ...others,
        ] as MatchEvent[];
        const told =
            'Ingrid laid back the infection cards: Salvador, Havana and Denver';

        expect(plain(slip('turn-of-bot', { changes: { events } }))).toContain(
            `${told}. To slow the fevers down.`,
        );
        expect(plain(slip('turn-of-bot'))).toContain(told);
        expect(plain(slip('turn-of-bot'))).not.toContain('To slow');
    });

    it.each(['turn-of-bot', 'epidemic-in-turn-of-bot'])(
        'say that the match waits, and "Do not play" lets it go on: %s',
        (name) => {
            const before = slip(name, { secondsLeft: 17 });
            const after = slip(name, { hasPressedWait: true });

            expect(buttons(before)).toContain('Wait');
            expect(buttons(before)).not.toContain('Do not play');
            expect(plain(before)).not.toContain('The match waits for you.');

            expect(buttons(after).slice(1)).toEqual(['Do not play', 'Close']);
            expect(plain(after)).toContain('The match waits for you.');
            expect(plain(after)).not.toContain('left');
        },
    );

    it('say no such thing on the own turn, where nobody waits', () => {
        const html = slip('chain-of-outbreaks', { hasPressedWait: true });

        expect(buttons(html)).toContain('Turn card 2 of 2');
        expect(buttons(html)).not.toContain('Do not play');
        expect(plain(html)).not.toContain('The match waits for you.');
    });

    it('let every step go on at once, also one that goes on by itself', () => {
        expect(buttons(slip('second-epidemic'))).toEqual([
            'Go on to the second epidemic',
        ]);
    });

    it('tell what an epidemic has done and what comes next', () => {
        const html = slip('epidemic-in-turn-of-bot');

        expect(title(html)).toBe('Epidemic');
        expect(plain(html)).toContain('now 2 cards');
        expect(plain(html)).toContain('Perth: 3 Static');
        expect(html.match(/data-step="done"/g)).toHaveLength(2);
        expect(html.match(/data-step="next"/g)).toHaveLength(1);
        expect(buttons(html)).toContain('Play Resilient Population');

        const second = slip('second-epidemic');

        expect(title(second)).toBe('Epidemic 1 of 2');
        expect(second.match(/data-step="done"/g)).toHaveLength(3);
        expect(plain(second)).toContain('Perth: filled to 3, then outbreak');
    });

    it('show an epidemic as a dark card, with a mark of its own for each step', () => {
        const marks = (html: string) =>
            [...html.matchAll(/data-mark="([^"]+)"/g)].map(([, mark]) => mark);
        const html = slip('epidemic-in-turn-of-bot');

        expect(marks(html)).toEqual(['rate', 'hit', 'reshuffle']);
        expect(marks(slip('second-epidemic'))).toEqual(marks(html));
        // A page that was loaded after it does not know the city.
        expect(
            marks(slip('second-epidemic', { changes: { events: [] } })),
        ).toEqual(['rate', 'reshuffle']);
        // In forced colours the ground can be light, and the marks follow the text.
        expect(
            html.match(
                /data-mark="[^"]+"[^>]* class="[^"]*forced-colors:text-\[CanvasText\]/g,
            ),
        ).toHaveLength(3);
        expect(html).toMatch(/<section[^>]*data-dark=""/);
        expect(slip('chain-of-outbreaks')).not.toContain('data-dark');
    });

    it('leave out the city of an epidemic when the page was loaded after it', () => {
        const html = plain(
            slip('second-epidemic', {
                changes: {
                    events: [event('infection_shuffled', { cards: 2 })],
                },
            }),
        );

        expect(html).toContain('Rate up');
        expect(html).toContain('2 cards on top (done)');
        expect(html).not.toContain('Hit');
    });

    it('give no number of reshuffled cards when the page does not know it', () => {
        const html = slip('second-epidemic', { changes: { events: [] } });

        expect(html.match(/data-step="done"/g)).toHaveLength(2);
        expect(plain(html)).toContain('Reshuffle');
        expect(plain(html)).not.toContain('on top');
    });

    it('list the cards that are turned, and number the next one', () => {
        const html = slip('chain-of-outbreaks');

        expect(plain(html)).toContain('Krak');
        expect(plain(html)).toContain('Outbreak 1 of 8');
        expect(buttons(html)).toContain('Turn card 2 of 2');
        expect(buttons(html)).toContain('Play One Quiet Night');
    });
});

describe('what must be done first', () => {
    it('is to answer a question, with no to the left and no cross', () => {
        expect(buttons(slip('asked-to-move'))).toEqual([
            'No, stay',
            'Yes, move me',
        ]);
        expect(buttons(slip('asked-for-card'))).toEqual(['No', 'Yes']);
        expect(title(slip('asked-to-move'))).toMatch(
            /^\S+ wants to move your pawn to /,
        );
    });

    it('says what a yes does to the pawn, and that a no costs nothing', () => {
        expect(plain(slip('asked-to-move'))).toContain(
            'Your pawn leaves Riga. If you say no, nothing is used.',
        );
    });

    it.each([
        ['asked-for-card', 'To cure Ember. You give away the Riga card'],
        ['asked-to-move', 'To cure Ember. Your pawn leaves Riga.'],
    ])('says why a bot asks, before what a yes does: %s', (name, text) => {
        const { events } = saved(name).match;
        const last = events.at(-1)!;
        const withWhy = (why: object) =>
            slip(name, {
                changes: {
                    events: [
                        ...events.slice(0, -1),
                        { ...last, data: { ...last.data, why } } as MatchEvent,
                    ],
                },
            });
        const html = withWhy({ kind: 'cure', fever: 'ember' });

        expect(plain(html)).toContain(text);
        expect(title(html)).toBe(title(slip(name)));
        // An older match, and a kind that the page does not know.
        expect(plain(slip(name))).not.toContain('Ember');
        expect(withWhy({ kind: 'toString' })).toBe(slip(name));
    });

    it('says what a yes does to the hand', () => {
        const { match } = saved('asked-for-card');
        const ask = (giver: 0 | 1, cards: number) =>
            plain(
                slip('asked-for-card', {
                    changes: {
                        question: {
                            seat: 1,
                            askedSeat: 0,
                            type: 'share',
                            action: {
                                card: 'riga',
                                giver,
                                receiver: giver === 0 ? 1 : 0,
                            },
                        },
                        seats: match.seats.map((seat, index) => ({
                            ...seat,
                            cards:
                                index === 0
                                    ? Array.from(
                                          { length: cards },
                                          () => 'riga',
                                      )
                                    : ['riga'],
                        })),
                    },
                }),
            );
        const no = 'If you say no, nothing is used.';

        expect(ask(0, 1)).toContain(
            `You give away the Riga card and have 0 cards left. ${no}`,
        );
        expect(ask(0, 2)).toContain(
            `You give away the Riga card and have 1 card left. ${no}`,
        );
        expect(ask(1, 0)).toContain(
            `You get the Riga card and have 1 card. ${no}`,
        );
        expect(ask(1, 6)).toContain(
            `You get the Riga card and have 7 cards. ${no}`,
        );
        expect(ask(1, 7)).toContain(
            `You get the Riga card and have 8 cards. You then discard 1. ${no}`,
        );
    });

    it('is to order the cards of a Forecast', () => {
        expect(buttons(slip('forecast-of-three'))).toEqual(['Order the cards']);
    });

    it('is to discard down to the limit, or to play an event instead', () => {
        const { match } = saved('over-the-limit');
        const [card] = match.seats[0].cards;
        const none = slip('over-the-limit');
        const one = slip('over-the-limit', { cards: [card] });

        expect(title(none)).toBe('8 cards, the limit is 7');
        expect(plain(none)).toContain('Choose 1. 0 chosen.');
        expect(buttons(none)).toEqual(['(waits) Discard', 'Choose an event']);
        expect(buttons(one)[0]).toBe('Discard');
        expect(plain(none)).not.toContain('You throw away');
    });

    it('names the cards that are about to be thrown away', () => {
        expect(
            plain(slip('over-the-limit', { cards: ['riga', 'porto'] })),
        ).toContain('You throw away Riga and Porto.');
    });
});

describe('the end', () => {
    it.each([
        ['lost-by-outbreaks', 'The 8th outbreak, and the team has lost'],
        ['lost-by-cards', 'The cards have run out, and the team has lost'],
    ])('says why the team lost: %s', (name, text) => {
        const html = slip(name);

        expect(title(html)).toBe(text);
        expect(buttons(html)).toEqual(['See the result']);
    });

    it.each([
        'chain-of-outbreaks',
        'second-epidemic',
        'epidemic-in-turn-of-bot',
        'lost-by-outbreaks',
    ])('has "Show again" when there is a chain to show: %s', (name) => {
        expect(buttons(slip(name, { hasShowAgain: true }))).toContain(
            'Show again',
        );
        expect(buttons(slip(name))).not.toContain('Show again');
    });

    it('leads back from the board', () => {
        const table = saved('won');

        expect(table.match.status).toBe('finished');
        expect(slip('lost-by-pieces', { changes: { events: [] } })).toContain(
            'See the result',
        );
    });
});

describe('while a move is being sent', () => {
    it('is the pressed button busy, and the others wait', () => {
        const { match } = saved('asked-to-move');
        const yes = match.legalActions.findIndex(
            (action) => action.kind === 'answer' && action.isYes,
        );
        const html = slip('asked-to-move', { sending: yes });

        expect(buttons(html).every((text) => text.startsWith('(waits)'))).toBe(
            true,
        );
        expect(html.match(/animate-spin/g)).toHaveLength(1);
    });
});

describe('a message', () => {
    it.each([
        ['not_sent', 'Try again'],
        ['failed', 'Try again'],
        ['unconfirmed', 'Check the table'],
        ['moved_on', 'OK'],
        ['rejected', 'OK'],
    ] satisfies [Message, string][])(
        'about %s has a way on, over the slip that stays',
        (message, action) => {
            const html = slip('asked-to-move', { message });

            expect(html).toContain('role="alert"');
            expect(html).toContain('data-lamp="message"');
            expect(buttons(html)).toEqual([action, 'No, stay', 'Yes, move me']);
        },
    );

    it('has only one way on when the page is too old', () => {
        expect(buttons(slip('asked-to-move', { message: 'expired' }))).toEqual([
            'Load',
        ]);
    });

    it('leads to the lobby when the match is gone, and nothing else is left to press', () => {
        const html = slip('asked-to-move', { message: 'not_found' });

        expect(html).toContain('href="/lobby"');
        expect(buttons(html)).toEqual([]);
    });
});

it('tells a loss by its kind when the event is not in the list', () => {
    expect(title(slip('lost-by-pieces', { changes: { events: [] } }))).toBe(
        'The team lost',
    );
    expect(
        title(
            slip('lost-by-pieces', {
                changes: {
                    events: [
                        event('match_lost', {
                            reason: 'pieces',
                            cityId: 'dakar',
                            fever: 'moss',
                            missing: 1,
                        }),
                    ],
                },
            }),
        ),
    ).toBe('Moss has run out, and the team has lost');
});
