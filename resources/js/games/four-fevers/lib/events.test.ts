import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { EventType, MatchEvent, Why } from '../types';
import { tell, tellAsOne, tellLast } from './events';
import { cityName } from './names';
import { SAVED, event, saved } from './saved.test-helper';

const swedish = {
    locale: 'sv',
    translations: {
        locale: 'sv',
        texts: JSON.parse(readFileSync('lang/sv.json', 'utf8')),
    },
};

function inSwedish<T>(read: () => T): T {
    setLocaleFrom(swedish);

    try {
        return read();
    } finally {
        setLocaleFrom({ locale: 'en' });
    }
}

/** Sentences for events in the match with the names of a saved one. */
function sentences(...events: MatchEvent[]): string[] {
    return tell(events, saved('start')).map(({ text }) => text);
}

afterEach(() => setLocaleFrom({ locale: 'en' }));
setLocaleFrom({ locale: 'en' });

describe('every event', () => {
    it.each(SAVED)('of %s has a sentence in both languages', (name) => {
        const table = saved(name);
        const { events } = table.match;
        const read = () => tell(events, table);
        const [english, inOther] = [read(), inSwedish(read)];

        expect(english.map(({ sequence }) => sequence)).toEqual(
            events.map(({ sequence }) => sequence),
        );

        english.forEach(({ text }, index) => {
            // A ":name" that is left, or a value that the server does not send.
            expect(text).not.toMatch(/(^|\W):[a-z]|undefined|null|NaN|^$/);
            expect(inOther[index].text).not.toMatch(
                /(^|\W):[a-z]|undefined|null|NaN|^$/,
            );

            expect(inOther[index].text).not.toBe(text);
        });
    });

    it('is in the saved answers', () => {
        const types = SAVED.flatMap((name) =>
            saved(name).match.events.map(({ type }) => type),
        );

        expect(new Set<EventType>(types).size).toBe(31);
    });

    it('that the page does not know is left out', () => {
        const unknown = {
            sequence: 2,
            type: 'toString',
            data: {},
        } as unknown as MatchEvent;

        expect(sentences(unknown, event('turn_started', { seat: 0 }))).toEqual([
            'Your turn',
        ]);
    });
});

