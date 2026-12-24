import { afterEach, expect, it, vi } from 'vite-plus/test';
import { layerAllowed, readLayerGates } from './layer-gates';

const ok = {
    reducedMotion: false,
    saveData: false,
    reducedData: false,
    fellBack: false,
    forcedColors: false,
};

afterEach(() => vi.unstubAllGlobals());

it('loads the layer when every gate passes', () => {
    expect(layerAllowed(ok)).toBe(true);
});

it.each(Object.keys(ok).map((gate) => [gate]))(
    'keeps the still when %s says so',
    (gate) => {
        expect(layerAllowed({ ...ok, [gate]: true })).toBe(false);
    },
);

/** A browser in which only one thing speaks against the layer: a media query, a mark in the storage or data saving. */
function stubBrowser(against: string) {
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === against,
    }));
    vi.stubGlobal('sessionStorage', {
        getItem: (key: string) => (key === against ? '1' : null),
    });
    vi.stubGlobal('navigator', {
        connection: { saveData: against === 'saveData' },
    });
}

it('reads no gate as closed in a browser that says nothing', () => {
    stubBrowser('nothing');

    expect(readLayerGates()).toEqual(ok);
});

it.each([
    ['reducedMotion', '(prefers-reduced-motion: reduce)'],
    ['saveData', 'saveData'],
    ['reducedData', '(prefers-reduced-data: reduce)'],
    ['fellBack', 'city-fallback'],
    ['forcedColors', '(forced-colors: active)'],
])('reads %s from the browser', (gate, against) => {
    stubBrowser(against);

    expect(readLayerGates()).toEqual({ ...ok, [gate]: true });
});
