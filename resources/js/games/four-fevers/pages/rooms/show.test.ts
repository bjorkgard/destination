import type { FunctionComponent, ReactElement } from 'react';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { Banner } from '@/components/game/banner';
import type { RoomStatus } from '@/types/room';
import { ClosedRoom } from '../../components/rooms/closed-room';
import { JoinRoom } from '../../components/rooms/join-room';
import { Lobby } from '../../components/rooms/lobby';
import { draw, leave } from '../../fakes.test-helper';
import {
    anna,
    bo,
    difficulties,
    findAll,
    roomOf,
    seatLimits,
} from '../../rooms.test-helper';
import type { Room } from '../../types';
import ShowRoom from './show';

const { visit } = vi.hoisted(() => ({ visit: vi.fn() }));

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../../fakes.test-helper')).hooks,
}));

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    Link: () => null,
    router: { visit },
}));

afterEach(() => {
    leave();
    visit.mockReset();
});

/** What the page shows for an answer of the server. */
function show(
    status: RoomStatus,
    room: Room | null = null,
): ReactElement<Record<string, any>> {
    return draw(() => {
        const { type, props } = ShowRoom({
            code: 'K7M2PX',
            status,
            room,
            suggestedName: status === 'open' ? 'Pilot 12' : null,
            seatLimits,
            difficulties,
        }) as ReactElement<object, FunctionComponent<object>>;

        return type(props) as ReactElement<Record<string, any>>;
    });
}

const inside = roomOf([anna, { ...bo, isYou: true }], { version: 2 });
const outside = roomOf([anna], { version: 3 });

it('shows the way in to a room that is open', () => {
    const page = show('open', outside);

    expect(page.type).toBe(JoinRoom);
    expect(page.props.suggestedName).toBe('Pilot 12');
});

it.each(['full', 'started', 'expired', 'unknown', 'limited'] as const)(
    'says that a room is %s',
    (status) => {
        const page = show(status);

        expect(page.type).toBe(ClosedRoom);
        expect(page.props.status).toBe(status);
    },
);

it('keeps the newer room when two answers come in the wrong order', () => {
    show('lobby', inside);

    expect(show('lobby', { ...inside, version: 1 }).props.room.version).toBe(2);
});

it('tells a person whom the host removed', () => {
    expect(show('lobby', inside).type).toBe(Lobby);

    const page = show('open', outside);

    expect(page.type).toBe(JoinRoom);
    expect(
        findAll(page.props.banner, ({ type }) => type === Banner)[0].props
            .children,
    ).toBe('The host removed you from this room.');
});

it('leads a person who left to the page for rooms, also when the answer got lost', () => {
    show('lobby', inside).props.onLeave(true);
    show('open', outside);

    expect(visit.mock.calls.map(([{ url }]) => url)).toEqual([
        '/games/four-fevers/rooms',
    ]);
});

it('says that a room which is gone has closed, not that its code is wrong', () => {
    show('lobby', inside);

    expect(show('unknown').props.status).toBe('expired');
});