describe('a sentence', () => {
    it('says who moved, how a card paid, and speaks to the person', () => {
        const trip = {
            from: 'goteborg',
            to: 'riga',
            kind: 'direct-flight',
            link: null,
        } as const;

        expect(
            sentences(
                event('pawn_moved', { ...trip, seat: 1, card: null }),
                event('pawn_moved', { ...trip, seat: 0, card: 'riga' }),
                event('pawn_moved_by_other', {
                    ...trip,
                    seat: 0,
                    movedBy: 2,
                    card: null,
                }),
                event('card_shared', { card: 'riga', giver: 1, receiver: 0 }),
                event('card_shared', { card: 'riga', giver: 1, receiver: 2 }),
            ),
        ).toEqual([
            'Ingrid moved to Riga by plane',
            'You moved to Riga by plane. It cost the Riga card.',
            'Maximilian moved you to Riga by plane',
            'Ingrid gave you Riga',
            'Ingrid gave Maximilian Riga',
        ]);
    });

    it('says what the pawn travelled by, and nothing more about a step over land', () => {
        const trip = { from: 'goteborg', to: 'helsinki', card: null } as const;
        const events = [
            event('pawn_moved', {
                ...trip,
                seat: 1,
                kind: 'drive-or-ferry',
                link: 'sea',
            }),
            event('pawn_moved', {
                ...trip,
                seat: 1,
                kind: 'shuttle-flight',
                link: null,
            }),
            event('pawn_moved_by_other', {
                ...trip,
                seat: 1,
                movedBy: 2,
                kind: 'to-pawn',
                link: null,
            }),
            event('pawn_moved', {
                ...trip,
                seat: 1,
                kind: 'drive-or-ferry',
                link: 'land',
            }),
        ];

        expect(sentences(...events)).toEqual([
            'Ingrid moved to Helsinki by boat',
            'Ingrid moved to Helsinki by plane',
            'Maximilian moved Ingrid to Helsinki by helicopter',
            'Ingrid moved to Helsinki',
        ]);
        expect(inSwedish(() => sentences(...events))).toEqual([
            'Ingrid flyttade till Helsingfors med båt',
            'Ingrid flyttade till Helsingfors med flyg',
            'Maximilian flyttade Ingrid till Helsingfors med helikopter',
            'Ingrid flyttade till Helsingfors',
        ]);
    });

    it('leaves out a way to travel that the page does not know', () => {
        const unknown = event('pawn_moved', {
            seat: 1,
            from: 'goteborg',
            to: 'riga',
            kind: 'submarine' as 'airlift',
            link: null,
            card: null,
        });

        expect(sentences(unknown)).toEqual(['Ingrid moved to Riga']);
    });

    it('says who took back an action', () => {
        expect(
            sentences(
                event('action_taken_back', { seat: 0 }),
                event('action_taken_back', { seat: 1 }),
            ),
        ).toEqual([
            'You took back your last action',
            'Ingrid took back the last action',
        ]);
    });

    it('tells a chain of outbreaks in order, with what was protected', () => {
        const table = saved('chain-of-outbreaks');

        expect(tell(table.match.events, table).map(({ text }) => text)).toEqual(
            [
                'The fevers spread to 2 cities',
                'Glass hit Kraków, which was full',
                'Outbreak 1 of 8 in Kraków. Kraków spread to Riga and Tashkent. Already full: Prague. Protected: Bucharest.',
                'Outbreak 2 of 8 in Prague. Prague spread to Rotterdam. Protected: Bucharest and Marseille.',
            ],
        );
    });

    it('names the full cities that an outbreak hit, in both languages', () => {
        const read = () =>
            sentences(
                event('outbreak', {
                    cityId: 'halifax',
                    fever: 'ember',
                    number: 7,
                    infected: ['denver'],
                    waiting: ['havana', 'houston'],
                    protected: [],
                }),
            );

        expect(read()).toEqual([
            'Outbreak 7 of 8 in Halifax. Halifax spread to Denver. Already full: Havana and Houston.',
        ]);
        expect(inSwedish(read)).toEqual([
            'Utbrott 7 av 8 i Halifax. Halifax spred till Denver. Redan fulla: Havanna och Houston.',
        ]);
    });

    it('tells a city with a piece from one that is protected or has no fever left', () => {
        const infected = {
            cityId: 'tunis',
            fever: 'moss',
            pieces: 0,
            epidemic: false,
            isProtected: false,
        } as const;

        expect(
            sentences(
                event('city_infected', { ...infected, pieces: 1 }),
                event('city_infected', { ...infected, isProtected: true }),
                event('city_infected', infected),
                event('city_infected', {
                    ...infected,
                    pieces: 3,
                    epidemic: true,
                }),
            ),
        ).toEqual([
            'Tunis got 1 Moss',
            'Tunis is protected',
            'Tunis: Moss is gone',
            'The epidemic hit Tunis. Tunis got 3 Moss.',
        ]);
    });

    it('says why the match was lost', () => {
        const lost = (name: string) =>
            tell(saved(name).match.events, saved(name)).at(-1)?.text;

        expect(lost('lost-by-outbreaks')).toBe(
            'The 8th outbreak, and the team has lost. It happened in Hanoi.',
        );
        expect(lost('lost-by-pieces')).toBe(
            'Moss has run out, and the team has lost. Dakar needed 1 more piece. All 24 are on the map.',
        );
        expect(lost('lost-by-cards')).toBe(
            'The cards have run out, and the team has lost. You needed 2 cards, and 1 was left.',
        );
    });

    it('is in Swedish, with the Swedish names of the cities', () => {
        const table = saved('chain-of-outbreaks');

        expect(
            inSwedish(() =>
                tell(table.match.events, table).map(({ text }) => text),
            ).slice(2),
        ).toEqual([
            'Utbrott 1 av 8 i Kraków. Kraków spred till Riga och Tasjkent. Redan fulla: Prag. Skyddade: Bukarest.',
            'Utbrott 2 av 8 i Prag. Prag spred till Rotterdam. Skyddade: Bukarest och Marseille.',
        ]);
    });
});

