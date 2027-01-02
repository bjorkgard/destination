import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it } from 'vite-plus/test';
import { gameParts, loadGameParts } from '@/components/players/game-parts';
import { setLocaleFrom } from '@/lib/i18n';
import { Details } from './profile';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const bots = {
    fevers: [
        { fever: 'ember' as const, cured: 1, eradicated: 1 },
        { fever: 'glass' as const, cured: 5, eradicated: 2 },
        { fever: 'moss' as const, cured: 3, eradicated: 0 },
        { fever: 'static' as const, cured: 0, eradicated: 0 },
    ],
    outbreaks: 14,
    difficulties: [
        { difficulty: 'introductory' as const, games: 1, wins: 1 },
        { difficulty: 'heroic' as const, games: 4, wins: 2 },
    ],
    roles: [{ role: 'medic' as const, games: 5, wins: 3 }],
};

const people = {
    fevers: bots.fevers.map(({ fever }) => ({
        fever,
        cured: 0,
        eradicated: 0,
    })),
    outbreaks: 1,
    difficulties: [{ difficulty: 'standard' as const, games: 1, wins: 0 }],
    roles: [{ role: 'scientist' as const, games: 1, wins: 0 }],
};

/** The text of the part, with a line for each element. */
const lines = (split: 'people' | 'bots') =>
    renderToStaticMarkup(
        createElement(Details, {
            details: { people, bots },
            split,
            player: { handle: 'anna', avatar: null },
            isOwner: true,
        }),
    )
        .split(/<[^>]+>/)
        .filter(Boolean);

it('is found by the platform under its slug', async () => {
    await loadGameParts(['four-fevers']);

    expect(gameParts('four-fevers')).toMatchObject({ Details });
});

it('says how often each fever was cured and eradicated, and leaves out what never happened', () => {
    const texts = lines('bots');

    expect(
        texts.slice(
            texts.indexOf('Ember'),
            texts.indexOf('14 outbreaks in 5 games'),
        ),
    ).toEqual([
        'Ember',
        'Cured 1 time',
        'Eradicated 1 time',
        'Glass',
        'Cured 5 times',
        'Eradicated 2 times',
        'Moss',
        'Cured 3 times',
        'Static',
        'Not cured yet',
    ]);
});

it('counts the outbreaks over the matches', () => {
    expect(lines('bots')).toContain('14 outbreaks in 5 games');
    expect(lines('people')).toContain('1 outbreak in 1 game');
});

it('gives the games and wins of each difficulty and role', () => {
    const texts = lines('bots');

    expect(texts.slice(texts.indexOf('Difficulty'))).toEqual([
        'Difficulty',
        'Introductory',
        '1 game, 1 win',
        'Heroic',
        '4 games, 2 wins',
        'The roles',
        'Medic',
        '5 games, 3 wins',
    ]);
});

it('shows the split that is chosen and nothing of the other', () => {
    const texts = lines('people');

    expect(texts).toContain('Scientist');
    expect(texts).toContain('1 game, 0 wins');
    expect(texts.filter((text) => text === 'Not cured yet')).toHaveLength(4);
    expect(texts).not.toContain('Medic');
    expect(texts).not.toContain('Heroic');
});
