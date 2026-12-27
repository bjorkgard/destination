import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';

const page = vi.hoisted(() => ({
    leave: undefined as (() => void) | void,
    /** What a component that shows the choice is told. */
    onChange: vi.fn(),
}));

// Without a browser: an effect runs at once, and its cleanup is kept until the test leaves the page.
vi.mock('react', () => ({
    useEffectEvent: (callback: unknown) => callback,
    useEffect: (effect: () => (() => void) | void) => {
        page.leave = effect();
    },
    useSyncExternalStore: (
        subscribe: (callback: () => void) => () => void,
        read: () => unknown,
    ) => {
        subscribe(page.onChange);

        return read();
    },
}));

let contexts: { state: string }[];
let stored: string | null;
const fetchFile = vi.fn();
const start = vi.fn();

beforeEach(() => {
    vi.clearAllMocks();
    contexts = [];
    stored = null;
    fetchFile.mockResolvedValue({ ok: true, arrayBuffer: async () => null });
    vi.stubGlobal('fetch', fetchFile);
    vi.stubGlobal(
        'AudioContext',
        class {
            state = 'suspended';

            constructor() {
                contexts.push(this);
            }

            async resume() {
                this.state = 'running';
            }

            createGain = () => ({ gain: { value: 1 }, connect: () => {} });
            decodeAudioData = async () => ({});
            createBufferSource = () => ({ connect: () => {}, start });
        },
    );
    vi.stubGlobal(
        'window',
        Object.assign(new EventTarget(), {
            localStorage: { getItem: () => stored, setItem: () => {} },
        }),
    );
    vi.resetModules();
});

afterEach(() => vi.unstubAllGlobals());

/** A choice made in another tab. */
function chooseElsewhere(entry: string | null, key: string | null = 'sound') {
    stored = entry;
    window.dispatchEvent(Object.assign(new Event('storage'), { key }));
}

it.each(['click', 'keydown'])(
    'starts the audio at a %s, and plays a file by its name',
    async (type) => {
        const { useSounds } = await import('./use-sounds');
        const play = useSounds({ move: '/move.mp3' });

        expect(contexts).toHaveLength(0);

        window.dispatchEvent(new Event(type));
        expect(contexts[0].state).toBe('running');
        expect(fetchFile).toHaveBeenCalledExactlyOnceWith('/move.mp3');

        await vi.waitFor(() => {
            play('move');
            expect(start).toHaveBeenCalledOnce();
        });
    },
);

it('starts paused audio again at the next press', async () => {
    const { useSounds } = await import('./use-sounds');

    useSounds({ move: '/move.mp3' });
    window.dispatchEvent(new Event('click'));
    contexts[0].state = 'interrupted';
    window.dispatchEvent(new Event('click'));

    expect(contexts[0].state).toBe('running');
    expect(contexts).toHaveLength(1);
});

it('stops listening when the player leaves the page', async () => {
    const { useSounds } = await import('./use-sounds');

    useSounds({ move: '/move.mp3' });
    page.leave!();
    window.dispatchEvent(new Event('click'));
    window.dispatchEvent(new Event('keydown'));

    expect(contexts).toHaveLength(0);
    expect(fetchFile).not.toHaveBeenCalled();
});

it('takes over a choice made in another tab, without starting the audio', async () => {
    const { useSoundChoice } = await import('./use-sounds');

    expect(useSoundChoice()).toEqual({ isOn: true, volume: 'low' });

    chooseElsewhere('{"isOn":false,"volume":"high"}');
    expect(page.onChange).toHaveBeenCalledOnce();
    expect(useSoundChoice()).toEqual({ isOn: false, volume: 'high' });

    // The storage was emptied, which names no entry.
    chooseElsewhere(null, null);
    expect(useSoundChoice()).toEqual({ isOn: true, volume: 'low' });
    expect(contexts).toHaveLength(0);
});

it('does not care what another tab stores for something else', async () => {
    const { useSoundChoice } = await import('./use-sounds');

    useSoundChoice();
    chooseElsewhere('{"isOn":false,"volume":"high"}', 'chat');

    expect(page.onChange).not.toHaveBeenCalled();
});
