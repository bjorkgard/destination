import tapUrl from '@/components/sound/tap.mp3?url&no-inline';

/** How loud each level is, where 1 is the file as it was made. */
const LEVELS = { low: 0.25, medium: 0.5, high: 1 };

export type SoundLevel = keyof typeof LEVELS;

/** What the player chose, for every game in this browser. */
export type SoundChoice = { isOn: boolean; volume: SoundLevel };

export const DEFAULT_SOUND: SoundChoice = { isOn: true, volume: 'low' };

const STORAGE_KEY = 'sound';

/** How long the click of the switch may wait for its file, in milliseconds. */
const TAP_PATIENCE = 1000;

let choice = readChoice();
const listeners = new Set<() => void>();

/** The browser's audio, made at the first press and kept for the visit. Every sound goes through its one volume. */
let audio: { context: AudioContext; volume: GainNode } | undefined;
const loads = new Map<string, Promise<void>>();
const sounds = new Map<string, AudioBuffer>();

/** What a press does on each page that listens. */
const presses = new Set<() => void>();
let latestTap = 0;

export const soundChoice = (): SoundChoice => choice;

export function subscribeToSound(callback: () => void): () => void {
    listeners.add(callback);

    return () => listeners.delete(callback);
}

/** Must be called inside a press, since the browser starts no audio outside one. */
export function chooseSound(changes: Partial<SoundChoice>): void {
    takeChoice({ ...choice, ...changes });

    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
    } catch {
        // Nothing to keep it in. It lasts until the page is loaded again.
    }

    if (choice.isOn) {
        presses.forEach((press) => press());
        void playTap();
    }
}

/** Starts the audio and fetches the files at a press or a key, until the answer is called. */
export function listenForPresses(files: () => string[]): () => void {
    const press = () => {
        if (choice.isOn && startAudio()) {
            files().forEach((url) => void load(url));
        }
    };

    presses.add(press);
    // On the way down, so that nothing on the page can keep a press from it.
    window.addEventListener('click', press, { capture: true });
    window.addEventListener('keydown', press, { capture: true });

    return () => {
        presses.delete(press);
        window.removeEventListener('click', press, { capture: true });
        window.removeEventListener('keydown', press, { capture: true });
        latestTap++;
    };
}

/** Plays now or not at all. A sound kept for later would come together with all the others that were missed. */
export function playSound(url: string): void {
    const sound = sounds.get(url);

    if (!choice.isOn || !sound || audio?.context.state !== 'running') {
        return;
    }

    const source = audio.context.createBufferSource();

    source.buffer = sound;
    source.connect(audio.volume);
    source.start();
}

/** The click that tells how loud it is. It alone may wait, since the press that turns sound on also fetches it. */
async function playTap(): Promise<void> {
    const tap = ++latestTap;
    const start = performance.now();
    const started = startAudio();

    if (!started) {
        return;
    }

    await Promise.all([started, load(tapUrl)]);

    if (tap === latestTap && performance.now() - start <= TAP_PATIENCE) {
        playSound(tapUrl);
    }
}

function startAudio(): Promise<void> | undefined {
    try {
        audio ??= createAudio();
    } catch {
        // A browser without Web Audio. The choice is kept, and nothing is heard.
        return undefined;
    }

    // Refused, or paused again later: the next press tries again.
    return audio.context.resume().catch(() => {});
}

function createAudio() {
    const context = new AudioContext();
    const volume = context.createGain();

    volume.gain.value = loudness();
    volume.connect(context.destination);

    return { context, volume };
}

/** Each file once. One that failed is tried again at the next press. */
function load(url: string): Promise<void> {
    const loading =
        loads.get(url) ??
        fetchSound(url).catch(() => {
            loads.delete(url);
        });

    loads.set(url, loading);

    return loading;
}

async function fetchSound(url: string): Promise<void> {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`No sound at ${url}`);
    }

    sounds.set(
        url,
        await audio!.context.decodeAudioData(await response.arrayBuffer()),
    );
}

function loudness(): number {
    return choice.isOn ? LEVELS[choice.volume] : 0;
}

function takeChoice(next: SoundChoice): void {
    choice = next;
    latestTap++;

    if (audio) {
        audio.volume.gain.value = loudness();
    }

    listeners.forEach((listener) => listener());
}

function readChoice(): SoundChoice {
    try {
        const stored: unknown = JSON.parse(
            window.localStorage.getItem(STORAGE_KEY) ?? 'null',
        );

        return isChoice(stored) ? stored : DEFAULT_SOUND;
    } catch {
        return DEFAULT_SOUND;
    }
}

function isChoice(value: unknown): value is SoundChoice {
    const { isOn, volume } = (value ?? {}) as Partial<SoundChoice>;

    return (
        typeof isOn === 'boolean' &&
        typeof volume === 'string' &&
        Object.hasOwn(LEVELS, volume)
    );
}

// Heard for the whole visit, so that sound turned off in one tab is off in every other.
if (typeof window !== 'undefined') {
    window.addEventListener('storage', ({ key }) => {
        // Without a key the whole storage was emptied.
        if (key === STORAGE_KEY || key === null) {
            takeChoice(readChoice());
        }
    });
}
