import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { useUpdates } from './use-updates';

const { calls, socket, react } = vi.hoisted(() => {
    type Slot = {
        value?: unknown;
        deps?: unknown[];
        cleanup?: (() => void) | void;
    };

    return {
        calls: [] as string[],
        /** Tells the page that the server let it in on the channel. */
        socket: {
            join: () => {},
            /** Tells the page how its connection is. */
            change: (() => {}) as (status: string) => void,
            /** What the page listens to, by the name of the event. */
            events: {} as Record<string, (news: unknown) => void>,
        },
        /** What the hook keeps between renders, in the order it asks. */
        react: { slots: [] as Slot[], next: 0, isStale: false },
    };
});

// Without a browser: state and effects are kept by the order of the calls, and render() below runs the hook again.
vi.mock('react', () => ({
    useState: (initial: unknown) => {
        const slot = (react.slots[react.next++] ??= { value: initial });

        return [
            slot.value,
            (next: unknown) => {
                slot.value =
                    typeof next === 'function' ? next(slot.value) : next;
                react.isStale = true;
            },
        ];
    },
    useEffectEvent: (callback: unknown) => callback,
    useEffect: (effect: () => (() => void) | void, deps: unknown[]) => {
        const slot = (react.slots[react.next++] ??= {});

        if (slot.deps?.every((dep, index) => dep === deps[index])) {
            return;
        }

        slot.cleanup?.();
        slot.deps = deps;
        slot.cleanup = effect();
    },
}));

// The tests run without the plugin that knows the @ paths.
vi.mock('@/lib/live', () => import('../lib/live'));

vi.mock('@laravel/echo-react', () => {
    const channel = {
        listen: (event: string, callback: (news: unknown) => void) => {
            socket.events[event] = callback;

            return channel;
        },
        subscribed: (callback: () => void) => {
            socket.join = callback;

            return channel;
        },
    };

    return {
        echo: () => ({
            connector: {
                onConnectionChange: (callback: (status: string) => void) => {
                    socket.change = callback;

                    return () => {};
                },
            },
            channel: (name: string) => {
                calls.push(`channel ${name}`);

                return channel;
            },
            private: (name: string) => {
                calls.push(`private ${name}`);

                return channel;
            },
            leave: (name: string) => calls.push(`leave ${name}`),
        }),
    };
});

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
        addEventListener: () => {},
        removeEventListener: () => {},
    });
});

