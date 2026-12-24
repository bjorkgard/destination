import { expect, it } from 'vite-plus/test';
import { layerAllowed } from './layer-gates';

const ok = {
    reducedMotion: false,
    saveData: false,
    reducedData: false,
    fellBack: false,
    forcedColors: false,
};

it('loads the layer when every gate passes', () => {
    expect(layerAllowed(ok)).toBe(true);
});

it.each(Object.keys(ok).map((gate) => [gate]))(
    'keeps the still when %s says so',
    (gate) => {
        expect(layerAllowed({ ...ok, [gate]: true })).toBe(false);
    },
);
