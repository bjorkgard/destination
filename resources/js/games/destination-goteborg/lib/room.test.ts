import { describe, expect, it } from 'vite-plus/test';
import type { RoomData, RoomSeat } from '@/types/room';
import {
    cleanCode,
    codeError,
    isOlderRoom,
    roomNews,
    spelledCode,
    unansweredError,
} from './room';

function seat(id: number, overrides: Partial<RoomSeat> = {}): RoomSeat {
    return {
        id,
        name: `Player ${id}`,
        botLevel: null,
        isHost: id === 1,
        isYou: false,
        ...overrides,
    };
}

function room(version: number, seats: RoomSeat[]): RoomData {
    return { id: 'room', channel: 'games.room', version, seats };
}

describe('room codes', () => {
    it('forgives spaces, hyphens and small letters', () => {
        expect(cleanCode(' k7m-2 px ')).toBe('K7M2PX');
    });

    it.each([
        ['K7M2PX', null],
        ['K7M2P', 'A room code has 6 characters.'],
        ['', 'A room code has 6 characters.'],
        ['K7M2P0', 'Room codes never contain 0, O, 1, I or L. Check the code.'],
        ['KLM2PX', 'Room codes never contain 0, O, 1, I or L. Check the code.'],
        ['K7/2PX', 'Room codes have only letters and digits. Check the code.'],
        ['K7M2P?', 'Room codes have only letters and digits. Check the code.'],
        ['K7MÅPX', 'Room codes have only letters and digits. Check the code.'],
    ])('checks %s', (code, error) => {
        expect(codeError(code)).toBe(error);
    });

    it('spells a code for screen readers', () => {
        expect(spelledCode('K7M2PX')).toBe('K 7 M 2 P X');
    });
});

describe('isOlderRoom', () => {
    it('compares versions, and takes any answer without a room', () => {
        const shown = room(4, []);

        expect(isOlderRoom(shown, room(3, []))).toBe(true);
        expect(isOlderRoom(shown, room(4, []))).toBe(false);
        expect(isOlderRoom(shown, room(5, []))).toBe(false);
        expect(isOlderRoom(shown, null)).toBe(false);
        expect(isOlderRoom(null, room(1, []))).toBe(false);
    });
});

describe('unansweredError', () => {
    it.each([
        ['the room did not answer either', null, { kind: 'unconfirmed' }],
        ['nothing changed', { version: 4, errors: {} }, { kind: 'offline' }],
        ['the room changed', { version: 5, errors: {} }, { kind: 'outdated' }],
        [
            'the server had refused',
            { version: null, errors: { name: 'Taken.' } },
            { kind: 'rejected', messages: { name: 'Taken.' } },
        ],
    ])('%s', (_, answer, error) => {
        expect(unansweredError(answer, 4)).toEqual(error);
    });
});

describe('roomNews', () => {
    const before = room(1, [seat(1), seat(2)]);

    it.each<[string, RoomSeat[], string]>([
        ['nothing', [seat(1), seat(2)], ''],
        [
            'someone joins',
            [seat(1), seat(2), seat(3)],
            'Player 3 joined. 3 of 5 players.',
        ],
        ['someone leaves', [seat(1)], 'Player 2 left. 1 of 5 players.'],
        [
            'several at once',
            [seat(1), seat(3), seat(4)],
            'Player 3 joined. Player 4 joined. Player 2 left. 3 of 5 players.',
        ],
        [
            'the host leaves and another takes over',
            [seat(2, { isHost: true })],
            'Player 1 left. 1 of 5 players. Player 2 is now the host.',
        ],
        [
            'you become host, which has a banner',
            [seat(2, { isHost: true, isYou: true })],
            'Player 1 left. 1 of 5 players.',
        ],
    ])('%s', (_, seats, news) => {
        expect(roomNews(before, room(2, seats), 5)).toBe(news);
    });
});
