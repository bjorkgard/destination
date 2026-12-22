import type { UseHttpSubmitOptions } from '@inertiajs/core';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { PATIENCE } from '@/lib/live';
import { createBetaAccess, outcomeText, shownAccess } from './use-beta-access';

const { handlers } = vi.hoisted(() => ({
    /** What the module listens to on the router, by event. */
    handlers: {} as Record<string, (event: { detail: unknown }) => void>,
}));

vi.mock('@inertiajs/react', () => ({
    router: {
        on: (type: string, handler: (event: { detail: unknown }) => void) => {
            handlers[type] = handler;
        },
    },
}));

const ANNA = { id: 1, name: 'Anna' };
const BO = { id: 2, name: 'bo@example.com' };

let reloads = 0;

/** The requests on their way, as useHttp would send them: it rejects after every failure but 422. */
function fakeHttp() {
    const sent: {
        answer: (status: number) => void;
        lose: () => void;
        isCancelled: boolean;
    }[] = [];

    const submit = (options: UseHttpSubmitOptions) =>
        new Promise<unknown>((resolve, reject) => {
            const request = {
                isCancelled: false,
                answer: (status: number) => {
                    const response = { status, headers: {}, data: '' };

                    if (status < 300) {
                        options.onSuccess?.(null, response);
                        resolve(null);
                    } else if (status === 422) {
                        options.onError?.({ has_beta_access: 'No.' });
                        resolve(undefined);
                    } else {
                        options.onHttpException?.(response);
                        reject(new Error(`${status}`));
                    }
                },
                lose: () => {
                    options.onNetworkError?.(new Error('offline'));
                    reject(new Error('offline'));
                },
            };

            options.onCancelToken?.({
                cancel: () => {
                    request.isCancelled = true;
                    reject(new Error('cancelled'));
                },
            });
            sent.push(request);
        });

    return { sent, submit };
}

function setUp() {
    const access = createBetaAccess(() => reloads++);
    const http = fakeHttp();
    const outcomes: string[] = [];
    access.onOutcome(({ answer, name }) => outcomes.push(`${answer} ${name}`));

    return {
        access,
        ...http,
        outcomes,
        press: (user: { id: number; name: string }, wanted = true) =>
            access.press({ ...user, wanted, submit: http.submit }),
        row: ({ id }: { id: number }) => access.getState().rows[id],
        shown: ({ id }: { id: number }, listed: boolean) =>
            shownAccess(access.getState().rows[id], listed),
    };
}

