import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { WorldGround } from './world-ground';

const { map } = saved('start');

function markup(fevers: Match['fevers'], scale = 0.6): string {
    return renderToStaticMarkup(
        createElement(WorldGround, { map, fevers, scale }),
    );
}

const FEVERS: Match['fevers'] = {
    americas: 'moss',
    europe: 'static',
    'africa-and-the-gulf': 'glass',
    'asia-and-the-pacific': 'ember',
};

describe('the ground of the map', () => {
    it('gives each region the tint of its fever in this match', () => {
        const tintsOf = (html: string) =>
            Object.fromEntries(
                [...html.matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)].map(
                    ([, path, fill]) => [path, fill],
                ),
            );

        expect(tintsOf(markup(FEVERS))).toEqual({
            [map.land.americas]: 'var(--color-land-moss)',
            [map.land.europe]: 'var(--color-land-static)',
            [map.land['africa-and-the-gulf']]: 'var(--color-land-glass)',
            [map.land['asia-and-the-pacific']]: 'var(--color-land-ember)',
        });
        expect(
            tintsOf(markup({ ...FEVERS, americas: 'static', europe: 'moss' })),
        ).toMatchObject({
            [map.land.americas]: 'var(--color-land-static)',
            [map.land.europe]: 'var(--color-land-moss)',
        });
    });

    it('lets the browser choose the picture by the width that it is shown with', () => {
        const html = markup(FEVERS, 0.3125);

        expect(html).toContain(
            `<source type="image/avif" srcSet="${map.pictures.avif.small} 1200w, ${map.pictures.avif.large} 2400w" sizes="375px"/>`,
        );
        expect(html).toContain(
            `<img sizes="375px" srcSet="${map.pictures.webp.small} 1200w, ${map.pictures.webp.large} 2400w" src="${map.pictures.webp.small}"`,
        );
    });

    it('says nothing to a screen reader and takes no presses', () => {
        const html = markup(FEVERS);

        expect(html).toContain('alt=""');
        expect(html).toMatch(
            /^<div aria-hidden="true" class="[^"]*pointer-events-none/,
        );
    });

    it('goes away for more contrast, and the drawing for forced colours', () => {
        const html = markup(FEVERS);

        expect(html).toMatch(/^<div [^>]*class="[^"]*contrast-more:hidden/);
        expect(html).toContain('<picture class="forced-colors:hidden">');
    });
});
