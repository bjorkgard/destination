import type { UseHttpSubmitOptions } from '@inertiajs/core';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { PATIENCE } from '@/lib/live';
import { index } from '@/routes/matches/chat';
import { store as storeTyping } from '@/routes/matches/chat/typing';
import { useChat } from './use-chat';

type Request = {
    url: string;
    data: unknown;
    headers: Record<string, string> | undefined;
    isCancelled: boolean;
    answer: (status: number, data?: unknown) => void;
    lose: () => void;
};

const { calls, sent, socket, react } = vi.hoisted(() => {
    type Slot = {
        value?: unknown;
        deps?: unknown[];
        cleanup?: (() => void) | void;
    };

    return {
        calls: [] as string[],
        sent: [] as Request[],
        socket: {
            id: undefined as string | undefined,
            join: () => {},
            lose: () => {},
            events: {} as Record<string, (news: unknown) => void>,
        },
        /** What the hooks keep between renders, in the order they ask. */
        react: {
            slots: [] as Slot[],
            next: 0,
            isStale: false,
            effects: [] as (() => void)[],
        },
    };
});

// Without a browser: state and effects are kept by the order of the calls, and render() below runs the hook again.
vi.mock('react', () => ({
    useRef: (current: unknown) =>
        (react.slots[react.next++] ??= { value: { current } }).value,
    useState: (initial: unknown) => {
        const slot = (react.slots[react.next++] ??= {
            value: typeof initial === 'function' ? initial() : initial,
        });

        return [
            slot.value,
            (next: unknown) => {
                const value =
                    typeof next === 'function' ? next(slot.value) : next;

                react.isStale ||= value !== slot.value;
                slot.value = value;
            },
        ];
    },
    useEffectEvent: (callback: unknown) => callback,
    useEffect: (effect: () => (() => void) | void, deps: unknown[]) => {
        const slot = (react.slots[react.next++] ??= {});

        if (slot.deps?.every((dep, index) => dep === deps[index])) {
            return;
        }

        react.effects.push(() => {
            slot.cleanup?.();
            slot.deps = deps;
            slot.cleanup = effect();
        });
    },
}));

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
    const open = (kind: string) => (name: string) => {
        calls.push(`${kind} ${name}`);

        return channel;
    };

    return {
        echo: () => ({
            connector: {
                onConnectionChange: (hear: (status: string) => void) => {
                    socket.lose = () => hear('disconnected');

                    return () => {};
                },
            },
            socketId: () => socket.id,
            channel: open('channel'),
            private: open('private'),
            leave: (name: string) => calls.push(`leave ${name}`),
        }),
    };
});

/** As the real one: it rejects after every failure but 422. */
vi.mock('@inertiajs/react', () => {
    const create = () => {
        let dataOf = (data: unknown) => data;

        const send = (url: string, options: UseHttpSubmitOptions = {}) =>
            new Promise<unknown>((resolve, reject) => {
                const request: Request = {
                    url,
                    data: dataOf({}),
                    headers: options.headers as Request['headers'],
                    isCancelled: false,
                    answer: (status, data = null) => {
                        const response = { status, headers: {}, data: '' };

                        if (status < 300) {
                            options.onSuccess?.(data, response);
                            resolve(data);
                        } else if (status === 422) {
                            options.onError?.({ text: 'No.' });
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
                        options.onCancel?.();
                        reject(new Error('cancelled'));
                    },
                });
                sent.push(request);
            });

        return {
            transform: (callback: typeof dataOf) => {
                dataOf = callback;
            },
            get: send,
            post: send,
        };
    };

    return {
        useHttp: () =>
            (react.slots[react.next++] ??= { value: create() }).value,
    };
});

const GAME = 'match-1';
const CHAT = { gameId: GAME, channel: 'private-games.match-1.chat' };
const SEATS = [
    { seat: 0, name: 'Anna', color: '#fff' },
    { seat: 1, name: 'Bo', color: '#fff' },
    { seat: 2, name: 'Cia', color: '#fff' },
];
const HI = { id: 7, seat: 1, text: 'Hi' };
const reload = vi.fn();
let page: { hidden: boolean; look: () => void };
let kept: Record<string, string>;
let chatData: typeof CHAT | null;
let ownSeat: number;

