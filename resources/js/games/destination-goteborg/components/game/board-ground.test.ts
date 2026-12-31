import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameMap } from '@/types/game';
import { FRAME } from '../../lib/board-view';
import { BoardGround } from './board-ground';

const map: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

/** Not the points of the real rules. */
const rules = {
    routePoints: { 1: 3, 2: 8, 4: 21 },
    closedParallelSeats: 3,
    longestRouteBonus: 10,
    lastRoundCars: 3,
};

function ground(scale: number, frame: number, hasSign = true): string {
    return renderToStaticMarkup(
        createElement(BoardGround, { map, rules, scale, frame, hasSign }),
    );
}

const textsIn = (markup: string) =>
    [...markup.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(([, text]) => text);

beforeEach(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

describe('the ground of the board', () => {
    it('lays the picture over the flat map, in both formats and sizes', () => {
        const markup = ground(1.5, 0);

        expect(markup.indexOf('fill-(--color-land)')).toBeGreaterThan(0);
        expect(markup.indexOf('<picture')).toBeGreaterThan(
            markup.lastIndexOf('fill-(--color-park)'),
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

    it('keeps its own colours in forced colours, and all but the picture with more contrast', () => {
        const markup = ground(1, FRAME);

        expect(markup).toMatch(/^<div [^>]*forced-color-adjust-none/);
        expect(markup.match(/contrast-more:/g)).toHaveLength(1);
        expect(markup.match(/forced-colors:/g)).toHaveLength(1);
    });

    it.each([0, FRAME])(
        'has a flat sea of its own under the land, exactly under the map, with a frame of %i',
        (frame) => {
            const markup = ground(0.5, frame);
            const sea =
                '<rect width="1200" height="800" class="fill-(--color-sea)"></rect>';

            expect(markup).toContain(sea);
            expect(markup.indexOf(sea)).toBeLessThan(
                markup.indexOf('fill-(--color-land)'),
            );
        },
    );

    it('has no dark layer over the picture', () => {
        expect(ground(1, FRAME)).not.toContain('bg-game-navy');
    });

    it('draws the frame only when there is one, and moves the picture inside it', () => {
        const plain = ground(0.5, 0);
        const framed = ground(0.5, FRAME);

        expect(plain).not.toContain('data-frame');
        expect(plain).toContain('viewBox="0 0 1200 800"');
        expect(plain).toContain('style="inset:0"');
        expect(framed).toContain('data-frame');
        expect(framed).toContain('viewBox="-28 -28 1256 856"');
        expect(framed).toContain('style="inset:14px"');
        // A few shapes, not one for each sleeper.
        expect(
            framed.match(/<\w+/g)!.length - plain.match(/<\w+/g)!.length,
        ).toBeLessThan(30);
    });

    it('has the sign from half size, over the picture', () => {
        const markup = ground(0.5, 0);

        expect(textsIn(ground(0.49, 0))).toEqual([]);
        expect(textsIn(markup)).toEqual(['Destination', 'Göteborg']);
        expect(markup.indexOf('Göteborg')).toBeGreaterThan(
            markup.indexOf('</picture>'),
        );
    });

    it('leaves the sign out, and only that, where there is no room for it', () => {
        expect(textsIn(ground(0.6, 0, false))).toEqual([]);
        expect(textsIn(ground(1, 0, false))[0]).toBe('Points');
    });

    it('has the points of the rules in the detail view only, with a wagon for each car', () => {
        const markup = ground(0.75, 0);

        expect(textsIn(ground(0.74, 0))).toEqual(['Destination', 'Göteborg']);
        expect(textsIn(markup).slice(2)).toEqual(['Points', '3', '8', '21']);
        expect(
            [...markup.matchAll(/data-wagons="" d="([^"]*)"/g)].map(
                ([, wagons]) => wagons.match(/M/g)!.length,
            ),
        ).toEqual([1, 2, 4]);
    });

    it('has the heading of the points in the language of the page, and no small text', () => {
        setLocaleFrom({
            locale: 'sv',
            translations: { locale: 'sv', texts: { Points: 'Poäng' } },
        });

        const markup = ground(1, 0);
        const sizes = [...markup.matchAll(/font-size="([^"]*)"/g)].map(
            ([, size]) => Number(size),
        );

        expect(textsIn(markup)[2]).toBe('Poäng');
        expect(sizes.length).toBeGreaterThan(0);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
    });
});
