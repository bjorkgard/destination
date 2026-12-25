import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import type { GameData } from '@/types/game';
import { ScoreEdge } from './score-edge';

/** A game with these scores. The results are the scores after the end. */
function game(scores: number[], results: number[] | null = null): GameData {
    return {
        view: { seats: scores.map((score) => ({ score })) },
        results: results?.map((score, seat) => ({ seat, score })) ?? null,
    } as unknown as GameData;
}

function draw(position: GameData, scale = 0.75, isShaded = false): string {
    return renderToStaticMarkup(
        createElement(
            'svg',
            null,
            createElement(ScoreEdge, { game: position, scale, isShaded }),
        ),
    );
}

/** The middle of each marker in map units, in the order of the seats. */
function markersIn(html: string) {
    return [...html.matchAll(/<svg viewBox="0 0 24 24"[^>]*>/g)].map(
        ([marker]) => {
            const side = (name: string) =>
                Number(marker.match(new RegExp(` ${name}="([^"]*)"`))![1]);

            return {
                x: side('x') + side('width') / 2,
                y: side('y') + side('height') / 2,
                size: side('width'),
            };
        },
    );
}

describe('the score track on the edge of the board', () => {
    it('has 100 spaces, with every fifth number, and says nothing to a screen reader', () => {
        const html = draw(game([0, 0]));

        expect(html).toMatch(/^<svg><g aria-hidden="true"/);
        expect(
            [...html.matchAll(/<text[^>]*>(\d+)<\/text>/g)].map(([, number]) =>
                Number(number),
            ),
        ).toEqual(Array.from({ length: 20 }, (_, index) => index * 5));
        expect(
            html
                .match(/<path d="([^"]*)" class="[^"]*stroke-board-line/)![1]
                .match(/M/g),
        ).toHaveLength(100);
    });

    it('has a marker of 20 px for each seat, on its score', () => {
        const markers = markersIn(draw(game([0, 31, 104]), 0.8));

        expect(markers).toHaveLength(3);
        expect(markers.every(({ size }) => size === 25)).toBe(true);
        // 31 is the second space down the right side, and 104 stands on 4.
        expect(markers).toContainEqual({ x: 1214, y: 60, size: 25 });
        expect(markers).toContainEqual({ x: 180, y: -14, size: 25 });
        expect(markers).toContainEqual({ x: 20, y: -14, size: 25 });
    });

    it('shows the final scores after the end', () => {
        expect(markersIn(draw(game([10, 20], [-3, 25])))).toMatchObject([
            { x: 20 },
            { x: 1020 },
        ]);
    });

    it('shades the markers with the lamp down, and never the numbers', () => {
        const shades = (html: string) =>
            [...html.matchAll(/<rect[^>]*fill-shade-down[^>]*>/g)].filter(
                ([tag]) => !tag.includes('opacity-0'),
            );
        const html = draw(game([3, 40]), 1, true);

        expect(shades(html)).toHaveLength(2);
        expect(shades(draw(game([3, 40]), 1))).toHaveLength(0);
        expect(html.lastIndexOf('<text')).toBeLessThan(
            html.indexOf('fill-shade-down'),
        );
    });
});
