import { Fragment, createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import {
    afterEach,
    beforeAll,
    beforeEach,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import type { Chat } from '@/hooks/use-chat';
import { setLocaleFrom } from '@/lib/i18n';
import { ChatButton } from './chat-button';
import { ChatPanel } from './chat-panel';

/** Something drawn on the page, for as long as it stays in the same place with the same key. */
type Node = {
    props: Record<string, unknown>;
    parent: Node | null;
    text: string;
    isConnected: boolean;
    scrollTop: number;
    scrollHeight: number;
    clientHeight: number;
    focus: () => void;
    closest: () => null;
};

type Slot = {
    value?: unknown;
    deps?: unknown[];
    cleanup?: (() => void) | void;
};

type Effect = () => (() => void) | void;

const { react } = vi.hoisted(() => ({
    react: {
        /** What the component that is being drawn keeps. */
        slots: [] as Slot[],
        next: 0,
        layoutEffects: [] as (() => void)[],
        effects: [] as (() => void)[],
        isStale: false,
        ids: 0,
    },
}));

// Without a browser: draw() below keeps the state and the places, moves no focus by itself, and runs the effects.
vi.mock('react', async (importOriginal) => {
    const slot = (first: () => unknown) =>
        (react.slots[react.next++] ??= { value: first() });
    const effectIn =
        (queue: 'layoutEffects' | 'effects') =>
        (effect: Effect, deps?: unknown[]) => {
            const kept = slot(() => undefined);

            if (
                deps !== undefined &&
                kept.deps?.every((dep, index) => dep === deps[index])
            ) {
                return;
            }

            kept.deps = deps;
            react[queue].push(() => {
                kept.cleanup?.();
                kept.cleanup = effect();
            });
        };

    return {
        ...(await importOriginal<typeof import('react')>()),
        useRef: (current: unknown) => slot(() => ({ current })).value,
        useId: () => slot(() => `id-${react.ids++}`).value,
        useState: (initial: unknown) => {
            const kept = slot(() => initial);

            return [
                kept.value,
                (next: unknown) => {
                    kept.value = next;
                    react.isStale = true;
                },
            ];
        },
        useLayoutEffect: effectIn('layoutEffects'),
        useEffect: effectIn('effects'),
    };
});

const components = new Map<string, Slot[]>();
const nodes = new Map<string, Node>();
const body = {} as Node;
let active = body;
let chat: Chat;

function tell(node: Node, handler: 'onFocusCapture' | 'onBlurCapture') {
    for (let at: Node | null = node; at; at = at.parent) {
        (at.props?.[handler] as ((event: unknown) => void) | undefined)?.({
            target: node,
        });
    }
}

function createNode(): Node {
    const node: Node = {
        props: {},
        parent: null,
        text: '',
        isConnected: true,
        scrollTop: 0,
        scrollHeight: 400,
        clientHeight: 100,
        closest: () => null,
        focus: () => {
            tell(active, 'onBlurCapture');
            active = node;
            tell(node, 'onFocusCapture');
        },
    };

    return node;
}

function visit(
    child: ReactNode,
    path: string,
    parent: Node | null,
    seen: Set<string>,
) {
    if (Array.isArray(child)) {
        child.forEach((one: ReactNode, index) =>
            visit(
                one,
                `${path}/${(isValidElement(one) && one.key) || index}`,
                parent,
                seen,
            ),
        );
    } else if (typeof child === 'string') {
        for (let at = parent; at; at = at.parent) {
            at.text += child;
        }
    } else if (isValidElement(child)) {
        const { type, props, key } = child as ReactElement<
            Record<string, unknown>
        >;

        if (type === Fragment) {
            visit(props.children as ReactNode, `${path}/`, parent, seen);
        } else if (typeof type === 'function') {
            const place = `${path}<${type.name} ${key}>`;

            seen.add(place);
            react.slots = components.get(place) ?? [];
            react.next = 0;
            components.set(place, react.slots);
            visit(
                (type as (props: unknown) => ReactNode)(props),
                place,
                parent,
                seen,
            );
        } else if (typeof type === 'string') {
            const place = `${path}<${type} ${key}>`;
            const node = nodes.get(place) ?? createNode();

            seen.add(place);
            nodes.set(place, node);
            Object.assign(node, { props, parent, text: '' });
            visit(props.children as ReactNode, place, node, seen);
        }
    }
}

const refOf = ({ props }: Node) =>
    props.ref as { current: Node | null } | undefined;

function draw(changes: Partial<Chat> = {}) {
    chat = { ...chat, ...changes };

    do {
        const seen = new Set<string>();

        react.isStale = false;
        visit(
            [
                createElement(ChatPanel, { key: 'panel', chat }),
                createElement(ChatButton, { key: 'button', chat }),
            ],
            '',
            null,
            seen,
        );

        for (const [place, node] of nodes) {
            if (!seen.has(place)) {
                nodes.delete(place);
                node.isConnected = false;

                // React tells nobody that what had the focus is gone.
                if (active === node) {
                    active = body;
                }

                if (refOf(node)?.current === node) {
                    refOf(node)!.current = null;
                }
            }
        }

        for (const [place, slots] of components) {
            if (!seen.has(place)) {
                components.delete(place);
                slots.forEach(({ cleanup }) => cleanup?.());
            }
        }

        for (const node of nodes.values()) {
            const ref = refOf(node);

            if (ref) {
                ref.current = node;
            }
        }

        react.layoutEffects.splice(0).forEach((run) => run());
        react.effects.splice(0).forEach((run) => run());
    } while (react.isStale);
}

function find(matches: (node: Node) => boolean): Node {
    return [...nodes.values()].find(matches)!;
}

const heading = () => find(({ props }) => props.tabIndex === -1);
const field = () => find(({ props }) => 'maxLength' in props);
const status = () => find(({ props }) => props.role === 'status');
const log = () => find(({ props }) => props.role === 'log');
const list = () => find(({ props }) => props['aria-label'] === 'Messages');
const button = (text: string) =>
    find(({ props, text: shown }) => props.type === 'button' && shown === text);

function press(node: Node) {
    node.focus();
    (node.props.onClick as (event: unknown) => void)({});
    draw();
}

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    active = body;
    chat = {
        seats: [
            { seat: 0, name: 'Anna', color: 'white' },
            { seat: 1, name: 'Bo', color: 'peachpuff' },
        ],
        ownSeat: 0,
        messages: [{ id: 1, seat: 1, text: 'Hi' }],
        hiddenSeats: [],
        unread: 0,
        text: '',
        problem: null,
        isOpen: true,
        isLoading: false,
        isLost: false,
        isSending: false,
        isTyping: false,
        buttonRef: { current: null },
        toggle: vi.fn(),
        close: vi.fn(),
        write: vi.fn(),
        send: vi.fn(),
        hide: (seat) => {
            chat = { ...chat, hiddenSeats: [seat] };
        },
        show: () => {
            chat = { ...chat, hiddenSeats: [] };
        },
    };
    vi.stubGlobal('document', {
        body,
        get activeElement() {
            return active;
        },
        querySelector: () => null,
        getElementById: (id: string) =>
            [...nodes.values()].find(({ props }) => props.id === id) ?? null,
    });
});

