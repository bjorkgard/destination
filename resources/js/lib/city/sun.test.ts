import { describe, expect, it } from 'vite-plus/test';
import { lightPhase, sunElevation } from './sun';

// The times come from PHP's date_sun_info() for Göteborg, an independent algorithm.
describe('sunElevation', () => {
    it.each([
        ['midsummer noon', '2026-06-21T11:13:55Z', 55.73],
        ['midwinter noon', '2026-12-16T11:07:41Z', 8.98],
        ['sunrise', '2026-12-16T07:50:23Z', -0.83],
        ['end of civil twilight', '2026-12-16T15:15:46Z', -6],
        ['equinox sunset', '2026-03-20T17:25:35Z', -0.83],
    ])('is right at %s', (_, time, degrees) => {
        expect(sunElevation(new Date(time))).toBeCloseTo(degrees, 0);
        expect(Math.abs(sunElevation(new Date(time)) - degrees)).toBeLessThan(
            0.3,
        );
    });
});

describe('lightPhase', () => {
    it.each([
        [6.1, 'day'],
        [6, 'dusk'],
        [0, 'dusk'],
        [-6, 'dusk'],
        [-6.1, 'night'],
    ] as const)('calls %f° %s', (elevation, phase) => {
        expect(lightPhase(elevation)).toBe(phase);
    });
});
