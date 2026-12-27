import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import tapUrl from '@/components/sound/tap.mp3?url&no-inline';

type Request = {
    url: string;
    answer: (isOk?: boolean) => Promise<void>;
    lose: () => Promise<void>;
};

type Volume = {
    gain: { value: number };
    output?: object;
    connect: (output: object) => void;
};

const MOVE = '/move.mp3';
const CARD = '/card.mp3';

let requests: Request[];
/** Every sound that was started: its file, and the volume control it goes through. */
let played: { url: string; volume: Volume }[];
let contexts: FakeAudioContext[];
let isRefused: boolean;
let stored: Map<string, string>;

/** Lets what waits for an answer go on. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

class FakeAudioContext {
    state = 'suspended';
    destination = {};

    constructor() {
        contexts.push(this);
    }

    async resume() {
        if (isRefused) {
            throw new Error('Not inside a press.');
        }

        this.state = 'running';
    }

    createGain(): Volume {
        const volume: Volume = {
            gain: { value: 1 },
            connect: (output) => {
                volume.output = output;
            },
        };

        return volume;
    }

    async decodeAudioData(url: string) {
        return { url };
    }

    createBufferSource() {
        const source = {
            buffer: null as { url: string } | null,
            volume: null as Volume | null,
            connect: (volume: Volume) => {
                source.volume = volume;
            },
            start: () =>
                played.push({
                    url: source.buffer!.url,
                    volume: source.volume!,
                }),
        };

        return source;
    }
}

function fakeFetch(url: string) {
    return new Promise((resolve, reject) => {
        requests.push({
            url,
            answer: (ok = true) => {
                resolve({ ok, arrayBuffer: async () => url });

                return settle();
            },
            lose: () => {
                reject(new TypeError('Failed to fetch'));

                return settle();
            },
        });
    });
}

/** The module as a new document loads it, on a page with two sounds. */
async function openPage({
    refusesStorage = false,
}: { refusesStorage?: boolean } = {}) {
    const refuse = () => {
        throw new Error('Storage is blocked.');
    };

    vi.stubGlobal(
        'window',
        Object.assign(new EventTarget(), {
            localStorage: {
                getItem: refusesStorage
                    ? refuse
                    : (key: string) => stored.get(key) ?? null,
                setItem: refusesStorage
                    ? refuse
                    : (key: string, value: string) => stored.set(key, value),
            },
        }),
    );
    vi.resetModules();

    const sound = await import('./sound');

    return { ...sound, leave: sound.listenForPresses(() => [MOVE, CARD]) };
}

const press = () => window.dispatchEvent(new Event('click'));
const urls = () => requests.map(({ url }) => url);
const request = (url: string) => requests.findLast((each) => each.url === url)!;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance'] });
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('fetch', fakeFetch);
    requests = [];
    played = [];
    contexts = [];
    isRefused = false;
    stored = new Map();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('the choice', () => {
    it('is on and low until the player chooses, and stores nothing before', async () => {
        const { soundChoice } = await openPage();

        press();

        expect(soundChoice()).toEqual({ isOn: true, volume: 'low' });
        expect(stored.size).toBe(0);
    });

    it.each([
        'no json',
        'null',
        '{"isOn":false}',
        '{"volume":"high"}',
        '{"isOn":"no","volume":"high"}',
        '{"isOn":false,"volume":"loud"}',
        '{"isOn":false,"volume":"toString"}',
        '{"isOn":false,"volume":["high"]}',
    ])('is on and low with the broken entry %s', async (entry) => {
        stored.set('sound', entry);

        const { soundChoice } = await openPage();

        expect(soundChoice()).toEqual({ isOn: true, volume: 'low' });
    });

    it('comes back when the page is loaded again', async () => {
        const { chooseSound } = await openPage();

        chooseSound({ volume: 'high' });
        chooseSound({ isOn: false });

        expect((await openPage()).soundChoice()).toEqual({
            isOn: false,
            volume: 'high',
        });
    });

    it('lasts as long as the page where storage is refused', async () => {
        const { chooseSound, soundChoice } = await openPage({
            refusesStorage: true,
        });

        chooseSound({ isOn: false });

        expect(soundChoice()).toEqual({ isOn: false, volume: 'low' });
    });
});

describe('before a sound can be heard', () => {
    it('makes and fetches nothing before the first press', async () => {
        const { playSound } = await openPage();

        playSound(MOVE);
        expect(contexts).toHaveLength(0);
        expect(requests).toHaveLength(0);

        press();
        expect(contexts).toHaveLength(1);
        expect(urls()).toEqual([MOVE, CARD]);
    });

    it('makes and fetches nothing while sound is off, also when a level is picked', async () => {
        stored.set('sound', '{"isOn":false,"volume":"low"}');
        const { chooseSound, soundChoice } = await openPage();

        press();
        chooseSound({ volume: 'medium' });

        expect(soundChoice()).toEqual({ isOn: false, volume: 'medium' });
        expect(contexts).toHaveLength(0);
        expect(requests).toHaveLength(0);
    });

    it('keeps the choice in a browser without Web Audio, and fetches nothing', async () => {
        vi.stubGlobal('AudioContext', undefined);
        const { chooseSound, playSound, soundChoice } = await openPage();

        press();
        chooseSound({ volume: 'high' });
        playSound(MOVE);

        expect(soundChoice().volume).toBe('high');
        expect(requests).toHaveLength(0);
    });

    it('starts at a later press when the browser refused the first', async () => {
        const { playSound } = await openPage();

        isRefused = true;
        press();
        await request(MOVE).answer();
        playSound(MOVE);
        expect(played).toHaveLength(0);

        isRefused = false;
        press();
        playSound(MOVE);
        expect(played).toHaveLength(1);
        expect(contexts).toHaveLength(1);
    });
});

