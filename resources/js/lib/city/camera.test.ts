import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { cameraAt, keyframes, LAP_SECONDS, VERTICAL_FOV } from './camera';
import type { CityGeometry, Pose } from './geo';
import { project } from './geo';

const geometry = JSON.parse(
    readFileSync(
        new URL('../../../maps/goteborg-geometry.json', import.meta.url),
        'utf8',
    ),
) as CityGeometry;

const frames = keyframes(geometry);
const samples = Array.from({ length: LAP_SECONDS * 10 }, (_, i) =>
    cameraAt(frames, i / 10),
);

// The tallest thing in the city: Karlatornet in the vector tiles (250 m, read in the browser), taller than the
// landmark models (Älvsborgsbron's towers 107 m). The highest terrain is from FINDINGS.
const TALLEST_BUILDING = 250;
const HIGHEST_GROUND = 162;

/** Where a point lands on the screen, -1..1 across and up; null behind the camera. */
function onScreen(
    pose: Pose,
    lon: number,
    lat: number,
    height: number,
    aspect: number,
): [number, number] | null {
    const [cx, cy] = project(pose.lon, pose.lat);
    const [px, py] = project(lon, lat);
    const bearing = (pose.bearing * Math.PI) / 180;
    const pitch = (pose.pitch * Math.PI) / 180;
    const dx = px - cx;
    const dy = py - cy;
    const dz = height - pose.altitude;
    const ahead = dx * Math.sin(bearing) + dy * Math.cos(bearing);
    const right = dx * Math.cos(bearing) - dy * Math.sin(bearing);
    const depth = ahead * Math.sin(pitch) - dz * Math.cos(pitch);
    const up = ahead * Math.cos(pitch) + dz * Math.sin(pitch);
    const half = Math.tan(((VERTICAL_FOV / 2) * Math.PI) / 180);

    return depth > 0
        ? [right / depth / half / aspect, up / depth / half]
        : null;
}

describe('the camera loop', () => {
    it('stays between 450 and 650 m and always shows the horizon with sky above it', () => {
        for (const pose of samples) {
            expect(pose.altitude).toBeGreaterThanOrEqual(450);
            expect(pose.altitude).toBeLessThanOrEqual(650);
            // The top of the frame at least 3° above the horizontal: a band of sky.
            expect(pose.pitch + VERTICAL_FOV / 2).toBeGreaterThanOrEqual(93);
            expect(pose.pitch).toBeLessThanOrEqual(76);
        }
    });

    it('can never be inside a building or below the ground', () => {
        expect(
            Math.min(...samples.map((pose) => pose.altitude)),
        ).toBeGreaterThan(HIGHEST_GROUND + TALLEST_BUILDING);
    });

    it('moves smoothly, also where the lap closes, with no cut', () => {
        const steps = samples.map((pose, i) => {
            const next = samples[(i + 1) % samples.length];
            const [x, y] = project(pose.lon, pose.lat);
            const [nx, ny] = project(next.lon, next.lat);

            return {
                metres: Math.hypot(nx - x, ny - y),
                degrees: ((next.bearing - pose.bearing + 540) % 360) - 180,
            };
        });

        // A tenth of a second apart: at most 150 m/s and 10°/s, and no step far from the one before it.
        steps.forEach((step, i) => {
            const before = steps.at(i - 1)!;

            expect(step.metres).toBeLessThan(15);
            expect(Math.abs(step.degrees)).toBeLessThan(1);
            expect(Math.abs(step.metres - before.metres)).toBeLessThan(0.5);
            expect(Math.abs(step.degrees - before.degrees)).toBeLessThan(0.05);
        });
    });

    it('starts at Lilla Bommen with Läppstiftet in the top half of a phone', () => {
        const lappstiftet = frames.landmarks.lappstiftet;
        const [x, y] = onScreen(
            cameraAt(frames, 0),
            lappstiftet.lon,
            lappstiftet.lat,
            40,
            9 / 16,
        )!;

        expect(Math.abs(x)).toBeLessThan(0.8);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(0.8);
    });

    it.each([
        ['wide', 16 / 9],
        ['phone', 9 / 16],
    ])(
        'keeps at least two landmarks in a %s frame at all times',
        (_, aspect) => {
            for (const [i, pose] of samples.entries()) {
                const seen = Object.entries(frames.landmarks).filter(
                    ([, landmark]) => {
                        const point = onScreen(
                            pose,
                            landmark.lon,
                            landmark.lat,
                            30,
                            aspect,
                        );

                        return (
                            point !== null &&
                            Math.abs(point[0]) < 0.95 &&
                            Math.abs(point[1]) < 0.95
                        );
                    },
                );

                expect(seen.length, `at ${i / 10} s`).toBeGreaterThanOrEqual(2);
            }
        },
    );
});
