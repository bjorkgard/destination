import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { answerFailure } from './use-visit';

const { reload } = vi.hoisted(() => ({ reload: vi.fn() }));

vi.mock('@inertiajs/react', () => ({ router: {} }));

vi.mock('@/lib/gate', async (importOriginal) => {
    const { reloadIfGated } =
        await importOriginal<typeof import('@/lib/gate')>();

    return {
        reloadIfGated: (status: number) => reloadIfGated(status, reload),
    };
});

const fail = vi.fn();

beforeEach(() => {
    reload.mockClear();
    fail.mockClear();
});

it('reloads when the site password is asked for again, and says nothing', () => {
    expect(answerFailure({ status: 401, headers: {} }, fail)).toBe(false);
    expect(reload).toHaveBeenCalledOnce();
    expect(fail).not.toHaveBeenCalled();
});

it('lets an error through that is a page of its own, such as an unknown room', () => {
    const answer = { status: 404, headers: { 'x-inertia': 'true' } };

    expect(answerFailure(answer, fail)).not.toBe(false);
    expect(fail).not.toHaveBeenCalled();
});

it.each([
    [403, 'forbidden'],
    [404, 'gone'],
    [419, 'expired'],
    [429, 'limited'],
    [500, 'server'],
    [503, 'server'],
])('stops the pop-up of a %i, and calls it %s', (status, kind) => {
    expect(answerFailure({ status, headers: {} }, fail)).toBe(false);
    expect(fail).toHaveBeenCalledExactlyOnceWith(kind);
    expect(reload).not.toHaveBeenCalled();
});
