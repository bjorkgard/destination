import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import { BOARD, MIDDLE } from '../lib/map-view';
import { saved } from '../lib/saved.test-helper';
import { WorldGround } from './world-ground';

const { map } = saved('start');

function markup(scale = 0.6, part = BOARD): string {
    return renderToStaticMarkup(
        createElement(WorldGround, { map, scale, part }),
    );
}

describe('the ground of the map', () => {
    it('has all land in one blue under the picture, for when that is slow or missing', () => {
        const lands = [...markup().matchAll(/<path d="([^"]+)"><\/path>/g)];

        expect(lands.map(([, path]) => path)).toEqual(Object.values(map.land));
        expect(markup()).toContain('<g class="fill-(--color-land)');
    });

    it('lets the browser choose the picture by the width that it is shown with', () => {
        const html = markup(0.4);

        expect(html).toContain(
            `<source type="image/avif" srcSet="${map.pictures.avif.small} 1350w, ${map.pictures.avif.large} 2700w" sizes="540px"/>`,
        );
        expect(html).toContain(
            `<img sizes="540px" srcSet="${map.pictures.webp.small} 1350w, ${map.pictures.webp.large} 2700w" src="${map.pictures.webp.small}"`,
        );
    });

    it('lies under the middle as it does under the whole board, moved to its left edge', () => {
        expect(markup(0.4)).toContain('style="left:0;width:540px"');
        expect(markup(0.4, MIDDLE)).toContain('style="left:-30px;width:540px"');
    });

    it('has the frame and the title only round the whole board', () => {
        expect(markup()).toContain('Four Fevers</text>');
        expect(markup(0.6, MIDDLE)).not.toContain('<text');
    });

    it('says nothing to a screen reader and takes no presses', () => {
        const html = markup();

        expect(html).toContain('alt=""');
        expect(html).toMatch(
            /^<div aria-hidden="true" class="[^"]*pointer-events-none/,
        );
    });

    it('has no picture for more contrast and for forced colours', () => {
        expect(markup()).toContain(
            '<picture class="contrast-more:hidden forced-colors:hidden">',
        );
    });
});
