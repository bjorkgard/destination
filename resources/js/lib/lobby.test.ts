import { expect, it } from 'vite-plus/test';
import type { LobbyGame } from '@/types/lobby';
import { orderGames } from './lobby';

function game(name: string, address: string | null = `/${name}`): LobbyGame {
    return {
        slug: name.toLowerCase(),
        name,
        description: '',
        version: '1.0.0',
        isBeta: false,
        lastPlayed: null,
        address,
    };
}

function names(games: LobbyGame[], played: string[]): string[] {
    return orderGames(games, played).map(({ name }) => name);
}

it('lights the game played latest, also when it is last by name', () => {
    expect(
        names([game('Alv'), game('Zon'), game('Bro')], ['zon', 'alv']),
    ).toEqual(['Zon', 'Alv', 'Bro']);
});

it('passes over a game played latest that cannot be opened', () => {
    expect(
        names([game('Alv'), game('Zon', null), game('Bro')], ['zon', 'bro']),
    ).toEqual(['Bro', 'Alv', 'Zon']);
});

it('lights the first by name that can be opened when none was played', () => {
    expect(names([game('Bro'), game('Alv', null), game('Zon')], [])).toEqual([
        'Bro',
        'Alv',
        'Zon',
    ]);
});

it('lights the first by name when none can be opened', () => {
    expect(names([game('Bro', null), game('Alv', null)], ['bro'])).toEqual([
        'Alv',
        'Bro',
    ]);
});

it('puts å, ä and ö last, as Swedish does', () => {
    expect(names([game('Öar'), game('Åar'), game('Zon')], [])).toEqual([
        'Zon',
        'Åar',
        'Öar',
    ]);
});

it('lights nothing without games', () => {
    expect(orderGames([], [])).toEqual([]);
});
