import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { EventType, MatchEvent } from '../types';
import { tell } from './events';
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

            // Its Swedish text comes with the button "Take back" on the page.
            if (events[index].type !== 'action_taken_back') {
                expect(inOther[index].text).not.toBe(text);
            }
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
            'Ingrid moved to Riga',
            'You moved to Riga. It cost the Riga card.',
            'Maximilian moved you to Riga',
            'Ingrid gave you Riga',
            'Ingrid gave Maximilian Riga',
        ]);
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
                'Outbreak 1 of 8 in Kraków. Kraków spread to Riga and Tashkent. Protected: Bucharest.',
                'Outbreak 2 of 8 in Prague. Prague spread to Rotterdam. Protected: Bucharest and Marseille.',
            ],
        );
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
            'Utbrott 1 av 8 i Kraków. Kraków spred till Riga och Tasjkent. Skyddade: Bukarest.',
            'Utbrott 2 av 8 i Prag. Prag spred till Rotterdam. Skyddade: Bukarest och Marseille.',
        ]);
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