afterEach(() => {
    leavePage();
    calls.length = 0;
    socket.events = {};
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

/** Runs the hook until nothing changes. */
function render(
    channel: string | null,
    request = () => Promise.resolve(''),
    options: Partial<Parameters<typeof useUpdates>[0]> = {},
) {
    do {
        react.isStale = false;
        react.next = 0;
        useUpdates({
            channel,
            version: 1,
            isPaused: false,
            request,
            onAnswer: () => {},
            ...options,
        });
    } while (react.isStale);
}

function leavePage() {
    react.slots.forEach(({ cleanup }) => cleanup?.());
    react.slots.length = 0;
}

// Echo adds the prefix itself, and leaves the private channel of a name along with the public one.
it.each([
    ['a public channel', 'games.1', ['channel games.1', 'leave games.1']],
    [
        'a private channel',
        'private-games.1',
        ['private games.1', 'leave games.1'],
    ],
    ['nothing', null, []],
])('joins and leaves %s', (_, name, expected) => {
    render(name);
    leavePage();

    expect(calls).toEqual(expected);
});

it('asks every few seconds until it is on the channel, and then only once more', async () => {
    const request = vi.fn(() => Promise.resolve(''));
    const wait = async (seconds: number) => {
        for (let second = 0; second < seconds; second++) {
            await vi.advanceTimersByTimeAsync(1000);
            render('private-games.1', request);
        }
    };

    render('private-games.1', request);
    expect(request).not.toHaveBeenCalled();

    await wait(11);
    expect(request).toHaveBeenCalledTimes(2);

    // Something may have changed before the channel was open.
    socket.join();
    await wait(30);
    expect(request).toHaveBeenCalledTimes(3);
});

/** On the channel, and with the question of the start answered. */
async function join(
    request: () => Promise<string>,
    options?: Partial<Parameters<typeof useUpdates>[0]>,
) {
    render('games.1', request, options);
    socket.join();
    render('games.1', request, options);
    await vi.advanceTimersByTimeAsync(0);
    render('games.1', request, options);
}

it('asks for a newer version of the match, and not for the one it shows', async () => {
    const request = vi.fn(() => Promise.resolve(''));

    await join(request);
    expect(Object.keys(socket.events)).toEqual(['GameChanged']);

    socket.events.GameChanged({ version: 1 });
    render('games.1', request);
    expect(request).toHaveBeenCalledTimes(1);

    socket.events.GameChanged({ version: 2 });
    render('games.1', request);
    expect(request).toHaveBeenCalledTimes(2);
});

// Laravel sends an empty payload as a list.
it.each([[[]], [{}]])(
    'asks at once on another event, whose news has no version: %j',
    async (news) => {
        const request = vi.fn(() => Promise.resolve(''));
        const options = { event: 'ChatChanged' };

        await join(request, options);
        expect(Object.keys(socket.events)).toEqual(['ChatChanged']);

        socket.events.ChatChanged(news);
        render('games.1', request, options);

        expect(request).toHaveBeenCalledTimes(2);
    },
);

it('tells about a signal, and asks for nothing', async () => {
    const request = vi.fn(() => Promise.resolve(''));
    const onSignal = vi.fn();
    const options = { event: 'ChatChanged', signal: 'ChatTyping', onSignal };

    await join(request, options);
    socket.events.ChatTyping([]);
    render('games.1', request, options);

    expect(onSignal).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(1);
});

describe('after a break in the connection', () => {
    /** Whether each answer caught up with what was missed, and whether the connection was lost. */
    const answers: { isCatchingUp: boolean; isBack: boolean }[] = [];
    const options = {
        onAnswer: (_: unknown, isBack: boolean, isCatchingUp: boolean) =>
            answers.push({ isCatchingUp, isBack }),
    };
    const live = { isCatchingUp: false, isBack: false };
    const late = { isCatchingUp: true, isBack: false };
    let reply: () => Promise<string | null>;
    const request = () => reply() as Promise<string>;

    async function wait(milliseconds: number) {
        for (let passed = 0; passed < milliseconds; passed += 500) {
            await vi.advanceTimersByTimeAsync(500);
            render('games.1', request, options);
        }
    }

    beforeEach(async () => {
        reply = () => Promise.resolve('');
        answers.length = 0;
        await join(request, options);
        expect(answers).toEqual([live]);
        answers.length = 0;
    });

    it('of less than five seconds the first answer catches up, and the next is live', async () => {
        socket.change('reconnecting');
        await wait(2_000);
        expect(answers).toEqual([]);

        socket.change('connected');
        socket.join();
        await wait(500);
        expect(answers).toEqual([late]);

        socket.events.GameChanged({ version: 2 });
        await wait(500);
        expect(answers).toEqual([late, live]);
    });

    it('that goes on, only the first of the answers that it asks for catches up', async () => {
        socket.change('disconnected');
        await wait(16_000);

        expect(answers).toEqual([late, live, live]);
    });

    it('the answer that catches up is the first that comes, not one that failed', async () => {
        reply = () => Promise.resolve(null);
        socket.change('reconnecting');
        await wait(6_000);
        expect(answers).toEqual([]);

        reply = () => Promise.resolve('');
        socket.join();
        await wait(1_000);
        expect(answers).toEqual([{ isCatchingUp: true, isBack: true }]);
    });

    it('an answer that was on its way when it broke does not count as the one that catches up', async () => {
        let send: (answer: string) => void = () => {};

        reply = () =>
            new Promise((resolve) => {
                send = resolve;
            });
        socket.events.GameChanged({ version: 2 });
        render('games.1', request, options);
        socket.change('reconnecting');
        render('games.1', request, options);
        send('');
        await wait(500);
        expect(answers).toEqual([live]);

        reply = () => Promise.resolve('');
        socket.join();
        await wait(500);
        expect(answers).toEqual([live, late]);
    });
});