/** Lets the promises of an answer run. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
    vi.useFakeTimers();
    reloads = 0;
});

afterEach(() => {
    vi.useRealTimers();
});

it('shows the new value while it is being saved', () => {
    const { press, row, shown, outcomes } = setUp();

    expect(shown(ANNA, false)).toBe(false);

    press(ANNA);

    expect(row(ANNA).status).toBe('saving');
    expect(shown(ANNA, false)).toBe(true);
    expect(outcomes).toEqual([]);
});

it('says that it is saved for 4 seconds, and keeps the value', async () => {
    const { press, sent, row, shown, outcomes } = setUp();

    press(ANNA);
    sent[0].answer(204);
    await settle();

    expect(row(ANNA).status).toBe('saved');
    expect(outcomes).toEqual(['saved Anna']);

    await vi.advanceTimersByTimeAsync(3999);
    expect(row(ANNA).status).toBe('saved');

    await vi.advanceTimersByTimeAsync(1);
    expect(row(ANNA).status).toBeNull();
    expect(shown(ANNA, false)).toBe(true);
});

it('gives a second save its own 4 seconds', async () => {
    const { press, sent, row } = setUp();

    press(ANNA);
    sent[0].answer(204);
    await vi.advanceTimersByTimeAsync(3000);
    press(ANNA, false);
    sent[1].answer(204);
    await vi.advanceTimersByTimeAsync(3000);

    expect(row(ANNA).status).toBe('saved');
});

it.each([403, 422])(
    'goes back to the old value when the server refuses with %i, until the next press',
    async (status) => {
        const { access, press, sent, row, shown, outcomes } = setUp();

        press(ANNA);
        sent[0].answer(status);
        await vi.advanceTimersByTimeAsync(60_000);

        expect(row(ANNA).status).toBe('refused');
        expect(shown(ANNA, false)).toBe(false);
        expect(outcomes).toEqual(['refused Anna']);
        expect(access.getState().needsList).toBe(false);

        press(ANNA);

        expect(row(ANNA).status).toBe('saving');
    },
);

it('goes back to the last confirmed value, not to an older list', async () => {
    const { press, sent, shown } = setUp();

    press(ANNA);
    sent[0].answer(204);
    await settle();
    press(ANNA, false);
    sent[1].answer(403);
    await settle();

    expect(shown(ANNA, false)).toBe(true);
});

it('asks for the list again when the account no longer exists', async () => {
    const { access, press, sent, row, outcomes } = setUp();

    press(ANNA);
    sent[0].answer(404);
    await settle();

    expect(row(ANNA).status).toBe('gone');
    expect(outcomes).toEqual(['gone Anna']);
    expect(access.getState().needsList).toBe(true);
});

it.each([500, 503, 429, 200])(
    'does not know what happened after an answer with %i, and asks for the list',
    async (status) => {
        const { access, press, sent, row, shown, outcomes } = setUp();

        press(ANNA);
        sent[0].answer(status);
        await settle();

        expect(row(ANNA).status).toBe('unknown');
        expect(shown(ANNA, false)).toBe(false);
        expect(outcomes).toEqual(['unknown Anna']);
        expect(access.getState().needsList).toBe(true);
    },
);

it('does not know what happened without a connection', async () => {
    const { press, sent, row } = setUp();

    press(ANNA);
    sent[0].lose();
    await settle();

    expect(row(ANNA).status).toBe('unknown');
});

it('gives up a request without an answer in time, and does not hear a late one', async () => {
    const { press, sent, row, outcomes } = setUp();

    press(ANNA);
    await vi.advanceTimersByTimeAsync(PATIENCE - 1);
    expect(row(ANNA).status).toBe('saving');

    await vi.advanceTimersByTimeAsync(1);
    expect(sent[0].isCancelled).toBe(true);
    expect(row(ANNA).status).toBe('unknown');

    sent[0].answer(204);
    await settle();
    expect(row(ANNA).status).toBe('unknown');
    expect(outcomes).toEqual(['unknown Anna']);
});

it.each([401, 419])(
    'loads the page again without a message on %i',
    async (status) => {
        const { press, sent, row, outcomes } = setUp();

        press(ANNA);
        sent[0].answer(status);
        await settle();

        expect(reloads).toBe(1);
        expect(outcomes).toEqual([]);
        expect(row(ANNA).status).toBe('saving');
    },
);

it('sends one request at a time per user', async () => {
    const { press, sent } = setUp();

    press(ANNA);
    press(ANNA, false);
    press(BO);

    expect(sent).toHaveLength(2);

    sent[0].answer(204);
    await settle();
    press(ANNA, false);

    expect(sent).toHaveLength(3);
});

it('keeps two users apart when one of them fails', async () => {
    const { press, sent, row, shown, outcomes } = setUp();

    press(ANNA);
    press(BO);
    sent[1].answer(403);
    await settle();

    expect(row(ANNA).status).toBe('saving');
    expect(shown(ANNA, false)).toBe(true);
    expect(row(BO).status).toBe('refused');
    expect(shown(BO, false)).toBe(false);

    sent[0].answer(204);
    await settle();

    expect(row(ANNA).status).toBe('saved');
    expect(row(BO).status).toBe('refused');
    expect(outcomes).toEqual(['refused bo@example.com', 'saved Anna']);
});

it('shows a confirmed value over a list that was asked for before it', async () => {
    const { access, press, sent, shown } = setUp();

    press(ANNA);
    access.visitStarted('search');
    sent[0].answer(204);
    await settle();
    access.listArrived('search', [ANNA.id]);
    access.visitEnded('search');

    expect(shown(ANNA, false)).toBe(true);
});

it('shows a list that was asked for after the value was confirmed', async () => {
    const { access, press, sent, shown } = setUp();

    press(ANNA);
    sent[0].answer(204);
    await settle();
    access.visitStarted('search');
    expect(shown(ANNA, false)).toBe(true);

    access.listArrived('search', [ANNA.id]);

    // Another admin took it away again.
    expect(shown(ANNA, false)).toBe(false);
});

it('keeps an answer that arrives after the page has changed', async () => {
    const { access, press, sent, row, shown } = setUp();
    const leave = access.subscribe(() => {});

    press(ANNA);
    leave();
    access.visitStarted('profile');
    access.visitEnded('profile');
    sent[0].answer(204);
    await settle();

    // Back brings the old list, which still says no access.
    expect(row(ANNA).status).toBe('saved');
    expect(shown(ANNA, false)).toBe(true);
});

it('forgets what it did not know when a newer list arrives', async () => {
    const { access, press, sent, row } = setUp();

    press(ANNA);
    sent[0].answer(500);
    await settle();
    expect(access.takeNeed()).toBe(true);
    expect(access.takeNeed()).toBe(false);
    access.visitStarted('again');
    access.listArrived('again', [ANNA.id]);
    access.visitEnded('again');

    expect(row(ANNA).status).toBeNull();
    expect(access.getState()).toMatchObject({
        needsList: false,
        isVisiting: false,
    });
});

it('keeps what it knows about a user who is not in the list that arrives', async () => {
    const { access, press, sent, shown } = setUp();

    press(ANNA);
    sent[0].answer(204);
    await settle();
    access.visitStarted('page 2');
    access.listArrived('page 2', [BO.id]);
    access.visitEnded('page 2');

    // Back brings page 1 as it was, which still says no access.
    expect(shown(ANNA, false)).toBe(true);

    access.visitStarted('again');
    access.listArrived('again', [ANNA.id, BO.id]);

    expect(shown(ANNA, false)).toBe(false);
});

it('does not take a list without the user for one that never came', async () => {
    const { access, press, sent, row } = setUp();

    press(ANNA);
    sent[0].answer(500);
    press(BO);
    sent[1].answer(404);
    await settle();
    access.visitStarted('page 2');
    access.listArrived('page 2', []);
    access.visitEnded('page 2');

    expect(row(ANNA)).toMatchObject({
        status: 'unknown',
        hasListFailed: false,
    });
    expect(row(BO).status).toBe('gone');
    expect(access.getState()).toMatchObject({
        needsList: false,
        isVisiting: false,
    });
});

it('does not wait for a visit whose list arrives after its end', () => {
    const { access } = setUp();

    access.visitStarted('search');
    access.visitEnded('search');
    access.listArrived('search', []);
    access.visitStarted('again');
    access.visitEnded('again');

    expect(access.getState().isVisiting).toBe(false);
});

it('offers to fetch the list again only once that has failed', async () => {
    const { access, press, sent, row } = setUp();

    access.visitStarted('search');
    press(ANNA);
    sent[0].answer(500);
    await settle();
    // This one was asked for too early to tell anything.
    access.listArrived('search', [ANNA.id]);
    access.visitEnded('search');

    expect(row(ANNA)).toMatchObject({
        status: 'unknown',
        hasListFailed: false,
    });
    expect(access.getState().needsList).toBe(true);

    access.takeNeed();
    access.visitStarted('again');
    access.visitEnded('again');

    expect(row(ANNA)).toMatchObject({ status: 'unknown', hasListFailed: true });
    expect(access.getState().needsList).toBe(false);

    access.needList();

    expect(access.getState().needsList).toBe(true);
});

it('forgets everything when the user logs out or changes, and keeps it for the same user', async () => {
    const { access, press, sent, row, shown } = setUp();

    access.userSeen(9);
    press(ANNA);
    sent[0].answer(204);
    press(BO);
    sent[1].answer(500);
    await settle();
    access.userSeen(9);

    expect(shown(ANNA, false)).toBe(true);
    expect(row(BO).status).toBe('unknown');
    expect(access.getState().needsList).toBe(true);

    access.userSeen(null);

    expect(access.getState()).toMatchObject({ rows: {}, needsList: false });

    access.userSeen(10);
    press(ANNA);
    sent[2].answer(403);
    await settle();
    access.userSeen(9);

    expect(access.getState().rows).toEqual({});

    // The time that "Saved" shows runs out for a row that is no longer there.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(access.getState().rows).toEqual({});
});

it.each([204, 403, 404, 500, 401, 419])(
    'ignores an answer with %i to a press by the user before',
    async (status) => {
        const { access, press, sent, row, outcomes } = setUp();

        access.userSeen(9);
        press(ANNA);
        press(BO);
        access.userSeen(null);
        access.userSeen(10);
        press(ANNA, false);
        sent[0].answer(status);
        sent[1].answer(status);
        await vi.advanceTimersByTimeAsync(PATIENCE / 2);

        expect(row(ANNA)).toMatchObject({ status: 'saving', wanted: false });
        expect(row(BO)).toBeUndefined();
        expect(access.getState().needsList).toBe(false);
        expect(outcomes).toEqual([]);
        expect(reloads).toBe(0);

        sent[2].answer(204);
        await settle();

        expect(outcomes).toEqual(['saved Anna']);
    },
);

/** The store of the page, new and with its own listeners on the router. */
async function freshStore() {
    vi.resetModules();

    return (await import('./use-beta-access')).betaAccess;
}

