import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import type { GameMap } from '@/types/game';
import { FRAME } from '../../lib/board-view';
import { BoardGround } from './board-ground';

const map: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

function ground(scale: number, frame: number): string {
    return renderToStaticMarkup(
        createElement(BoardGround, { map, scale, frame }),
    );
}

describe('the ground of the board', () => {
    it('lays the picture over the flat map, in both formats and sizes', () => {
        const markup = ground(1.5, 0);

        expect(markup.indexOf('fill-board-land')).toBeGreaterThan(0);
        expect(markup.indexOf('<picture')).toBeGreaterThan(
            markup.lastIndexOf('fill-board-park'),
        );
        expect(markup).toMatch(
            /<source type="image\/avif" srcSet="[^"]*board-1200[^"]*\.avif 1200w, [^"]*board-2400[^"]*\.avif 2400w" sizes="1800px"/,
        );
        expect(markup).toMatch(
            /<img[^>]* sizes="1800px" srcSet="[^"]*board-1200[^"]*\.webp 1200w, [^"]*board-2400[^"]*\.webp 2400w"/,
        );
    });

    it('is only decoration, and has no picture in forced colours or with more contrast', () => {
        const markup = ground(1, 0);

        expect(markup).toMatch(
            /^<div aria-hidden="true" class="[^"]*pointer-events-none/,
        );
        expect(markup).toMatch(/<img[^>]* alt=""[^>]* draggable="false"/);
        expect(markup).toMatch(
            /<picture class="[^"]*contrast-more:hidden[^"]*forced-colors:hidden/,
        );
    });

    it('has a dark layer over the picture and not over the frame, hidden in the same modes as the picture', () => {
        const markup = ground(0.5, FRAME);
        const [layer] = markup.match(/<div[^>]*bg-game-navy\/30[^>]*>/)!;

        expect(markup.indexOf(layer)).toBeGreaterThan(
            markup.indexOf('</picture>'),
        );
        // Closed by the box of the picture, which lies inside the frame.
        expect(markup).toMatch(/bg-game-navy\/30[^>]*><\/div><\/div><\/div>$/);
        expect(layer).toContain('contrast-more:hidden');
        expect(layer).toContain('forced-colors:hidden');
    });

    it('draws the frame only when there is one, and moves the picture inside it', () => {
        const plain = ground(0.5, 0);
        const framed = ground(0.5, FRAME);

        expect(plain).not.toContain('stroke-board-line');
        expect(plain).toContain('viewBox="0 0 1200 800"');
        expect(plain).toContain('style="inset:0"');
        expect(framed).toContain('stroke-board-line');
        expect(framed).toContain('viewBox="-28 -28 1256 856"');
        expect(framed).toContain('style="inset:14px"');
    });
});
