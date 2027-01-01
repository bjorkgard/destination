import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameMap } from '@/types/game';
import { FRAME_EDGE, NO_EDGE, STRIP_EDGE } from '../../lib/board-view';
import type { Edge } from '../../lib/board-view';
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

function ground(scale: number, edge: Edge, hasSign = true): string {
    return renderToStaticMarkup(
        createElement(BoardGround, { map, rules, scale, edge, hasSign }),
    );
}

const textsIn = (markup: string) =>
    [...markup.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(([, text]) => text);

beforeEach(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

describe('the ground of the board', () => {
    it('lays the picture over the flat map, in both formats and sizes', () => {
        const markup = ground(1.5, NO_EDGE);

        expect(markup.indexOf('fill-(--color-land)')).toBeGreaterThan(0);
        expect(markup.indexOf('<picture')).toBeGreaterThan(
            markup.lastIndexOf('fill-(--color-park)'),
        );
        expect(markup).toMatch(
            /<source type="image\/avif" srcSet="[^"]*board-1275[^"]*\.avif 1275w, [^"]*board-2550[^"]*\.avif 2550w" sizes="1913px"/,
        );
        expect(markup).toMatch(
            /<img[^>]* sizes="1913px" srcSet="[^"]*board-1275[^"]*\.webp 1275w, [^"]*board-2550[^"]*\.webp 2550w"/,
        );
    });

    it.each([
        [NO_EDGE, '0', '0 0 1200 800'],
        [FRAME_EDGE, '14px', '-28 -28 1256 856'],
        // 1331 - 2 x 28 = 1275 units, which is all of the picture.
        [STRIP_EDGE, '14px', '-28 -28 1331 856'],
    ])(
        'cuts the picture off at the right edge of the map, with %o',
        (edge, inset, viewBox) => {
            expect(ground(0.5, edge)).toContain(`<svg viewBox="${viewBox}"`);
            expect(ground(0.5, edge)).toMatch(
                new RegExp(
                    `<div class="[^"]*overflow-hidden[^"]*" style="inset:${inset}"><picture`,
                ),
            );
        },
    );

    it('is only decoration, and has no picture in forced colours or with more contrast', () => {
        const markup = ground(1, NO_EDGE);

        expect(markup).toMatch(
            /^<div aria-hidden="true" class="[^"]*pointer-events-none/,
        );
        expect(markup).toMatch(/<img[^>]* alt=""[^>]* draggable="false"/);
        expect(markup).toMatch(
            /<picture class="[^"]*contrast-more:hidden[^"]*forced-colors:hidden/,
        );
    });

    it('keeps its own colours in forced colours, and all but the picture with more contrast', () => {
        const markup = ground(1, FRAME_EDGE);

        expect(markup).toMatch(/^<div [^>]*forced-color-adjust-none/);
        expect(markup.match(/contrast-more:/g)).toHaveLength(1);
        expect(markup.match(/forced-colors:/g)).toHaveLength(1);
    });

    it.each([NO_EDGE, FRAME_EDGE])(
        'has a flat sea of its own under the land, exactly under the map, with a frame of $frame',
        (edge) => {
            const markup = ground(0.5, edge);
            const sea =
                '<rect width="1200" height="800" class="fill-(--color-sea)"></rect>';

            expect(markup).toContain(sea);
            expect(markup.indexOf(sea)).toBeLessThan(
                markup.indexOf('fill-(--color-land)'),
            );
        },
    );

    it('has flat land on the strip only when there is one, joined to the land of the map and under the picture', () => {
        const strip =
            '<rect x="1200" width="75" height="800" class="fill-(--color-land)"></rect>';
        const markup = ground(0.5, STRIP_EDGE);

        expect(markup).toContain(strip);
        expect(markup.indexOf(strip)).toBeLessThan(markup.indexOf('<picture'));
        // The land of the map reaches 3 units over it, so no line shows between them.
        expect(markup.indexOf(strip)).toBeLessThan(
            markup.indexOf('stroke-(--color-land)'),
        );
        expect(ground(0.5, NO_EDGE)).not.toContain(strip);
        expect(ground(0.5, FRAME_EDGE)).not.toContain(strip);
    });

    it.each([
        ['frame', FRAME_EDGE, 4112],
        ['strip', STRIP_EDGE, 4262],
    ])(
        'has whole sleepers all the way round the board with the %s',
        (_, edge, wayRound) => {
            const [sleepers] = ground(0.5, edge).match(
                /<rect[^>]*stroke-dasharray="3 5"[^>]*>/,
            )!;
            const side = (name: string) =>
                Number(sleepers.match(new RegExp(` ${name}="([^"]*)"`))![1]);

            expect(2 * (side('width') + side('height'))).toBe(wayRound);
            expect(side('pathLength') % 8).toBe(0);
            // So near the real length that no sleeper is seen to be longer.
            expect(Math.abs(side('pathLength') / wayRound - 1)).toBeLessThan(
                0.001,
            );
        },
    );

    it('has no dark layer over the picture', () => {
        expect(ground(1, FRAME_EDGE)).not.toContain('bg-game-navy');
    });

    it('draws the frame only when there is one, and moves the picture inside it', () => {
        const plain = ground(0.5, NO_EDGE);
        const framed = ground(0.5, FRAME_EDGE);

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
        const markup = ground(0.5, NO_EDGE);

        expect(textsIn(ground(0.49, NO_EDGE))).toEqual([]);
        expect(textsIn(markup)).toEqual(['Destination', 'Göteborg']);
        expect(markup.indexOf('Göteborg')).toBeGreaterThan(
            markup.indexOf('</picture>'),
        );
    });

    it('leaves the sign out, and only that, where there is no room for it', () => {
        expect(textsIn(ground(0.6, NO_EDGE, false))).toEqual([]);
        expect(textsIn(ground(1, NO_EDGE, false))[0]).toBe('Points');
    });

    it('has the points of the rules in the detail view only, with a wagon for each car', () => {
        const markup = ground(0.75, NO_EDGE);

        expect(textsIn(ground(0.74, NO_EDGE))).toEqual([
            'Destination',
            'Göteborg',
        ]);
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

        const markup = ground(1, NO_EDGE);
        const sizes = [...markup.matchAll(/font-size="([^"]*)"/g)].map(
            ([, size]) => Number(size),
        );

        expect(textsIn(markup)[2]).toBe('Poäng');
        expect(sizes.length).toBeGreaterThan(0);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
    });
});