it('follows the visits of the router', async () => {
    const betaAccess = await freshStore();
    const http = fakeHttp();
    const users = {
        component: 'admin/users',
        props: { users: [{ id: ANNA.id }] },
    };
    // The list always says no access, so false means that the list shows and true that the confirmed value does.
    const listed = () => shownAccess(betaAccess.getState().rows[1], false);
    const press = async () => {
        betaAccess.press({ ...ANNA, wanted: true, submit: http.submit });
        http.sent.at(-1)!.answer(204);
        await settle();
    };

    await press();
    handlers.start({ detail: { visit: { id: 'a' } } });
    expect(betaAccess.getState().isVisiting).toBe(true);

    handlers.success({
        detail: { page: { component: 'dashboard' }, visitId: 'a' },
    });
    expect(listed()).toBe(true);

    handlers.success({ detail: { page: users, visitId: 'a' } });
    handlers.finish({ detail: { visit: { id: 'a' } } });
    expect(listed()).toBe(false);
    expect(betaAccess.getState().isVisiting).toBe(false);

    // A search that is too long also answers with a list, as an error.
    await press();
    handlers.start({ detail: { visit: { id: 'b' } } });
    handlers.error({ detail: { errors: {}, page: users, visitId: 'b' } });
    handlers.finish({ detail: { visit: { id: 'b' } } });
    expect(listed()).toBe(false);
});

