import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import type { CityGeometry } from './geo';
import { unproject } from './geo';
import type { LivePositions, LiveRoute } from './live';
import { isLive, liveRoutes, placeLive, takenAt } from './live';

const geometry = JSON.parse(
    readFileSync(
        new URL('../../../maps/goteborg-geometry.json', import.meta.url),
        'utf8',
    ),
) as CityGeometry;
const board = JSON.parse(
    readFileSync(
        new URL('../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
) as { routes: { id: string; type: string | null }[] };

const positions = (age: number | null): LivePositions => ({
    fetchedAt: age === null ? null : 1_000_000,
    age,
    vehicles:
        age === null
            ? []
            : [{ kind: 'tram', line: '6', lat: 57.7, lon: 11.96 }],
});

describe('isLive', () => {
    const now = 5_000_000;

    it('is live while the positions are under 30 s old', () => {
        expect(isLive(takenAt(positions(0), now), now)).toBe(true);
        expect(isLive(takenAt(positions(29_000), now), now)).toBe(true);
        expect(isLive(takenAt(positions(0), now - 29_000), now)).toBe(true);
    });

    it('is not live from 30 s on', () => {
        expect(isLive(takenAt(positions(31_000), now), now)).toBe(false);
        expect(isLive(takenAt(positions(0), now - 31_000), now)).toBe(false);
    });

    it('is never live without positions', () => {
        expect(takenAt(positions(null), now)).toBeNull();
        expect(isLive(null, now)).toBe(false);
        expect(
            takenAt({ fetchedAt: now, age: 0, vehicles: [] }, now),
        ).toBeNull();
    });

    it('ages by the server, not by a browser clock that may be wrong', () => {
        // The server took them 5 s ago, though its clock says a time far from the browser's.
        expect(takenAt(positions(5_000), now)).toBe(now - 5_000);
    });
});

describe('liveRoutes', () => {
    const routes = liveRoutes(geometry, board.routes);

    it('keeps the tram and ferry lines of the board, never straight ones or bike lanes', () => {
        const kept = board.routes.filter(
            (route) =>
                ['tram', 'ferry'].includes(geometry.routes[route.id]?.kind) &&
                route.type !== 'bike',
        );

        expect(routes).toHaveLength(kept.length);
        expect(new Set(routes.map((route) => route.kind))).toEqual(
            new Set(['tram', 'ferry']),
        );
        expect(routes.map((route) => route.type)).not.toContain('bike');
    });

    it('paints every ferry in the ferry colour', () => {
        expect(
            new Set(
                routes
                    .filter((route) => route.kind === 'ferry')
                    .map((route) => route.type),
            ),
        ).toEqual(new Set(['ferry']));
    });
});

describe('placeLive', () => {
    // Two east-west tram lines 500 m apart and a ferry lane running north-east.
    const routes: LiveRoute[] = [
        {
            kind: 'tram',
            type: '3',
            points: [
                [-1000, 0],
                [1000, 0],
            ],
        },
        {
            kind: 'tram',
            type: '5',
            points: [
                [-1000, 500],
                [1000, 500],
            ],
        },
        {
            kind: 'ferry',
            type: 'ferry',
            points: [
                [0, 0],
                [1000, 1000],
            ],
        },
    ];
    const at = (x: number, y: number) => {
        const [lon, lat] = unproject(x, y);

        return { lon, lat };
    };

    it('stands a vehicle where the position is, along the nearest line of its kind', () => {
        const [tram, ferry] = placeLive(
            [
                { kind: 'tram', line: '6', ...at(200, 480) },
                { kind: 'ferry', line: '286', ...at(300, 310) },
            ],
            routes,
        );

        expect(tram).toMatchObject({ kind: 'tram', type: '5' });
        expect(tram.x).toBeCloseTo(200, 3);
        expect(tram.y).toBeCloseTo(480, 3);
        expect(Math.sin(tram.yaw)).toBeCloseTo(0, 6);

        expect(ferry).toMatchObject({ kind: 'ferry', type: 'ferry' });
        expect(ferry.x).toBeCloseTo(300, 3);
        // A vehicle looks the same both ways round, so the lane's direction either way will do.
        expect(Math.abs(Math.sin(ferry.yaw - Math.PI / 4))).toBeLessThan(1e-6);
    });

    it('never matches a tram to a ferry lane', () => {
        const [tram] = placeLive(
            [{ kind: 'tram', line: '5', ...at(500, 500) }],
            routes.filter((route) => route.kind === 'ferry'),
        );

        expect(tram).toMatchObject({ kind: 'tram', type: 'any', yaw: 0 });
    });
});
