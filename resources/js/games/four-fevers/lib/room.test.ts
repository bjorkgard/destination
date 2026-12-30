import { describe, expect, it } from 'vite-plus/test';
import type { RoomSeat } from '@/types/room';
import type { Room } from '../types';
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

function room(
    version: number,
    seats: RoomSeat[],
    difficulty: Room['difficulty'] = 'introductory',
): Room {
    return { id: 'room', channel: 'games.room', version, difficulty, seats };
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
            'Player 3 joined. 3 of 4 players.',
        ],
        ['someone leaves', [seat(1)], 'Player 2 left. 1 of 4 players.'],
        [
            'several at once',
            [seat(1), seat(3), seat(4)],
            'Player 3 joined. Player 4 joined. Player 2 left. 3 of 4 players.',
        ],
        [
            'the host leaves and another takes over',
            [seat(2, { isHost: true })],
            'Player 1 left. 1 of 4 players. Player 2 is now the host.',
        ],
        [
            'you become host, which has a banner',
            [seat(2, { isHost: true, isYou: true })],
            'Player 1 left. 1 of 4 players.',
        ],
    ])('%s', (_, seats, news) => {
        expect(roomNews(before, room(2, seats), 4)).toBe(news);
    });

    it('tells the others of a new difficulty, also with someone who joins', () => {
        const others = [seat(1), seat(2, { isYou: true })];

        expect(roomNews(room(1, others), room(2, others, 'heroic'), 4)).toBe(
            'The match difficulty is now Heroic.',
        );
        expect(
            roomNews(
                room(1, others),
                room(3, [...others, seat(3)], 'standard'),
                4,
            ),
        ).toBe(
            'Player 3 joined. 3 of 4 players. The match difficulty is now Standard.',
        );
    });

    it('does not tell the host of the own choice', () => {
        const own = [seat(1, { isYou: true }), seat(2)];

        expect(roomNews(room(1, own), room(2, own, 'heroic'), 4)).toBe('');
    });
});
