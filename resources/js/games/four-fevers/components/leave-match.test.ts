import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { VisitErrorBanner } from '@/components/game/banner';
import { draw, leave } from '../fakes.test-helper';
import { inRoom } from '../lib/room-match.test-helper';
import { findAll } from '../rooms.test-helper';
import { LeaveMatch } from './leave-match';

const { visits, answers } = vi.hoisted(() => ({
    visits: [] as { route: any; options: Record<string, any> }[],
    answers: [] as unknown[],
}));

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../fakes.test-helper')).hooks,
}));
vi.mock('@inertiajs/react', () => ({
    Link: () => null,
    router: {
        visit: (route: unknown, options: Record<string, unknown> = {}) =>
            visits.push({ route, options }),
    },
    useHttp: () => ({ get: () => Promise.resolve(answers.shift()) }),
    usePage: () => ({ props: { locale: 'en' } }),
}));

const onClose = vi.fn();
const { match } = inRoom('start');
let now = 0;
let drawn: unknown;

const show = () => {
    drawn = draw(() => LeaveMatch({ match, onClose }));
};
const press = (label: string) => {
    findAll(
        drawn,
        ({ props }) => props.children === label && 'onClick' in props,
    )[0].props.onClick();
    show();
};
const error = () =>
    findAll(drawn, ({ type }) => type === VisitErrorBanner)[0]?.props.error;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    show();
    now += 1_000;
});

afterEach(() => {
    leave();
    visits.length = 0;
    answers.length = 0;
    onClose.mockReset();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

it('leaves only after a press on the question', () => {
    expect(visits).toEqual([]);
    press('Leave the match');

    expect(visits[0].route).toMatchObject({
        url: `/games/four-fevers/matches/${match.id}/seat`,
        method: 'delete',
    });
});

it('closes the question on Stay, and leaves nothing', () => {
    press('Stay');
    expect(onClose).toHaveBeenCalledOnce();
    expect(visits).toEqual([]);
});

it('goes to the rooms when no answer came but a bot has the seat', async () => {
    press('Leave the match');
    answers.push({
        ...match,
        seats: match.seats.map((seat) => ({ ...seat, heldByBot: true })),
    });
    visits[0].options.onFinish({ cancelled: true });
    await vi.advanceTimersByTimeAsync(0);

    expect(visits[1].route).toMatchObject({ url: '/games/four-fevers/rooms' });
});

it('says that the person still has the seat when it failed', async () => {
    press('Leave the match');
    answers.push(match);
    visits[0].options.onFinish({ cancelled: true });
    await vi.advanceTimersByTimeAsync(0);
    show();

    expect(error()).toEqual({ kind: 'offline' });
});