it('takes the user from every page that the server answers with', async () => {
    const betaAccess = await freshStore();
    const http = fakeHttp();
    const answer = (user: { id: number } | null) =>
        handlers.beforeUpdate({
            detail: { page: { component: 'home', props: { auth: { user } } } },
        });

    betaAccess.userSeen(9);
    betaAccess.press({ ...ANNA, wanted: true, submit: http.submit });
    answer({ id: 9 });
    expect(betaAccess.getState().rows[1].status).toBe('saving');

    answer(null);
    expect(betaAccess.getState().rows).toEqual({});
});

it('needs the list again after Back or Forward to it, and after nothing else', async () => {
    const betaAccess = await freshStore();
    const navigate = (type: string, component: string) => {
        handlers.navigate({ detail: { type, page: { component } } });

        return betaAccess.takeNeed();
    };

    expect(navigate('visit', 'admin/users')).toBe(false);
    expect(navigate('history', 'dashboard')).toBe(false);
    expect(navigate('history', 'admin/users')).toBe(true);
});

it('says what happened in words', () => {
    expect(outcomeText('saved', 'Anna')).toBe('Saved');
    expect(outcomeText('refused', 'Anna')).toBe(
        'Could not change beta access for Anna. Try again.',
    );
    expect(outcomeText('gone', 'Anna')).toBe('This account no longer exists.');
    expect(outcomeText('unknown', 'Anna')).toBe(
        'We do not know if beta access for Anna was changed.',
    );
});
