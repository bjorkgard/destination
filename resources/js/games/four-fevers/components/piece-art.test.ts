import { isValidElement } from 'react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { draw, leave } from '../fakes.test-helper';
import { BOARD } from '../lib/map-view';
import { saved } from '../lib/saved.test-helper';
import { MapDrawing, WorldMap } from './world-map';

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../fakes.test-helper')).hooks,
}));

/** The addresses that the browser was asked for, and how each request can end. */
let requests: { src: string; load: () => void; fail: () => void }[];
/** What the player has asked the system for. */
let contrast: { matches: boolean; change: () => void };

beforeEach(() => {
    requests = [];
    contrast = { matches: false, change: () => {} };
    vi.stubGlobal(
        'Image',
        class {
            src = '';

            decode() {
                return new Promise<void>((load, fail) =>
                    requests.push({
                        src: this.src,
                        load,
                        fail: () => fail(new Error('no picture')),
                    }),
                );
            }
        },
    );
    vi.stubGlobal('matchMedia', (query: string) => ({
        get matches() {
            return query === '(prefers-contrast: more)' && contrast.matches;
        },
        addEventListener: (_: string, listener: () => void) => {
            contrast.change = listener;
        },
        removeEventListener: () => {
            contrast.change = () => {};
        },
    }));
});

afterEach(() => {
    leave();
    vi.unstubAllGlobals();
});

function find(at: unknown): ReactElement | undefined {
    if (Array.isArray(at)) {
        return at.map(find).find((found) => found !== undefined);
    }

    if (!isValidElement(at)) {
        return undefined;
    }

    return at.type === MapDrawing
        ? at
        : find((at.props as { children?: unknown }).children);
}

/** The picture that the map gives to its drawing. */
async function shownPicture(): Promise<string | null> {
    // What the browser has answered comes first.
    await new Promise((resolve) => setTimeout(resolve));

    const page = draw(() =>
        WorldMap({
            table: saved('chain-of-outbreaks'),
            news: null,
            replays: 0,
            onPlay: () => {},
            view: {
                scroller: () => {},
                scale: 0.75,
                space: { above: 0, below: 0 },
                part: BOARD,
                isScrollable: true,
            } as unknown as Parameters<typeof WorldMap>[0]['view'],
            marks: new Map(),
            picked: null,
            isShaded: false,
            onPress: () => {},
            onOpen: () => {},
        }),
    );

    return (find(page)!.props as Parameters<typeof MapDrawing>[0]).picture;
}

const { avif, webp } = saved('start').map.sheet.pictures;

it('gives the map the picture when it is ready to be drawn, and loads it once', async () => {
    expect(await shownPicture()).toBeNull();
    expect(requests.map(({ src }) => src)).toEqual([avif]);

    requests[0].load();

    expect(await shownPicture()).toBe(avif);
    expect(await shownPicture()).toBe(avif);
    expect(requests).toHaveLength(1);
});

it('shows the WebP in a browser that cannot decode the AVIF', async () => {
    await shownPicture();
    requests[0].fail();

    expect(await shownPicture()).toBeNull();
    expect(requests.map(({ src }) => src)).toEqual([avif, webp]);

    requests[1].load();

    expect(await shownPicture()).toBe(webp);
});

it('leaves the flat symbols when both pictures fail', async () => {
    await shownPicture();
    requests[0].fail();
    await shownPicture();
    requests[1].fail();

    expect(await shownPicture()).toBeNull();
    expect(requests).toHaveLength(2);
});

it('loads nothing for a player who asks for more contrast', async () => {
    contrast.matches = true;

    expect(await shownPicture()).toBeNull();
    expect(requests).toEqual([]);
});

it('goes back to the flat symbols when the player asks for more contrast in the middle of a match', async () => {
    await shownPicture();
    requests[0].load();
    await shownPicture();

    contrast.matches = true;
    contrast.change();

    expect(await shownPicture()).toBeNull();

    contrast.matches = false;
    contrast.change();

    expect(await shownPicture()).toBe(avif);
    expect(requests).toHaveLength(1);
});

it('does not show a picture that comes after the player has asked for more contrast', async () => {
    await shownPicture();
    contrast.matches = true;
    contrast.change();
    requests[0].load();

    expect(await shownPicture()).toBeNull();
});
