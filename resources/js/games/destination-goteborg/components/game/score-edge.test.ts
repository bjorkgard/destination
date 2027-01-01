import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import type { GameData } from '@/types/game';
import { FRAME_EDGE, STRIP_EDGE } from '../../lib/board-view';
import { ScoreEdge } from './score-edge';

/** A game with these scores. The results are the scores after the end. */
function game(scores: number[], results: number[] | null = null): GameData {
    return {
        view: { seats: scores.map((score) => ({ score })) },
        results: results?.map((score, seat) => ({ seat, score })) ?? null,
    } as unknown as GameData;
}

function draw(position: GameData, scale = 0.75, edge = FRAME_EDGE): string {
    return renderToStaticMarkup(
        createElement(
            'svg',
            null,
            createElement(ScoreEdge, { game: position, scale, edge }),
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
    it('has a disc with a white number of 16 units on each of the 100 spaces, and says nothing to a screen reader', () => {
        const html = draw(game([0, 0]));
        const discs = [
            ...html.matchAll(
                /<circle cx="([^"]*)" cy="([^"]*)" r="([^"]*)"><\/circle>/g,
            ),
        ].map(([, x, y, r]) => ({ x: Number(x), y: Number(y), r: Number(r) }));
        const numbers = [
            ...html.matchAll(
                /<text x="([^"]*)" y="([^"]*)"[^>]*>(\d+)<\/text>/g,
            ),
        ].map(([, x, y, number]) => ({
            x: Number(x),
            y: Number(y),
            number: Number(number),
        }));

        expect(html).toMatch(/^<svg><g aria-hidden="true"/);
        expect(numbers.map(({ number }) => number)).toEqual(
            Array.from({ length: 100 }, (_, index) => index),
        );
        expect(discs).toHaveLength(100);
        expect(discs.map(({ x, y }) => ({ x, y }))).toEqual(
            numbers.map(({ x, y }) => ({ x, y })),
        );
        expect(html).toMatch(/<g class="fill-\(--color-disc\)[^"]*"><circle/);
        expect(html).toMatch(/<g font-size="16"[^>]*fill-white[^>]*><text/);
        // The frame is 28 units wide.
        expect(Math.max(...discs.map(({ r }) => r))).toBeLessThan(14);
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

    it('stands on the edge of the strip too', () => {
        const html = draw(game([31, 4]), 0.8, STRIP_EDGE);

        expect(html.match(/<text /g)).toHaveLength(100);
        expect(html).toContain('<text x="1289" y="60" dy="0.35em">31</text>');
        expect(markersIn(html)).toEqual([
            { x: 191.25, y: -14, size: 25 },
            { x: 1289, y: 60, size: 25 },
        ]);
    });

    it('shows the final scores after the end', () => {
        expect(markersIn(draw(game([10, 20], [-3, 25])))).toMatchObject([
            { x: 20 },
            { x: 1020 },
        ]);
    });

    it('draws the markers over the discs, and leaves the shade to the board', () => {
        const html = draw(game([3, 40]));

        expect(html.lastIndexOf('<text')).toBeLessThan(
            html.indexOf('<svg viewBox'),
        );
        expect(html).not.toContain('fill-shade-down');
    });
});
