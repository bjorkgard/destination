import { describe, expect, it } from 'vite-plus/test';
import { trackPlaces } from './track-places';

/** How near two round markers of 1.5rem may stand before one hides the shape of the other: its radius and half a shape. */
const SHAPE_SHOWS = 0.75 + 0.3;

const at = (...scores: number[]) =>
    scores.map((score, seat) => ({ seat, score }));

describe('trackPlaces', () => {
    it('puts a marker in the middle of the space of its score', () => {
        expect(trackPlaces(at(0, 7), 10)).toEqual([
            { seat: 0, space: 0, x: 0, y: 0 },
            { seat: 1, space: 7, x: 0, y: 0 },
        ]);
    });

    it('puts a score above the highest on the last space, and one below zero on the first', () => {
        expect(
            trackPlaces(at(10, 11, 130, -4), 10).map(({ space }) => space),
        ).toEqual([10, 10, 10, 0]);
    });

    it('puts a fraction on the space it has reached', () => {
        expect(
            trackPlaces(at(2.5, 2, 9.9, -0.5), 10).map(({ space }) => space),
        ).toEqual([2, 2, 9, 0]);
    });

    it('stays on a real space when the highest is a fraction or below zero', () => {
        expect(trackPlaces(at(5.5, 9), 5.5).map(({ space }) => space)).toEqual([
            5, 5,
        ]);
        expect(trackPlaces(at(0, 4), -3).map(({ space }) => space)).toEqual([
            0, 0,
        ]);
    });

    it.each([2, 3, 4, 5])(
        'fans out %i markers on a shared space so that each shape shows',
        (count) => {
            const places = trackPlaces(at(...Array(count).fill(3)), 10);

            for (const one of places) {
                for (const other of places.slice(places.indexOf(one) + 1)) {
                    expect(
                        Math.hypot(one.x - other.x, one.y - other.y),
                    ).toBeGreaterThanOrEqual(SHAPE_SHOWS);
                }
            }
        },
    );

    it('fans out around the middle of the space', () => {
        const places = trackPlaces(at(3, 3, 3), 10);

        expect(places.map(({ x }) => x)).toEqual([
            -places[2].x,
            0,
            places[2].x,
        ]);
    });
});
