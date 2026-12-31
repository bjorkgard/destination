import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { Banner, VisitErrorBanner } from '@/components/game/banner';
import { ShareLink } from '@/components/rooms/share-room';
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
import { Announcements } from '../announcements';
import { DifficultyChoice } from '../choices';
import { Lobby } from './lobby';

const { visits, reloads, updates } = vi.hoisted(() => ({
    visits: [] as { route: any; options: Record<string, any> }[],
    reloads: [] as Record<string, any>[],
    updates: { isLost: false, askNow: vi.fn(), options: {} as any },
}));

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../../fakes.test-helper')).hooks,
}));

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    Link: () => null,
    router: {
        visit: (route: unknown, options: Record<string, unknown>) =>
            visits.push({ route, options }),
        reload: (options: Record<string, unknown>) => reloads.push(options),
    },
    usePage: () => ({ props: { locale: 'en' } }),
}));

vi.mock('@/hooks/use-focus-fallback', () => ({
    useFocusFallback: () => ({}),
}));

vi.mock('@/hooks/use-updates', () => ({
    useUpdates: (options: unknown) => {
        updates.options = options;

        return {
            isLost: updates.isLost,
            isAsking: false,
            askNow: updates.askNow,
        };
    },
}));

const host = { ...anna, isYou: true };
const onLeave = vi.fn();
let now = 0;
let drawn: unknown;

function show(room: Room) {
    drawn = draw(() =>
        Lobby({ code: 'K7M2PX', room, seatLimits, difficulties, onLeave }),
    );
}

/** Past the time in which a press can be meant for what stood there before. */
function wait() {
    now += 10_000;
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
});

afterEach(() => {
    leave();
    visits.length = 0;
    reloads.length = 0;
    updates.isLost = false;
    updates.askNow.mockReset();
    onLeave.mockReset();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

const all = (type: unknown) =>
    findAll(drawn, (element) => element.type === type);

const button = (label: string) =>
    findAll(
        drawn,
        ({ props }) =>
            typeof props.onClick === 'function' &&
            [props.children, props['aria-label']].includes(label),
    )[0];

const said = () =>
    all(Announcements)[0].props.announcements.map(
        ({ text }: { text: string }) => text,
    );

it('shares the address of this game', () => {
    show(roomOf([host]));

    expect(all(ShareLink)[0].props).toMatchObject({
        path: '/games/four-fevers/rooms/K7M2PX',
        text: 'Join my game. Room code: K7M2PX',
    });
});

it('sends the difficulty that the host picks, and shows it meanwhile', () => {
    const room = roomOf([host, bo]);
    show(room);
    wait();
    all(DifficultyChoice)[0].props.onChange('heroic');
    show(room);

    expect(visits).toHaveLength(1);
    expect(visits[0].route).toMatchObject({
        url: '/games/four-fevers/rooms/K7M2PX',
        method: 'patch',
    });
    expect(visits[0].options.data).toEqual({ difficulty: 'heroic' });
    expect(all(DifficultyChoice)[0].props).toMatchObject({
        value: 'heroic',
        isDisabled: true,
    });

    // The server did not take it.
    visits[0].options.onNetworkError();
    visits[0].options.onFinish({ cancelled: false });
    show(room);

    expect(all(DifficultyChoice)[0].props).toMatchObject({
        value: 'introductory',
        isDisabled: false,
    });
    expect(all(VisitErrorBanner)[0].props.error).toEqual({ kind: 'offline' });
});

it.each([
    ['Add easy bot', 'easy'],
    ['Add normal bot', 'normal'],
    ['Add hard bot', 'hard'],
])('sends the level of the bot: %s', (label, bot) => {
    const room = roomOf([host]);
    show(room);
    wait();
    button(label).props.onClick();
    show(room);

    expect(visits[0].route.url).toBe('/games/four-fevers/rooms/K7M2PX/seats');
    expect(visits[0].options.data).toEqual({ bot });
    // Only the one that was pressed shows that it works, and none can be pressed again.
    expect(
        ['Add easy bot', 'Add normal bot', 'Add hard bot'].filter(
            (each) => button(each).props.isBusy,
        ),
    ).toEqual([label]);
    expect(button('Add easy bot').props.isDisabled).toBe(true);
    expect(button('Add normal bot').props.isDisabled).toBe(true);
    expect(button('Add hard bot').props.isDisabled).toBe(true);
});

it('ignores a press that comes just as the buttons move', () => {
    show(roomOf([host]));
    wait();
    show(roomOf([host, bo], { version: 2 }));
    button('Remove Bo').props.onClick();
    expect(visits).toEqual([]);

    wait();
    button('Remove Bo').props.onClick();
    expect(visits[0].route).toMatchObject({
        url: '/games/four-fevers/rooms/K7M2PX/seats/2',
        method: 'delete',
    });
});

it('asks what became of a press without an answer', async () => {
    const room = roomOf([host, bo]);
    show(room);
    wait();
    button('Start game').props.onClick();
    visits[0].options.onFinish({ cancelled: true });
    await vi.waitFor(() => expect(reloads).toHaveLength(1));
    reloads[0].onSuccess({ props: { room: { version: 2 } } });
    await vi.waitFor(() => {
        show(room);
        expect(all(VisitErrorBanner)[0].props.error).toEqual({
            kind: 'outdated',
        });
    });
});

it('asks at once when the press may have been done or the host is another', () => {
    show(roomOf([host, bo]));
    wait();
    button('Start game').props.onClick();
    visits[0].options.onHttpException({ status: 403, headers: {} });

    expect(updates.askNow).toHaveBeenCalledOnce();
});

it('keeps the wish to leave when nobody knows whether it was done', async () => {
    show(roomOf([anna, { ...bo, isYou: true }]));
    wait();
    button('Leave room').props.onClick();
    expect(onLeave.mock.calls).toEqual([[true]]);

    visits[0].options.onFinish({ cancelled: true });
    await vi.waitFor(() => expect(reloads).toHaveLength(1));
    reloads[0].onNetworkError();
    await vi.waitFor(() => expect(updates.askNow).toHaveBeenCalledOnce());
    expect(onLeave.mock.calls).toEqual([[true]]);
});

it('reads out what the host changes, and that the connection is back', () => {
    const seats = [anna, { ...bo, isYou: true }];
    show(roomOf(seats));
    updates.isLost = true;
    show(roomOf(seats, { version: 2, difficulty: 'standard' }));

    expect(said()).toEqual([
        'Connected again.',
        'The match difficulty is now Standard.',
    ]);
});

it('tells a person who becomes the host what a host can do, until it is read', () => {
    show(roomOf([anna, { ...bo, isYou: true }]));
    show(roomOf([{ ...bo, isYou: true, isHost: true }], { version: 2 }));

    expect(all(Banner)[0].props.children).toBe(
        'You are now the host. You can choose the difficulty, add bots and start the game.',
    );
    expect(said()).toEqual(['Anna left. 1 of 4 players.']);

    wait();
    vi.stubGlobal('document', { getElementById: () => null });
    all(Banner)[0].props.action.props.onClick();
    show(roomOf([{ ...bo, isYou: true, isHost: true }], { version: 2 }));
    vi.unstubAllGlobals();
    expect(all(Banner)).toEqual([]);
});
