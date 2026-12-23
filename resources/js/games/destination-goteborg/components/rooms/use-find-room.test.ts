import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { useFindRoom } from './use-find-room';

const { calls, field, react } = vi.hoisted(() => ({
    calls: [] as { url: string; options: Record<string, any> }[],
    field: { focus: vi.fn() },
    /** What the hook keeps between renders, in the order it asks. */
    react: { slots: [] as { value: unknown }[], next: 0 },
}));

// Without a browser: state is kept by the order of the calls, and render() below runs the hook again.
vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    useState: (initial: unknown) => {
        const slot = (react.slots[react.next++] ??= { value: initial });

        return [slot.value, (next: unknown) => (slot.value = next)];
    },
    useRef: (initial: unknown) =>
        (react.slots[react.next++] ??= { value: { current: initial } }).value,
    useEffect: () => {},
}));

vi.mock('@inertiajs/react', () => ({
    Link: () => null,
    router: {
        visit: ({ url }: { url: string }, options: Record<string, unknown>) =>
            calls.push({ url, options }),
    },
}));

beforeEach(() => {
    vi.stubGlobal('document', {
        getElementById: (id: string) => (id === 'room-code' ? field : null),
    });
});

afterEach(() => {
    calls.length = 0;
    react.slots.length = 0;
    field.focus.mockReset();
    vi.unstubAllGlobals();
});

const event = () => ({ preventDefault: vi.fn() }) as any;

function render(code?: string) {
    react.next = 0;

    return useFindRoom(code);
}

function type(value: string) {
    render().field.onChange({ target: { value } } as any);
}

function submit() {
    const pressed = event();
    render().handleSubmit(pressed);
    expect(pressed.preventDefault).toHaveBeenCalledOnce();
}

it.each([
    ['an empty code', '', 'A room code has 6 characters.'],
    [
        'a malformed code',
        'K7/2PX',
        'Room codes have only letters and digits. Check the code.',
    ],
])(
    'says why %s cannot be right, at the field, each time',
    (_, code, message) => {
        type(code);

        submit();
        expect(render().fieldError).toBe(message);
        expect(field.focus).toHaveBeenCalledTimes(1);

        submit();
        expect(field.focus).toHaveBeenCalledTimes(2);

        expect(render().field.value).toBe(code);
        expect(calls).toEqual([]);
    },
);

it('cleans a right code and visits its room, without the error of the try before', () => {
    submit();
    type(' k7m-2 px ');
    submit();

    expect(calls.map(({ url }) => url)).toEqual([
        '/games/destination-goteborg/rooms/K7M2PX',
    ]);
    expect(render()).toMatchObject({ fieldError: null, isBusy: true });
});

it('does nothing on a second press while the first is on its way', () => {
    type('K7M2PX');
    submit();
    submit();

    expect(calls).toHaveLength(1);
});

it('keeps the code and can be sent again after a visit that failed', () => {
    type('K7M2PX');
    submit();
    calls[0].options.onNetworkError();
    calls[0].options.onFinish({ cancelled: false });

    expect(render()).toMatchObject({
        error: { kind: 'offline' },
        isBusy: false,
        field: { value: 'K7M2PX' },
    });

    submit();
    expect(calls).toHaveLength(2);
});
