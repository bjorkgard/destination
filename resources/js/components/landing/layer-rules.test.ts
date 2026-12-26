import { describe, expect, it } from 'vite-plus/test';
import layerFile from '../../../games/destination-goteborg/landing/layer.json';
import stills from '../../../games/destination-goteborg/landing/stills.json';
import otherFile from '../../../../tests/Fixtures/landing/public-counter/layer.json';
import otherScene from '../../../../tests/Fixtures/landing/public-counter/scene.json';
import scene from '../../../../tests/Fixtures/landing/scene.json';
import {
    createSlowWatch,
    fileAddress,
    leanOf,
    lightOf,
    riseOf,
    scaleOf,
    sizeNameOf,
    tramArea,
} from './layer-rules';
import type { LayerFile } from './layer-rules';

const layer = { ...scene, ...(layerFile as unknown as LayerFile) };
const other = { ...otherScene, ...(otherFile as unknown as LayerFile) };

describe('sizeNameOf', () => {
    const image = (file: string, state = {}) => ({
        complete: true,
        naturalWidth: 1280,
        currentSrc: `https://example.com/landing/${file}?v=1`,
        ...state,
    });

    it('knows every AVIF still that the page can draw', () => {
        const names = stills.sources.flatMap(({ still, widths }) =>
            widths.map((width) => `${still}-${width}`),
        );

        expect(
            names.map((name) => sizeNameOf(layer, image(`table-${name}.avif`))),
        ).toEqual(names);
    });

    it.each([
        ['a WebP', image('table-wide-1280.webp')],
        ['a size without pieces', image('table-wide-9999.avif')],
        ['another picture', image('draft-lit-wide-1280.avif')],
        ['no picture yet', image('', { currentSrc: '' })],
        [
            'a picture that is about to change',
            image('table-wide-1280.avif', { complete: false }),
        ],
        ['a broken file', image('table-wide-1280.avif', { naturalWidth: 0 })],
    ])('has no pieces for %s', (_kind, still) => {
        expect(sizeNameOf(layer, still)).toBeNull();
    });

    it('knows only the sizes of its own game', () => {
        const still = image('table-wide-2560.avif');

        expect(sizeNameOf(layer, still)).toBe('wide-2560');
        expect(sizeNameOf(other, still)).toBeNull();
    });
});

it('gives every piece the folder of its game and the version of the layer', () => {
    expect(fileAddress(layer, 'tall-720', 'tram-1')).toBe(
        `/landing/destination-goteborg/layer/tall-720-tram-1.avif?v=${layerFile.version}`,
    );
    expect(fileAddress(other, 'tall-720', 'counter')).toBe(
        '/landing/public-counter/layer/tall-720-counter.avif?v=1a7e4000',
    );
});

it('lifts a card 18 px of 1280, and as much for its width in every other still', () => {
    const width = (name: 'wide-1280' | 'tall-720') => {
        const xs = layerFile.sizes[name].pieces['tram-card'].outline.map(
            ([x]) => x,
        );

        return Math.max(...xs) - Math.min(...xs);
    };

    expect(riseOf(layer, 'wide-1280')).toBe(18);
    expect(riseOf(layer, 'wide-2560')).toBe(36);
    expect(riseOf(layer, 'tall-720') / width('tall-720')).toBeCloseTo(
        18 / width('wide-1280'),
        2,
    );
    // The outline of the piece that it measures is 100 px wide, and here 50.
    expect(riseOf(other, 'wide-1280')).toBe(18);
    expect(riseOf(other, 'tall-720')).toBe(9);
});

describe('scaleOf', () => {
    const size: [number, number] = [720, 1280];

    it('covers a still that is drawn on whole pixels', () => {
        const edges = { left: -40, top: 64, right: 320, bottom: 704 };

        expect(scaleOf(edges, size, 1)).toEqual([0.5, 0.5]);
    });

    it('rounds the edges to the pixels of the screen, as the browser does', () => {
        const edges = { left: -0.4, top: 63.6, right: 360.6, bottom: 704.4 };
        const [across, down] = scaleOf(edges, size, 1);
        const [sharpAcross, sharpDown] = scaleOf(edges, size, 2);

        expect([across * 720, down * 1280]).toEqual([361, 640]);
        expect([sharpAcross * 720, sharpDown * 1280]).toEqual([361, 641]);
    });
});

