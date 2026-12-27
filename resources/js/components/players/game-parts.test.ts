import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import type { GameParts, PlayedGame } from '@/types/profile';
import { gameParts, loadGameParts, shownSlugs } from './game-parts';

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

const part: GameParts = { Mark: () => null };

/** The answers are kept for as long as the module lives, so every test has slugs of its own. */
const filesOf = (loaders: Record<string, () => Promise<GameParts>>) =>
    Object.fromEntries(
        Object.entries(loaders).map(([slug, load]) => [
            `../../games/${slug}/profile.tsx`,
            load,
        ]),
    );

const isSettled = async (promise: Promise<void>) => {
    let settled = false;

    void promise.then(() => {
        settled = true;
    });
    await vi.advanceTimersByTimeAsync(0);

    return settled;
};

it('fetches only the parts of the games asked for', async () => {
    const asked = vi.fn(() => Promise.resolve(part));
    const other = vi.fn(() => Promise.resolve(part));

    await loadGameParts(['asked'], filesOf({ asked, other }));

    expect(asked).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(gameParts('asked')).toBe(part);
    // Nothing waits for the limit any more.
    expect(vi.getTimerCount()).toBe(0);
});

it('fetches nothing without games', async () => {
    const unasked = vi.fn(() => Promise.resolve(part));

    await loadGameParts([], filesOf({ unasked }));

    expect(unasked).not.toHaveBeenCalled();
});

it('gives null for a part that fails, and keeps the others', async () => {
    await loadGameParts(
        ['failing', 'standing'],
        filesOf({
            failing: () => Promise.reject(new Error('gone')),
            standing: () => Promise.resolve(part),
        }),
    );

    expect(gameParts('failing')).toBeNull();
    expect(gameParts('standing')).toBe(part);
});

it('gives up on a late part after 5 seconds, for good', async () => {
    let arrive: (value: GameParts) => void = () => {};
    const late = vi.fn(
        () =>
            new Promise<GameParts>((resolve) => {
                arrive = resolve;
            }),
    );
    const files = filesOf({ late });
    const loading = loadGameParts(['late'], files);

    await vi.advanceTimersByTimeAsync(4999);
    expect(await isSettled(loading)).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(await isSettled(loading)).toBe(true);
    expect(gameParts('late')).toBeNull();

    arrive(part);
    await vi.advanceTimersByTimeAsync(0);
    expect(gameParts('late')).toBeNull();

    expect(await isSettled(loadGameParts(['late'], files))).toBe(true);
    expect(late).toHaveBeenCalledTimes(1);
    expect(gameParts('late')).toBeNull();
});

it('neither fetches nor waits again for a part it has', async () => {
    const kept = vi.fn(() => Promise.resolve(part));
    const files = filesOf({ kept });

    await loadGameParts(['kept'], files);

    expect(await isSettled(loadGameParts(['kept'], files))).toBe(true);
    expect(kept).toHaveBeenCalledTimes(1);
});

it('shares the wait that is under way', async () => {
    const slow = vi.fn(
        () =>
            new Promise<GameParts>((resolve) => {
                setTimeout(resolve, 3000, part);
            }),
    );
    const files = filesOf({ slow });

    void loadGameParts(['slow'], files);
    await vi.advanceTimersByTimeAsync(2000);

    const second = loadGameParts(['slow'], files);

    expect(await isSettled(second)).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await isSettled(second)).toBe(true);
    expect(slow).toHaveBeenCalledTimes(1);
    expect(gameParts('slow')).toBe(part);
});

it('gives nothing for a game without a file', async () => {
    await loadGameParts(['plain'], {});

    expect(gameParts('plain')).toEqual({});
});

it('asks for the game shown alone, or for every game in the list', () => {
    const numbers = { games: 1, wins: 0 };
    const games = ['one', 'two'].map((slug): PlayedGame => ({
        slug,
        name: slug,
        lastPlayed: '3 Dec',
        people: numbers,
        bots: numbers,
    }));

    expect(
        shownSlugs({ games, selected: { slug: 'two', name: 'two' } }),
    ).toEqual(['two']);
    expect(shownSlugs({ games, selected: null })).toEqual(['one', 'two']);
    expect(shownSlugs({ games: [], selected: null })).toEqual([]);
});
