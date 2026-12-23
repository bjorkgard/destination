import { expect, it } from 'vite-plus/test';
import { lidFiles } from './lid-files';

const all = {
    '../../games/harbour-lights/lid-448.avif': '/small.avif',
    '../../games/harbour-lights/lid-896.avif': '/large.avif',
    '../../games/harbour-lights/lid-448.webp': '/small.webp',
    '../../games/harbour-lights/lid-896.webp': '/large.webp',
};

it('gives both widths of each format', () => {
    expect(lidFiles('harbour-lights', all)).toEqual({
        avif: '/small.avif 448w, /large.avif 896w',
        webp: '/small.webp 448w, /large.webp 896w',
        fallback: '/small.webp',
    });
});

it.each(Object.keys(all))('gives nothing without %s', (missing) => {
    const rest = Object.fromEntries(
        Object.entries(all).filter(([path]) => path !== missing),
    );

    expect(lidFiles('harbour-lights', rest)).toBeNull();
});