beforeEach(() => {
    vi.useFakeTimers();
    page = { hidden: false, look: () => {} };
    kept = {};
    chatData = CHAT;
    ownSeat = 0;

    const listeners: (() => void)[] = [];

    page.look = () => listeners.forEach((listener) => listener());
    vi.stubGlobal('document', {
        get hidden() {
            return page.hidden;
        },
        addEventListener: (_type: string, listener: () => void) =>
            listeners.push(listener),
        removeEventListener: () => {},
    });
    vi.stubGlobal('window', {
        location: { reload },
        localStorage: {
            getItem: (key: string) => kept[key] ?? null,
            setItem: (key: string, value: string) => {
                kept[key] = value;
            },
        },
    });
});

afterEach(() => {
    leavePage();
    calls.length = 0;
    sent.length = 0;
    socket.id = undefined;
    socket.events = {};
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

function leavePage() {
    react.slots.forEach(({ cleanup }) => cleanup?.());
    react.slots.length = 0;
}

/** Runs the hook until nothing changes. */
function render() {
    let chat;

    do {
        react.isStale = false;
        react.next = 0;
        react.effects = [];
        chat = useChat({ chat: chatData, seats: SEATS, ownSeat });

        // React too runs no effects of a render that has set a state itself.
        if (!react.isStale) {
            react.effects.forEach((run) => run());
        }
    } while (react.isStale);

    return chat!;
}

/** Lets the promises of an answer run. */
async function settle() {
    await vi.advanceTimersByTimeAsync(0);

    return render();
}

async function wait(seconds: number) {
    for (let second = 0; second < seconds; second++) {
        await vi.advanceTimersByTimeAsync(1000);
        render();
    }

    return render();
}

const asked = () => sent.filter(({ url }) => url === index.url(GAME));
/** The messages on their way. A fetch and a post have the same address, and only a post has a text. */
const posted = () => asked().filter(({ data }) => 'text' in (data as object));
const fetched = () =>
    asked().filter(({ data }) => !('text' in (data as object)));
const typed = () => sent.filter(({ url }) => url === storeTyping.url(GAME));

/** On the channel, with the first list. */
async function join(messages: unknown[] = []) {
    render();
    socket.join();
    render();
    fetched().at(-1)!.answer(200, messages);

    return settle();
}

/** Writes and sends a text, and takes the answer of the server. */
async function send(text: string, answer: (request: Request) => void) {
    render().write(text);
    render().send();
    render();
    answer(posted().at(-1)!);

    return settle();
}

it('asks nothing and opens no socket for a match without a chat', async () => {
    chatData = null;

    expect(render()).toBeNull();
    await wait(60);

    expect(calls).toEqual([]);
    expect(sent).toEqual([]);
    expect(kept).toEqual({});
});

it('loads the messages, and replaces the whole list on news', async () => {
    expect(render().isLoading).toBe(true);

    const first = await join([HI, { id: 8, seat: 2, text: 'Hello' }]);

    expect(calls).toEqual(['private games.match-1.chat']);
    expect(first.isLoading).toBe(false);
    expect(first.messages).toHaveLength(2);

    // The account of seat 2 was deleted.
    socket.events.ChatChanged([]);
    render();
    fetched()[1].answer(200, [HI]);

    expect((await settle()).messages).toEqual([HI]);
});

it('asks when the panel opens, and every 30 seconds while the page is in view', async () => {
    await join();
    expect(fetched()).toHaveLength(1);

    render().toggle();
    render();
    expect(fetched()).toHaveLength(2);
    fetched()[1].answer(200, []);
    await settle();

    // A signal was lost.
    await wait(30);
    expect(fetched()).toHaveLength(3);
    fetched()[2].answer(200, [HI]);
    expect((await settle()).messages).toEqual([HI]);

    page.hidden = true;
    page.look();
    await wait(60);
    expect(fetched()).toHaveLength(3);
});

it('closes the panel and keeps what was written', async () => {
    await join();
    render().toggle();
    render().write('Hi');
    expect(render().isOpen).toBe(true);

    render().close();
    expect(render()).toMatchObject({ isOpen: false, text: 'Hi' });
});

it('takes a message as read when the panel is open and the page in view', async () => {
    expect((await join([HI])).unread).toBe(1);

    render().toggle();
    expect(render().unread).toBe(0);

    page.hidden = true;
    page.look();
    render();
    fetched()
        .at(-1)!
        .answer(200, [HI, { id: 9, seat: 2, text: 'There?' }]);
    expect((await settle()).unread).toBe(1);

    page.hidden = false;
    page.look();
    expect(render().unread).toBe(0);
    expect(JSON.parse(kept.chat)).toEqual([{ id: GAME, read: 9, hidden: [] }]);
});

it('remembers what is read and hidden when the page is loaded again', async () => {
    kept.chat = JSON.stringify([{ id: GAME, read: 7, hidden: [2] }]);

    const chat = await join([
        HI,
        { id: 8, seat: 2, text: 'Hidden' },
        { id: 9, seat: 1, text: 'New' },
    ]);

    expect(chat.unread).toBe(1);
    expect(chat.hiddenSeats).toEqual([2]);
});

it('hides a player and shows them again, also when nothing can be kept', async () => {
    vi.stubGlobal('window', {
        get localStorage() {
            throw new Error('blocked');
        },
    });
    await join([HI]);

    render().hide(1);
    expect(render().hiddenSeats).toEqual([1]);
    expect(render().unread).toBe(0);

    render().show(1);
    expect(render().hiddenSeats).toEqual([]);
    expect(render().unread).toBe(1);
});

it('sends the text with the seat that the page shows, and empties the field after the answer', async () => {
    ownSeat = 2;
    await join();
    render().write('  Hi all ');
    render().send();

    expect(render().isSending).toBe(true);
    expect(render().text).toBe('  Hi all ');
    expect(posted()[0].data).toEqual({ text: 'Hi all', seat: 2 });

    // A second press sends nothing.
    render().send();
    expect(posted()).toHaveLength(1);

    posted()[0].answer(204);
    const after = await settle();

    expect(after).toMatchObject({ isSending: false, text: '', problem: null });
    // The sender fetches like everyone else.
    expect(fetched()).toHaveLength(2);
});

it.each([
    ['after it', 'One two', ' two'],
    ['in place of it', 'Two', 'Two'],
])(
    'keeps what was written %s while the message was on its way',
    async (_name, draft, expected) => {
        await join();
        render().write('One');
        render().send();
        render().write(draft);
        render();
        posted()[0].answer(204);

        expect((await settle()).text).toBe(expected);
    },
);

it('does not send an empty text', async () => {
    await join();
    render().write('   ');
    render().send();

    expect(posted()).toEqual([]);
    expect(typed()).toEqual([]);
});

it.each([
    ['too fast', 'too_fast', (request: Request) => request.answer(429)],
    [
        'a text that is refused',
        'refused',
        (request: Request) => request.answer(422),
    ],
    ['an error', 'not_sent', (request: Request) => request.answer(500)],
    ['no connection', 'not_sent', (request: Request) => request.lose()],
])(
    'keeps the text after %s, and can send it again',
    async (_name, problem, answer) => {
        await join();

        expect(await send('Hi', answer)).toMatchObject({
            problem,
            text: 'Hi',
            isSending: false,
        });
        expect(posted()).toHaveLength(1);

        render().send();
        expect(render().problem).toBeNull();
        expect(posted()).toHaveLength(2);
    },
);

it('gives up a message without an answer, and fetches the list', async () => {
    await join();
    render().write('Hi');
    render().send();
    render();
    await vi.advanceTimersByTimeAsync(PATIENCE);

    expect(posted()[0].isCancelled).toBe(true);
    expect(render()).toMatchObject({ problem: 'not_sent', text: 'Hi' });
    expect(fetched()).toHaveLength(2);
});

it('closes when the messages are refused, removes them and stops asking', async () => {
    await join([HI]);
    render().toggle();
    render();
    // The page is quiet, and the time to close has passed.
    fetched().at(-1)!.answer(404);

    expect(await settle()).toMatchObject({
        problem: 'closed',
        messages: [],
        unread: 0,
        isLoading: false,
    });
    expect(calls.at(-1)).toBe('leave games.match-1.chat');

    const before = sent.length;
    await wait(60);
    expect(sent).toHaveLength(before);
});

it('does not open again for an answer that was late', async () => {
    await join([HI]);
    socket.events.ChatChanged([]);
    render();
    render().write('Hi');
    render().send();
    render();
    posted()[0].answer(404);
    await settle();
    fetched().at(-1)!.answer(200, [HI]);

    expect(await settle()).toMatchObject({ problem: 'closed', messages: [] });
});

it('stops asking and sending when the session has expired', async () => {
    await join([HI]);

    expect(await send('Hi', (request) => request.answer(419))).toMatchObject({
        problem: 'expired',
        text: 'Hi',
    });

    const before = sent.length;
    render().send();
    render().write('Hi again');
    await wait(60);
    expect(sent).toHaveLength(before);
});

it('sends nothing more as another player', async () => {
    await join();

    expect(await send('Hi', (request) => request.answer(409))).toMatchObject({
        problem: 'other_player',
        text: 'Hi',
    });

    render().send();
    expect(posted()).toHaveLength(1);
});

it('closes also after it was told of another player', async () => {
    await join([HI]);
    await send('Hi', (request) => request.answer(409));
    fetched().at(-1)!.answer(404);

    expect(await settle()).toMatchObject({ problem: 'closed', messages: [] });
});

it.each([429, 500])(
    'says nothing when a fetch or a typing signal answers %i',
    async (status) => {
        await join([HI]);
        render().toggle();
        render();
        fetched().at(-1)!.answer(status);
        expect(await settle()).toMatchObject({ problem: null, messages: [HI] });

        render().write('H');
        typed()[0].answer(status);
        expect((await settle()).problem).toBeNull();
    },
);

it.each([
    [404, 'closed'],
    [419, 'expired'],
])('ends the chat when a typing signal answers %i', async (status, problem) => {
    await join();
    render().write('H');
    typed()[0].answer(status);

    expect((await settle()).problem).toBe(problem);
    expect(calls.at(-1)).toBe('leave games.match-1.chat');
});

// The typing signal tells it first here, since nothing more is sent afterwards.
it.each([
    [419, 'expired'],
    [409, 'other_player'],
])(
    'still says why nothing can be sent when the message on its way fails after a %i',
    async (status, problem) => {
        await join();
        render().write('Hi');
        render().send();
        typed()[0].answer(status);
        expect((await settle()).problem).toBe(problem);

        posted()[0].answer(500);
        expect((await settle()).problem).toBe(problem);
    },
);

it('loads the page when the site password is asked for again, and never sends the text by itself', async () => {
    await join();
    const chat = await send('Hi', (request) => request.answer(401));

    expect(reload).toHaveBeenCalledOnce();
    expect(chat.text).toBe('Hi');
    expect(posted()).toHaveLength(1);
});

it('says that the connection is lost, keeps the messages and asks every 5 seconds', async () => {
    await join([HI]);
    socket.lose();
    render();
    await wait(5);
    fetched().at(-1)!.lose();

    expect(await settle()).toMatchObject({ isLost: true, messages: [HI] });

    const before = fetched().length;
    await wait(5);
    expect(fetched()).toHaveLength(before + 1);

    fetched().at(-1)!.answer(200, [HI]);
    expect((await settle()).isLost).toBe(false);
});

it('tells that someone is writing for 5 seconds after the last signal', async () => {
    await join();
    socket.events.ChatTyping([]);
    expect(render().isTyping).toBe(true);

    await wait(4);
    socket.events.ChatTyping([]);
    render();
    expect((await wait(4)).isTyping).toBe(true);
    expect((await wait(1)).isTyping).toBe(false);
});

it('stops telling it when a message from someone else arrives', async () => {
    await join([HI]);
    socket.events.ChatTyping([]);
    render();

    const answerWith = async (messages: unknown[]) => {
        socket.events.ChatChanged([]);
        render();
        fetched().at(-1)!.answer(200, messages);

        return settle();
    };
    const mine = { id: 8, seat: 0, text: 'Mine' };

    expect((await answerWith([HI, mine])).isTyping).toBe(true);
    expect(
        (await answerWith([HI, mine, { id: 9, seat: 2, text: 'Theirs' }]))
            .isTyping,
    ).toBe(false);
});

it('tells the others that it writes at most every 3 seconds, and leaves its own page out', async () => {
    socket.id = '12.34';
    await join();
    render().write('H');
    render().write('Hi');

    expect(typed()).toHaveLength(1);
    expect(typed()[0].headers).toEqual({ 'X-Socket-ID': '12.34' });

    await wait(2);
    render().write('Hi ');
    expect(typed()).toHaveLength(1);

    await wait(1);
    render().write('Hi t');
    expect(typed()).toHaveLength(2);
});

it('leaves the header out without a socket, and says nothing when the signal fails', async () => {
    await join();
    render().write('H');
    expect(typed()[0].headers).toEqual({});

    typed()[0].lose();
    expect((await settle()).problem).toBeNull();
});

it('forgets that a message may not be sent when the text is edited, and nothing else', async () => {
    await join();
    await send('Hi', (request) => request.answer(500));
    render().write('Hi!');
    expect(render().problem).toBeNull();

    await send('Hi', (request) => request.answer(429));
    render().write('Hi!');
    expect(render().problem).toBe('too_fast');
});

const stored = () => JSON.parse(kept.chat) as unknown;
/** What another tab of the browser has done with the same match. */
const storeElsewhere = (read: number, hidden: number[]) => {
    kept.chat = JSON.stringify([{ id: GAME, read, hidden }]);
};

it('keeps what another tab has hidden and read when it reads a message', async () => {
    await join([HI]);
    storeElsewhere(8, [1]);
    render().toggle();
    render();

    expect(stored()).toEqual([{ id: GAME, read: 8, hidden: [1] }]);
    expect(render().hiddenSeats).toEqual([1]);

    fetched()
        .at(-1)!
        .answer(200, [HI, { id: 9, seat: 2, text: 'New' }]);
    await settle();
    expect(stored()).toEqual([{ id: GAME, read: 9, hidden: [1] }]);
});

it('changes only its own seat when it hides and shows', async () => {
    await join([HI]);
    storeElsewhere(8, [2]);

    render().hide(1);
    expect(render().hiddenSeats).toEqual([2, 1]);
    expect(stored()).toEqual([{ id: GAME, read: 8, hidden: [2, 1] }]);

    storeElsewhere(9, [1, 2, 3]);
    render().show(1);
    expect(render().hiddenSeats).toEqual([2, 3]);
    expect(stored()).toEqual([{ id: GAME, read: 9, hidden: [2, 3] }]);
});

it('goes on by its own memory when the storage is full', async () => {
    storeElsewhere(5, []);
    vi.stubGlobal('window', {
        localStorage: {
            getItem: (key: string) => kept[key] ?? null,
            setItem: () => {
                throw new Error('full');
            },
        },
    });
    await join([HI]);
    render().hide(1);
    render().toggle();
    render();
    render().hide(2);

    expect(render().hiddenSeats).toEqual([1, 2]);
    render().toggle();
    render();
    expect(render().unread).toBe(0);
});

it('counts a match as used when its page opens', () => {
    const other = { id: 'match-2', read: 3, hidden: [] };
    const own = { id: GAME, read: 7, hidden: [2] };

    kept.chat = JSON.stringify([other, own]);
    render();

    expect(stored()).toEqual([own, other]);
});

it('uses what is stored for a match that gets its chat later', async () => {
    chatData = null;
    storeElsewhere(7, [2]);
    render();
    chatData = CHAT;

    const chat = await join([
        HI,
        { id: 8, seat: 2, text: 'Hidden' },
        { id: 9, seat: 1, text: 'New' },
    ]);

    expect(chat).toMatchObject({ unread: 1, hiddenSeats: [2] });
    expect(stored()).toEqual([{ id: GAME, read: 7, hidden: [2] }]);
});

it('stores nothing more when the chat goes while the panel is open', async () => {
    await join([HI]);
    render().toggle();
    render();
    chatData = null;
    render();

    expect(stored()).toEqual([{ id: GAME, read: 7, hidden: [] }]);
});
