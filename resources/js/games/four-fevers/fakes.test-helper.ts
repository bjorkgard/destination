import type { Match } from './types';

type Options = {
    onCancelToken: (token: { cancel: () => void }) => void;
    onSuccess?: (answer: unknown) => void;
    onError?: () => void;
    onHttpException?: (response: { status: number; data: string }) => void;
};

/** What the server does with a request: a position, a status with a position, or nothing at all. */
type Reply = Match | { status: number; match?: Match } | 'offline' | 'silence';

/** What the hooks keep, by the order of the calls. */
const react = {
    slots: [] as {
        value?: unknown;
        deps?: unknown[];
        cleanup?: (() => void) | void;
    }[],
    next: 0,
    isStale: false,
    /** The layout effects of this drawing, which run when it is on the page. */
    waiting: [] as (() => void)[],
};

export const server = {
    replies: [] as Reply[],
    /** What was asked for, in order. */
    requests: [] as unknown[],
    /** Where the moves were sent, in order. */
    addresses: [] as string[],
    /** What the browser has kept of the page, for the back button. */
    remembered: undefined as unknown,
};

function slot(first: () => unknown) {
    return (react.slots[react.next++] ??= { value: first() });
}

function useState(initial: unknown) {
    const kept = slot(() =>
        typeof initial === 'function' ? initial() : initial,
    );

    return [
        kept.value,
        (next: unknown) => {
            kept.value = typeof next === 'function' ? next(kept.value) : next;
            react.isStale = true;
        },
    ];
}

/** For vi.mock('react'). Without a browser: draw() below runs the hooks again. */
export const hooks = {
    useState,
    useRef: (current: unknown) => slot(() => ({ current })).value,
    useMemo: (make: () => unknown, deps: unknown[]) => {
        const kept = slot(() => undefined);

        if (!kept.deps?.every((dep, index) => dep === deps[index])) {
            kept.deps = deps;
            kept.value = make();
        }

        return kept.value;
    },
    useEffectEvent: (callback: unknown) => callback,
    useSyncExternalStore: (
        subscribe: (tell: () => void) => () => void,
        read: () => unknown,
    ) => {
        const kept = slot(() => undefined);

        kept.cleanup ??= subscribe(() => {
            react.isStale = true;
        });

        return read();
    },
    useEffect: (effect: () => (() => void) | void, deps: unknown[]) => {
        const kept = slot(() => undefined);

        if (kept.deps?.every((dep, index) => dep === deps[index])) {
            return;
        }

        kept.cleanup?.();
        kept.deps = deps;
        kept.cleanup = effect();
    },
    useLayoutEffect: (effect: () => (() => void) | void, deps: unknown[]) => {
        const kept = slot(() => undefined);

        if (kept.deps?.every((dep, index) => dep === deps[index])) {
            return;
        }

        kept.deps = deps;
        react.waiting.push(() => {
            kept.cleanup?.();
            kept.cleanup = effect();
        });
    },
};

/** Runs a component or a hook until nothing changes. */
export function draw<Drawn>(run: () => Drawn): Drawn {
    let drawn: Drawn;

    do {
        react.isStale = false;
        react.next = 0;
        drawn = run();
        react.waiting.splice(0).forEach((effect) => effect());
    } while (react.isStale);

    return drawn;
}

/** Leaves the page, and forgets what the server was to answer. */
export function leave() {
    react.slots.forEach(({ cleanup }) => cleanup?.());
    react.slots.length = 0;
    server.replies.length = 0;
    server.requests.length = 0;
    server.addresses.length = 0;
    server.remembered = undefined;
}

async function answer(options: Options): Promise<unknown> {
    const reply = server.replies.shift();

    if (reply === undefined) {
        throw new Error('The test has no answer to this request.');
    }

    if (reply === 'silence') {
        return new Promise((_, reject) =>
            options.onCancelToken({
                cancel: () => reject(new Error('cancelled')),
            }),
        );
    }

    options.onCancelToken({ cancel: () => {} });
    await Promise.resolve();

    if (reply === 'offline') {
        throw new Error('offline');
    }

    if (!('status' in reply) || typeof reply.status === 'string') {
        options.onSuccess?.(reply);

        return reply;
    }

    if (reply.status === 422) {
        options.onError?.();

        return undefined;
    }

    options.onHttpException?.({
        status: reply.status,
        data: JSON.stringify('match' in reply ? reply.match : {}),
    });

    throw new Error(`status ${reply.status}`);
}

/** For vi.mock('@inertiajs/react'). */
export const inertia = {
    Head: () => null,
    useRemember: (initial: unknown) => useState(server.remembered ?? initial),
    useHttp: () => {
        let data = () => ({});

        return {
            transform: (next: typeof data) => {
                data = next;
            },
            submit: (
                { method, url }: { method: string; url: string },
                options: Options,
            ) => {
                server.requests.push(data());
                server.addresses.push(`${method} ${url.split('/').at(-1)}`);

                return answer(options);
            },
            get: (url: string, options: Options) => {
                server.requests.push(/since=(\d+)/.exec(url)![1]);

                return answer(options);
            },
        };
    },
};
