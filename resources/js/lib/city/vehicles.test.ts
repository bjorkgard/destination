import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import type { CityGeometry } from './geo';
import { buildLoops, LINES, pointAt } from './vehicles';

const geometry = JSON.parse(
    readFileSync(
        new URL('../../../maps/goteborg-geometry.json', import.meta.url),
        'utf8',
    ),
) as CityGeometry;

const loops = buildLoops(geometry);

describe('buildLoops', () => {
    it('makes one loop per line, out and back', () => {
        expect(loops).toHaveLength(LINES.length);
        expect(loops.map((loop) => loop.kind)).toEqual(
            LINES.map((line) => line.kind),
        );
    });

    it('runs every tram line on track and every ferry on its lane, never straight across', () => {
        for (const loop of loops) {
            expect(loop.routes.length).toBeGreaterThan(0);

            for (const id of loop.routes) {
                expect(geometry.routes[id].kind).toBe(loop.kind);
            }
        }
    });

    it('turns back only at the ends of a line', () => {
        for (const loop of loops) {
            const ends = [0, loop.length / 2];
            const step = 10;

            for (let d = step; d < loop.length; d += step) {
                if (
                    ends.some(
                        (end) =>
                            Math.abs(d - end) < 60 ||
                            Math.abs(d - end - loop.length) < 60,
                    )
                ) {
                    continue;
                }

                const a = pointAt(loop, d - step);
                const b = pointAt(loop, d);
                const c = pointAt(loop, d + step);
                const turn = Math.abs(
                    Math.atan2(
                        (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x),
                        (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y),
                    ),
                );

                // Tracks bend sharply at some junctions; only a turn of over 150° goes back.
                expect(turn, `${loop.routes.join(' ')} at ${d} m`).toBeLessThan(
                    (150 * Math.PI) / 180,
                );
            }
        }
    });
});

describe('pointAt', () => {
    it('goes round the loop without a jump', () => {
        const loop = loops[0];
        const start = pointAt(loop, 0);
        const round = pointAt(loop, loop.length);
        const next = pointAt(loop, 5);

        expect(round.x).toBeCloseTo(start.x, 6);
        expect(round.y).toBeCloseTo(start.y, 6);
        expect(Math.hypot(next.x - start.x, next.y - start.y)).toBeCloseTo(
            5,
            0,
        );
    });
});