describe('tramArea', () => {
    const outline: [number, number][] = [
        [100, 200],
        [180, 240],
        [140, 300],
    ];

    it('covers the tram at rest', () => {
        expect(tramArea(outline, [1, 1])).toEqual({
            left: 100,
            top: 200,
            width: 80,
            height: 100,
        });
    });

    it('grows round the middle of a small tram to 44 px on the screen', () => {
        expect(tramArea(outline, [0.5, 0.5])).toEqual({
            left: 96,
            top: 200,
            width: 88,
            height: 100,
        });
        expect(tramArea(outline, [0.25, 0.25])).toEqual({
            left: 52,
            top: 162,
            width: 176,
            height: 176,
        });
    });
});

describe('the light', () => {
    it('begins where the text zone of each still ends', () => {
        const [, , , left] = lightOf(layer, 'wide-1280').edges;
        const [, , below] = lightOf(layer, 'tall-720').edges;

        expect(left).toBeCloseTo(0.45 * 1280);
        expect(below).toBeCloseTo(0.43 * 1280);
        expect(lightOf(other, 'wide-1280').edges[3]).toBeCloseTo(0.4 * 1280);
        expect(lightOf(other, 'tall-720').edges[2]).toBeCloseTo(0.4 * 1280);
    });

    it.each([
        ['wide-1280', 'right'],
        ['wide-2560', 'right'],
        ['tall-720', 'top'],
        ['tall-1080', 'top'],
    ])('is clear where it meets the text zone: %s', (sizeName, away) => {
        expect(lightOf(layer, sizeName).mask).toMatch(
            new RegExp(`^linear-gradient\\(to ${away}, transparent, #000 `),
        );
    });

    it('leans at most 4% of the wide picture', () => {
        expect(lightOf(layer, 'wide-1280').reach).toBe(51);
        expect(lightOf(layer, 'wide-2560').reach).toBe(102);
    });

    it.each([
        ['at the left edge', 0, -1],
        ['halfway to the pool', 300, -0.5],
        ['over the pool', 600, 0],
        ['halfway past the pool', 800, 0.5],
        ['at the right edge', 1000, 1],
        ['past the right edge', 1500, 1],
        ['past the left edge', -200, -1],
    ])(
        'leans as far as the pointer is from its pool: %s',
        (_at, across, lean) => {
            expect(leanOf(across, 600, 1000)).toBeCloseTo(lean);
        },
    );
});

describe('createSlowWatch', () => {
    /** After which movement the watch gave up, from the frames a second of each. */
    function run(rates: number[]): number | null {
        const isTooSlow = createSlowWatch();
        const at = rates.findIndex((rate) => isTooSlow(rate, 1000));

        return at === -1 ? null : at + 1;
    }

    it('gives up after three slow movements in a row, not counting the first', () => {
        expect(run([10, 20, 20, 20])).toBe(4);
        expect(run([60, 29, 29, 29])).toBe(4);
    });

    it('starts again after a movement that is fast enough', () => {
        expect(run([60, 20, 20, 30, 20, 20])).toBeNull();
        expect(run([60, 20, 20, 30, 20, 20, 20])).toBe(7);
    });

    it('takes a screen that draws 30 frames a second as fast enough, also with a rounded clock', () => {
        const isTooSlow = createSlowWatch();

        expect(
            Array.from({ length: 9 }, () => isTooSlow(5, 167)),
        ).not.toContain(true);
    });

    it('passes over a movement that ended before it was drawn', () => {
        const isTooSlow = createSlowWatch();
        const answers = [
            [60, 1000],
            [20, 1000],
            [20, 1000],
            [0, 0],
            [20, 1000],
        ].map(([frames, passed]) => isTooSlow(frames, passed));

        expect(answers).toEqual([false, false, false, false, true]);
    });
});