afterEach(() => {
    nodes.clear();
    components.clear();
    vi.unstubAllGlobals();
});

it('takes the focus to its heading when it opens, and not when it is open from the start', () => {
    draw();
    expect(active).toBe(body);

    draw({ isOpen: false });
    draw({ isOpen: true });
    expect(active).toBe(heading());
});

it.each([
    ['the field', field],
    ['a name', () => button('Bo')],
    ['the list', list],
])(
    'keeps the focus in the panel when the chat closes under %s, so that Escape still closes it',
    (_name, focused) => {
        draw();
        focused().focus();
        draw({ problem: 'closed', messages: [] });

        expect(active).toBe(heading());

        let panel = active;

        while (panel.props.role !== 'region') {
            panel = panel.parent!;
        }

        (panel.props.onKeyDown as (event: unknown) => void)({
            key: 'Escape',
            preventDefault: () => {},
            nativeEvent: { isComposing: false },
        });
        expect(chat.close).toHaveBeenCalledOnce();
    },
);

it('leaves a focus outside the panel where it is when the chat closes', () => {
    const outside = createNode();

    draw();
    field().focus();
    outside.focus();
    draw({ problem: 'closed', messages: [] });

    expect(active).toBe(outside);
});

it('says once that the chat is closed, in a place that was there before', () => {
    draw();
    const before = status();
    expect(before.text).toBe('');

    draw({ problem: 'closed', messages: [] });

    expect(status()).toBe(before);
    expect(before.text).toBe('The chat is closed.');
    expect(
        [...nodes.values()].find(({ props }) => props.role === 'region')!.text,
    ).toBe('ChatThe chat is closed.Close');
});

it('takes the focus to its heading after hiding and showing a player', () => {
    draw();
    press(button('Bo'));
    press(button('Hide messages from Bo'));
    expect(list().text).toBe('Messages from Bo are hiddenShow');
    expect(active).toBe(heading());

    press(button('Show'));
    expect(list().text).toBe('BoHi');
    expect(active).toBe(heading());
});

it('follows new messages only from the bottom', () => {
    const scroll = (scrollTop: number) => {
        list().scrollTop = scrollTop;
        (list().props.onScroll as (event: unknown) => void)({
            currentTarget: list(),
        });
    };

    draw();
    expect(list().scrollTop).toBe(400);

    scroll(120);
    draw({ messages: [...chat.messages, { id: 2, seat: 1, text: 'More' }] });
    expect(list().scrollTop).toBe(120);

    scroll(300);
    draw({ messages: [...chat.messages, { id: 3, seat: 1, text: 'Last' }] });
    expect(list().scrollTop).toBe(400);
});

it('has a new log when the messages have loaded, so that old ones are not read out', () => {
    const { messages } = chat;

    draw({ isLoading: true, messages: [] });
    const empty = log();

    draw({ isLoading: false, messages });
    const loaded = log();
    expect(loaded).not.toBe(empty);

    draw({ messages: [...messages, { id: 2, seat: 1, text: 'New' }] });
    expect(log()).toBe(loaded);
});

it('opens and closes by its button, which the panel can give the focus to', () => {
    draw();
    press(button('Chat'));

    expect(chat.toggle).toHaveBeenCalledOnce();
    expect(chat.buttonRef.current).toBe(button('Chat'));
});

it('closes by the cross, and gives the focus back to the button', () => {
    draw();
    press(button('Close'));

    expect(chat.close).toHaveBeenCalledOnce();
    expect(active).toBe(button('Chat'));
});

it('hands over what is written, and sends it without leaving the page', () => {
    const preventDefault = vi.fn();

    draw();
    (field().props.onChange as (event: unknown) => void)({
        target: { value: 'Hi' },
    });
    expect(chat.write).toHaveBeenCalledWith('Hi');

    const form = find(({ props }) => 'onSubmit' in props);

    (form.props.onSubmit as (event: unknown) => void)({ preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(chat.send).toHaveBeenCalledOnce();
});

it('takes the way to hide a player away again when the name is pressed twice', () => {
    draw();
    press(button('Bo'));
    expect(button('Hide messages from Bo')).toBeDefined();

    press(button('Bo'));
    expect(button('Hide messages from Bo')).toBeUndefined();
});
