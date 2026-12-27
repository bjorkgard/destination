import { expect, it } from 'vite-plus/test';
import {
    isAtBottom,
    problemOf,
    readMemory,
    unreadCount,
    writeMemory,
} from './chat';

const MESSAGES = [
    { id: 3, seat: 0, text: 'Mine' },
    { id: 4, seat: 1, text: 'Hi' },
    { id: 6, seat: 2, text: 'Hello' },
    { id: 9, seat: 1, text: 'Shall we?' },
];

function fakeStorage(start: string | null = null) {
    let value = start;

    return {
        getItem: () => value,
        setItem: (_key: string, next: string) => {
            value = next;
        },
        kept: () => JSON.parse(value!) as unknown[],
    } as unknown as Storage & { kept: () => { id: string }[] };
}

it.each([
    ['everything from others is new at first', { read: 0, hidden: [] }, 3],
    ['what has been read is not counted', { read: 4, hidden: [] }, 2],
    ['a hidden player is not counted', { read: 0, hidden: [1] }, 1],
    ['nothing is new', { read: 9, hidden: [] }, 0],
])('counts the unread messages: %s', (_name, memory, expected) => {
    expect(unreadCount(MESSAGES, 0, { id: 'a', ...memory })).toBe(expected);
});

it('remembers each match by itself', () => {
    const storage = fakeStorage();

    writeMemory(storage, { id: 'a', read: 7, hidden: [2] });
    writeMemory(storage, { id: 'b', read: 1, hidden: [] });
    writeMemory(storage, { id: 'a', read: 8, hidden: [2] });

    expect(readMemory(storage, 'a')).toEqual({ id: 'a', read: 8, hidden: [2] });
    expect(readMemory(storage, 'b')).toEqual({ id: 'b', read: 1, hidden: [] });
    expect(readMemory(storage, 'c')).toEqual({ id: 'c', read: 0, hidden: [] });
    expect(storage.kept()).toHaveLength(2);
});

it('keeps the 20 matches that were used last', () => {
    const storage = fakeStorage();

    for (let match = 1; match <= 20; match++) {
        writeMemory(storage, { id: `${match}`, read: match, hidden: [] });
    }

    writeMemory(storage, { id: '1', read: 1, hidden: [] });
    writeMemory(storage, { id: '21', read: 21, hidden: [] });

    expect(storage.kept()).toHaveLength(20);
    expect(readMemory(storage, '1').read).toBe(1);
    expect(readMemory(storage, '2').read).toBe(0);
});

it.each([
    'not json',
    'null',
    '{"a":1}',
    '[null,{"id":"a"},{"id":"a","read":"7","hidden":[]},{"id":"a","read":7,"hidden":["1"]}]',
])('starts again from a broken memory: %s', (broken) => {
    const storage = fakeStorage(broken);

    expect(readMemory(storage, 'a')).toEqual({ id: 'a', read: 0, hidden: [] });

    writeMemory(storage, { id: 'a', read: 5, hidden: [] });

    expect(readMemory(storage, 'a').read).toBe(5);
});

it('never throws without a storage, or with one that is blocked or full', () => {
    const refuse = () => {
        throw new Error('blocked');
    };
    const blocked = {
        getItem: refuse,
        setItem: refuse,
    } as unknown as Storage;

    for (const storage of [undefined, blocked]) {
        writeMemory(storage, { id: 'a', read: 5, hidden: [] });

        expect(readMemory(storage, 'a').read).toBe(0);
    }
});

it.each([
    [404, 'closed'],
    [409, 'other_player'],
    [419, 'expired'],
    [429, 'too_fast'],
    [500, 'not_sent'],
    [503, 'not_sent'],
])('knows what a refusal with %i means', (status, problem) => {
    expect(problemOf(status)).toBe(problem);
});

it.each([
    ['at the bottom', 300, true],
    ['at the bottom, with a rounded position', 299.4, true],
    ['higher up', 250, false],
])('knows whether the list is %s', (_name, scrollTop, expected) => {
    expect(
        isAtBottom({ scrollTop, scrollHeight: 400, clientHeight: 100 }),
    ).toBe(expected);
});