describe('a sound of a game', () => {
    it('is left out while its file is on its way, and is not played later', async () => {
        const { playSound } = await openPage();

        press();
        playSound(MOVE);
        await request(MOVE).answer();
        expect(played).toHaveLength(0);

        playSound(MOVE);
        expect(played.map(({ url }) => url)).toEqual([MOVE]);
    });

    it('is left out while the browser has paused the audio, and is not played later', async () => {
        const { playSound } = await openPage();

        press();
        await request(MOVE).answer();
        contexts[0].state = 'interrupted';
        playSound(MOVE);
        press();
        await settle();
        expect(played).toHaveLength(0);

        playSound(MOVE);
        expect(played).toHaveLength(1);
    });

    it('is left out while sound is off, and is not played later', async () => {
        const { chooseSound, playSound } = await openPage();

        press();
        await request(MOVE).answer();
        chooseSound({ isOn: false });
        playSound(MOVE);
        chooseSound({ isOn: true });
        await settle();

        expect(played).toHaveLength(0);
    });

    it('is silenced when sound is turned off while it plays', async () => {
        const { chooseSound, playSound } = await openPage();

        press();
        await request(MOVE).answer();
        playSound(MOVE);
        expect(played[0].volume.gain.value).toBeGreaterThan(0);

        chooseSound({ isOn: false });
        expect(played[0].volume.gain.value).toBe(0);
    });

    it('goes to the output, at the low level on a first visit', async () => {
        const { playSound } = await openPage();

        press();
        await request(MOVE).answer();
        playSound(MOVE);

        expect(played[0].volume.output).toBe(contexts[0].destination);
        expect(played[0].volume.gain.value).toBe(0.25);
    });

    it('is louder for each level', async () => {
        const { chooseSound, playSound } = await openPage();

        press();
        await request(MOVE).answer();
        playSound(MOVE);

        const [low, medium, high] = (['low', 'medium', 'high'] as const).map(
            (volume) => {
                chooseSound({ volume });

                return played[0].volume.gain.value;
            },
        );

        expect([low, medium, high]).toEqual([0.25, 0.5, 1]);
    });

    it('is fetched again at the next press when that failed, without stopping the others', async () => {
        const { playSound } = await openPage();

        press();
        await request(MOVE).lose();
        await request(CARD).answer();
        playSound(CARD);
        expect(played.map(({ url }) => url)).toEqual([CARD]);

        press();
        expect(urls()).toEqual([MOVE, CARD, MOVE]);

        await request(MOVE).answer(false);
        press();
        expect(urls()).toEqual([MOVE, CARD, MOVE, MOVE]);

        await request(MOVE).answer();
        playSound(MOVE);
        expect(played.map(({ url }) => url)).toEqual([CARD, MOVE]);
    });
});

describe('the click of the switch', () => {
    beforeEach(() => stored.set('sound', '{"isOn":false,"volume":"low"}'));

    it('is heard when its file arrives, and the files of the page are fetched too', async () => {
        const { chooseSound } = await openPage();

        chooseSound({ isOn: true });
        expect(contexts[0].state).toBe('running');
        expect(urls().toSorted()).toEqual([MOVE, CARD, tapUrl].toSorted());
        expect(played).toHaveLength(0);

        vi.advanceTimersByTime(900);
        await request(tapUrl).answer();
        expect(played.map(({ url }) => url)).toEqual([tapUrl]);
    });

    it('is left out when its file takes more than a second', async () => {
        const { chooseSound } = await openPage();

        chooseSound({ isOn: true });
        vi.advanceTimersByTime(1001);
        await request(tapUrl).answer();

        expect(played).toHaveLength(0);
    });

    it('is left out when sound is turned off first', async () => {
        const { chooseSound } = await openPage();

        chooseSound({ isOn: true });
        chooseSound({ isOn: false });
        await request(tapUrl).answer();

        expect(played).toHaveLength(0);
    });

    it('is left out when the player leaves the page first', async () => {
        const { chooseSound, leave } = await openPage();

        chooseSound({ isOn: true });
        leave();
        await request(tapUrl).answer();

        expect(played).toHaveLength(0);
    });

    it('fetches none of the files of a page the player has left', async () => {
        const { chooseSound, leave } = await openPage();

        leave();
        chooseSound({ isOn: true });

        expect(urls()).toEqual([tapUrl]);
    });

    it('is heard once for the newest of several choices, and at each level after that', async () => {
        const { chooseSound } = await openPage();

        chooseSound({ isOn: true });
        chooseSound({ volume: 'high' });
        await request(tapUrl).answer();
        expect(played).toHaveLength(1);

        chooseSound({ volume: 'medium' });
        await settle();
        expect(played).toHaveLength(2);
        expect(urls().filter((url) => url === tapUrl)).toHaveLength(1);
    });
});
