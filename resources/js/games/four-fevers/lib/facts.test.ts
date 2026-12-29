import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import {
    cityFacts,
    cityGroups,
    lastPieces,
    linksOf,
    piecesLeft,
    protectedCities,
} from './facts';
import { saved } from './saved.test-helper';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

describe('the facts of a city', () => {
    it('name the pieces, what would break out, the station and who is there', () => {
        const table = saved('start');

        table.match.pieces = { athens: { moss: 3, static: 1 } };
        table.match.stations = ['athens'];
        table.match.seats[1].cityId = 'athens';

        const { name } = table.match.seats[1];

        expect(cityFacts('athens', table)).toEqual([
            '3 Moss, 1 Static',
            'One more Moss breaks out',
            'A research station',
            `Here: ${name}`,
        ]);
    });

    it('say that there is no fever', () => {
        expect(cityFacts('perth', saved('operations-expert'))).toContain(
            'No fever here',
        );
    });

    it('name the cities it is linked to', () => {
        expect(linksOf('athens', saved('start').map)).toMatch(
            /^Linked to .+ and /,
        );
    });
});

describe('the protected cities', () => {
    it('are the one of the Quarantine Specialist and those linked to it, by name', () => {
        const table = saved('start');

        expect(protectedCities(table)).toEqual([
            'goteborg',
            'helsinki',
            'reykjavik',
            'rotterdam',
        ]);

        // Whoever has the role, and wherever the pawn is.
        table.match.seats.reverse();
        table.match.seats[2].cityId = 'perth';
        expect(protectedCities(table)).toContain('perth');
        expect(protectedCities(table)).not.toContain('goteborg');
    });

    it('are none when nobody has the role', () => {
        expect(protectedCities(saved('turn-of-bot'))).toEqual([]);
    });
});

describe('all cities in a list', () => {
    it('lie in four parts, each city once and by name', () => {
        const table = saved('operations-expert');
        const groups = cityGroups(table, null);
        const all = groups.flatMap(({ cities }) => cities);

        expect(groups.map(({ name }) => name)).toEqual([
            'You are here',
            'No card needed',
            'With a card',
        ]);
        expect(new Set(all.map(({ id }) => id)).size).toBe(48);
        expect(all).toHaveLength(48);

        for (const { cities } of groups) {
            const names = cities.map(({ name }) => name);

            expect(names).toEqual(names.toSorted());
        }
    });

    it('have the ones that cannot be reached last', () => {
        expect(cityGroups(saved('quiet-night'), null).at(-1)!.name).toBe(
            'The others',
        );
    });

    it('has only what can be chosen while something asks for a city', () => {
        const groups = cityGroups(
            saved('start'),
            new Map([
                ['riga', 'free'],
                ['cebu', 'card'],
                ['athens', 'free'],
            ]),
        );

        expect(
            groups.map(({ name, cities }) => [
                name,
                ...cities.map(({ id }) => id),
            ]),
        ).toEqual([
            ['No card needed', 'athens', 'riga'],
            ['With a card', 'cebu'],
        ]);
    });
});

it('counts the pieces of a fever that are not on the map', () => {
    const { match, rules } = saved('start', {
        pieces: { riga: { glass: 3 }, athens: { glass: 2, moss: 1 } },
    });

    expect(piecesLeft('glass', match, rules)).toBe(19);
    expect(piecesLeft('ember', match, rules)).toBe(24);
});

it('says once that a fever is down to its last piece', () => {
    const { match, rules } = saved('start');
    const withMoss = (count: number) => ({
        ...match,
        pieces: { riga: { moss: count } },
    });

    expect(lastPieces(withMoss(22), withMoss(23), rules)).toBe(
        'Moss: 1 piece left.',
    );
    expect(lastPieces(withMoss(23), withMoss(24), rules)).toBe(
        'Moss: 0 pieces left.',
    );
    expect(lastPieces(withMoss(23), withMoss(23), rules)).toBe('');
    expect(lastPieces(withMoss(24), withMoss(23), rules)).toBe('');
});
