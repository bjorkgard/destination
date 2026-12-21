import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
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
        socket: { join: () => {} },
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
        listen: () => channel,
        subscribed: (callback: () => void) => {
            socket.join = callback;

            return channel;
        },
    };

    return {
        echo: () => ({
            connector: { onConnectionChange: () => () => {} },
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
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

/** Runs the hook until nothing changes. */
function render(channel: string | null, request = () => Promise.resolve('')) {
    do {
        react.isStale = false;
        react.next = 0;
        useUpdates({
            channel,
            version: 1,
            isPaused: false,
            request,
            onAnswer: () => {},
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
