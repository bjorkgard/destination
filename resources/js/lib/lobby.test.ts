import { expect, it } from 'vite-plus/test';
import type { LobbyGame, OpenMatch } from '@/types/lobby';
import { orderGames } from './lobby';

/** A running match, or a room when it has a code. */
function openMatch(
    changedAt: number,
    roomCode: string | null = null,
): OpenMatch {
    return {
        address: '/match',
        roomCode,
        withPeople: false,
        changed: '',
        changedAt,
    };
}

function game(
    name: string,
    address: string | null = `/${name}`,
    ...openMatches: OpenMatch[]
): LobbyGame {
    return {
        slug: name.toLowerCase(),
        name,
        description: '',
        version: '1.0.0',
        stage: 'released',
        lastPlayed: null,
        address,
        openMatches,
    };
}

function names(games: LobbyGame[], played: string[]): string[] {
    return orderGames(games, played).map(({ name }) => name);
}

it('lights the game whose running match changed latest, before the game played latest', () => {
    expect(
        names(
            [
                game('Alv', '/alv', openMatch(1)),
                game('Bro'),
                game('Zon', '/zon', openMatch(2), openMatch(1)),
            ],
            ['bro'],
        ),
    ).toEqual(['Zon', 'Alv', 'Bro']);
});

it('lights a running match before a room that changed later', () => {
    expect(
        names(
            [
                game('Alv', '/alv', openMatch(9, 'ABC234')),
                game('Zon', '/zon', openMatch(1)),
            ],
            [],
        ),
    ).toEqual(['Zon', 'Alv']);
});

it('lights the open room that changed latest, before the game played latest', () => {
    expect(
        names(
            [
                game('Alv', '/alv', openMatch(1, 'ABC234')),
                game('Bro'),
                game('Zon', '/zon', openMatch(2, 'DEF567')),
            ],
            ['bro'],
        ),
    ).toEqual(['Zon', 'Alv', 'Bro']);
});

it('lights a game with a match also when its front page cannot be opened', () => {
    expect(
        names([game('Alv'), game('Zon', null, openMatch(1))], ['alv']),
    ).toEqual(['Zon', 'Alv']);
});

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