describe('the reason of a bot', () => {
    const trip = {
        seat: 1,
        from: 'goteborg',
        to: 'riga',
        kind: 'drive-or-ferry',
        link: null,
        card: null,
    } as const;
    const moved = (why?: Why) =>
        event('pawn_moved', why === undefined ? trip : { ...trip, why });

    it.each<[Why, string, string]>([
        [
            { kind: 'danger', cityId: 'prague' },
            'To help Prague.',
            'För att hjälpa Prag.',
        ],
        [
            { kind: 'danger' },
            'To slow the fevers down.',
            'För att bromsa febrarna.',
        ],
        [
            { kind: 'cure', fever: 'ember' },
            'To cure Ember.',
            'För att bota Glöd.',
        ],
        [
            { kind: 'spare' },
            'The team needs that card least.',
            'Det kortet behöver laget minst.',
        ],
        [
            { kind: 'event' },
            'To save the event for later.',
            'För att spara händelsen till senare.',
        ],
        [
            { kind: 'nothing-better' },
            'Nothing else would help now.',
            'Inget annat skulle hjälpa nu.',
        ],
    ])('%j comes after the move, in both languages', (why, english, other) => {
        expect(sentences(moved(why))).toEqual([
            `Ingrid moved to Riga. ${english}`,
        ]);
        expect(inSwedish(() => sentences(moved(why)))).toEqual([
            `Ingrid flyttade till Riga. ${other}`,
        ]);
    });

    it('comes after what the move cost, and is read out with it', () => {
        const paid = event('pawn_moved', {
            ...trip,
            card: 'riga',
            why: { kind: 'cure', fever: 'ember' },
        });

        expect(tellAsOne([paid, moved()], saved('start'))).toBe(
            'Ingrid moved to Riga. It cost the Riga card. To cure Ember. Ingrid moved to Riga.',
        );
    });

    it('is not there for an event without one, or of a kind that the page does not know', () => {
        const unknown = { kind: 'toString' } as unknown as Why;

        expect(sentences(moved(), moved(unknown))).toEqual([
            'Ingrid moved to Riga',
            'Ingrid moved to Riga',
        ]);
        expect(tellLast([moved(unknown)], saved('start'))).toBe(
            'Ingrid moved to Riga',
        );
    });

    const why: Why = { kind: 'cure', fever: 'ember' };
    const cleared = event('medic_cleared', {
        seat: 1,
        cityId: 'riga',
        fever: 'glass',
        pieces: 1,
    });
    const eradicated = event('fever_eradicated', { fever: 'glass' });
    const airlift = { ...trip, kind: 'airlift' } as const;
    const station = event('station_built', {
        seat: 1,
        cityId: 'riga',
        movedFrom: null,
        card: null,
    });
    const played = (name: 'airlift' | 'government-grant' | 'one-quiet-night') =>
        event('event_played', { seat: 1, event: name, leftMatch: false, why });
    const askedToMove = event('move_asked', {
        seat: 1,
        askedSeat: 2,
        kind: 'airlift',
        cityId: 'riga',
        card: null,
        why,
    });

    it.each<[string, MatchEvent[]]>([
        ['a move that the Medic makes', [moved(why), cleared, eradicated]],
        [
            'a card after a yes',
            [
                event('share_asked', {
                    seat: 1,
                    askedSeat: 2,
                    card: 'riga',
                    giver: 2,
                    receiver: 1,
                    why,
                }),
                event('card_shared', { card: 'riga', giver: 2, receiver: 1 }),
            ],
        ],
        ['an Airlift', [played('airlift'), event('pawn_moved', airlift)]],
        [
            'an Airlift of another after a yes',
            [
                askedToMove,
                event('event_played', {
                    seat: 1,
                    event: 'airlift',
                    leftMatch: false,
                }),
                event('pawn_moved_by_other', {
                    ...airlift,
                    seat: 2,
                    movedBy: 1,
                }),
            ],
        ],
        ['a Government Grant', [played('government-grant'), station]],
    ])('is told with the last event of %s', (_, events) => {
        expect(tellLast(events, saved('start'))).toMatch(/\. To cure Ember\.$/);
    });

    it.each<[string, MatchEvent[]]>([
        ['a move of its own', [moved(why), moved()]],
        ['a no', [askedToMove, event('move_refused', { seat: 2 })]],
        ['a station that took an action', [played('one-quiet-night'), station]],
        [
            'what the game does',
            [
                event('passed', { seat: 1, actionsLeft: 1, why }),
                event('cards_drawn', { seat: 1, cards: ['riga', 'prague'] }),
            ],
        ],
        [
            'an action that is taken back',
            [moved(why), event('action_taken_back', { seat: 1 })],
        ],
    ])('does not stay for %s', (_, events) => {
        expect(tellLast(events, saved('start'))).not.toContain('Ember');
    });
});

it('has the ten Swedish names that differ', () => {
    const { cities } = saved('start').map;
    const names = inSwedish(() => cities.map(cityName));

    expect(
        names.filter((name, index) => name !== cities[index].name).toSorted(),
    ).toEqual([
        'Addis Abeba',
        'Aten',
        'Bukarest',
        'Havanna',
        'Helsingfors',
        'Kapstaden',
        'Katmandu',
        'Muskat',
        'Prag',
        'Tasjkent',
    ]);
    expect(cities.map(cityName)).toEqual(cities.map(({ name }) => name));
});
