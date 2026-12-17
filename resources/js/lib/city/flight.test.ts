import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import {
    clearHeight,
    distanceAt,
    flightCamera,
    flightPath,
    flightSeconds,
    HEIGHT,
    MAX_HEIGHT,
    pointAlong,
    PULL_BACK,
    RISE,
    segmentHitsBox,
} from './flight';
import type { Box, Flight, FlightGeometry, FlightRoute } from './flight';
import type { Point, Pose } from './geo';
import { project } from './geo';
import { LINES } from './vehicles';

const geometry = JSON.parse(
    readFileSync(
        new URL('../../../maps/goteborg-geometry.json', import.meta.url),
        'utf8',
    ),
) as FlightGeometry;

const board = JSON.parse(
    readFileSync(
        new URL('../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
) as {
    routes: FlightRoute[];
    stations: { id: string; lon: number; lat: number }[];
};

/** The flight of these routes in this order, as the server sends it. */
function flight(ids: string[], length = ids.length): Flight {
    return {
        mapVersion: geometry.version,
        length,
        routes: ids.map((id) => {
            const { from, to, type } = board.routes.find(
                (route) => route.id === id,
            )!;

            return { id, from, to, type };
        }),
    };
}

const station = (id: string) => {
    const { lon, lat } = board.stations.find((each) => each.id === id)!;

    return project(lon, lat);
};

const gap = (a: [number, number], b: [number, number]) =>
    Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('flightPath', () => {
    it('chains the routes in the order given, each turned the way it is travelled', () => {
        // Vasaplatsen to Järntorget against the drawing of the route, then on to Stenpiren against its drawing too.
        const path = flightPath(
            flight(['jarntorget-vasaplatsen', 'stenpiren-jarntorget']),
            geometry,
        )!;

        expect(path.segments.map((segment) => segment.id)).toEqual([
            'jarntorget-vasaplatsen',
            'stenpiren-jarntorget',
        ]);
        expect(gap(path.points[0], station('vasaplatsen'))).toBeLessThan(1);
        expect(gap(path.points.at(-1)!, station('stenpiren'))).toBeLessThan(1);
        expect(
            gap(path.segments[0].points.at(-1)!, station('jarntorget')),
        ).toBeLessThan(1);
    });

    it('keeps the order of a tie as the engine gave it, never its own', () => {
        const ids = ['jarntorget-linneplatsen-a', 'jarntorget-vasaplatsen'];
        const forwards = flightPath(flight(ids), geometry)!;
        const backwards = flightPath(flight(ids.toReversed()), geometry)!;

        expect(forwards.segments.map((segment) => segment.id)).toEqual(ids);
        expect(backwards.segments.map((segment) => segment.id)).toEqual(
            ids.toReversed(),
        );
        expect(gap(forwards.points[0], station('linneplatsen'))).toBeLessThan(
            1,
        );
        expect(gap(backwards.points[0], station('vasaplatsen'))).toBeLessThan(
            1,
        );
    });

    it('joins each route where the one before it ends, and measures the whole length', () => {
        const path = flightPath(
            flight([
                'lundbystrand-stenpiren',
                'stenpiren-jarntorget',
                'jarntorget-vasaplatsen',
            ]),
            geometry,
        )!;
        let sum = 0;

        path.segments.slice(1).forEach((segment, i) => {
            expect(
                gap(segment.points[0], path.segments[i].points.at(-1)!),
            ).toBeLessThan(1);
        });
        path.points.slice(1).forEach((point, i) => {
            sum += gap(point, path.points[i]);
        });
        expect(path.points).toHaveLength(
            path.segments.reduce((n, s) => n + s.points.length, 0) - 2,
        );
        expect(path.length).toBeCloseTo(sum, 3);
        expect(path.distances.at(-1)).toBeCloseTo(path.length, 6);
    });

    it('runs a tram on tram routes, a ferry on ferry routes and nothing on bike routes', () => {
        const path = flightPath(
            flight([
                'lundbystrand-stenpiren',
                'stenpiren-jarntorget',
                'klippan-jarntorget',
            ]),
            geometry,
        )!;

        expect(path.segments.map((segment) => segment.vehicle)).toEqual([
            'ferry',
            'tram',
            null,
        ]);
    });

    it('gives no path for another map version or a route the geometry lacks, so the poster stays', () => {
        expect(
            flightPath(
                { ...flight(['stenpiren-jarntorget']), mapVersion: 99 },
                geometry,
            ),
        ).toBeNull();
        expect(
            flightPath(
                {
                    ...flight(['stenpiren-jarntorget']),
                    routes: [
                        {
                            id: 'nowhere',
                            from: 'a',
                            to: 'b',
                            type: null,
                        },
                    ],
                },
                geometry,
            ),
        ).toBeNull();
    });
});

describe('the length of a flight', () => {
    it('is 8 s and 1.5 s a car, from 12 s up to 45 s', () => {
        expect(flightSeconds(1)).toBe(12);
        expect(flightSeconds(10)).toBe(23);
        expect(flightSeconds(24)).toBe(44);
        expect(flightSeconds(45)).toBe(45);
    });

    it('raises the speed at the 45 s cap and never cuts the path', () => {
        const path = flightPath(
            flight(
                [
                    'lundbystrand-stenpiren',
                    'stenpiren-jarntorget',
                    'jarntorget-vasaplatsen',
                ],
                40,
            ),
            geometry,
        )!;
        const travel = 45 - RISE - PULL_BACK;
        const speed = (cars: number) =>
            distanceAt(path, cars, RISE + 1) - distanceAt(path, cars, RISE);

        expect(distanceAt(path, 40, 0)).toBe(0);
        expect(distanceAt(path, 40, RISE + travel)).toBeCloseTo(path.length, 6);
        expect(distanceAt(path, 40, 45)).toBeCloseTo(path.length, 6);
        expect(distanceAt(path, 80, RISE + travel)).toBeCloseTo(path.length, 6);
        expect(speed(40)).toBeCloseTo(path.length / travel, 6);
        // Without the cap 40 cars would take 68 s, at a lower speed.
        expect(speed(40)).toBeGreaterThan(
            path.length / (8 + 1.5 * 40 - RISE - PULL_BACK),
        );
    });
});

describe('the camera', () => {
    const path = flightPath(
        flight(['stenpiren-jarntorget', 'jarntorget-vasaplatsen'], 3),
        geometry,
    )!;
    const flat = () => 0;

    it('flies 150 m over the ground at a pitch of 55 to 65°, and turns at most 20° a second unless the route would leave the frame', () => {
        const camera = flightCamera(path, 3);
        let last = camera.at(RISE, 0, flat, []).bearing;
        const turns: number[] = [];

        for (let s = RISE; s <= camera.seconds - PULL_BACK; s += 0.05) {
            const pose = camera.at(s, 0.05, flat, []);
            const turn = Math.abs(((pose.bearing - last + 540) % 360) - 180);

            expect(pose.altitude).toBeCloseTo(HEIGHT, 6);
            expect(pose.pitch).toBeGreaterThanOrEqual(55);
            expect(pose.pitch).toBeLessThanOrEqual(65);
            // The look at the target may swing a little more than the heading, which is the limited part.
            turns.push(turn);
            last = pose.bearing;
        }

        // Faster only where the turn-limited view would lose the route, and then only as far as needed.
        expect(
            turns.filter((turn) => turn > 20 * 0.05 + 0.01).length,
        ).toBeLessThanOrEqual(turns.length * 0.05);
        expect(Math.max(...turns)).toBeLessThanOrEqual(4 * 20 * 0.05 + 0.01);
    });

    it('rises over a building in the way, at most to 450 m', () => {
        const target: [number, number] = [0, 0];
        const eye: [number, number] = [0, -126];
        const low = { minX: -10, maxX: 10, minY: -40, maxY: -30, top: 20 };
        const tower = { minX: -10, maxX: 10, minY: -70, maxY: -60, top: 400 };

        expect(clearHeight(eye, target, [])).toBe(HEIGHT);
        expect(clearHeight(eye, target, [low])).toBe(HEIGHT);
        expect(clearHeight(eye, target, [{ ...low, top: 60 }])).toBeGreaterThan(
            HEIGHT,
        );
        expect(clearHeight(eye, target, [tower])).toBe(MAX_HEIGHT);
    });

    it('tests the line of sight against a box', () => {
        const box = { minX: 0, maxX: 10, minY: 0, maxY: 10, top: 30 };

        expect(segmentHitsBox([-5, 5, 20], [15, 5, 20], box)).toBe(true);
        expect(segmentHitsBox([-5, 5, 40], [15, 5, 40], box)).toBe(false);
        expect(segmentHitsBox([-5, -5, 10], [-1, 20, 10], box)).toBe(false);
    });
});

/** The flight along a line of stations, by the board's routes between them. */
function lineFlight(stations: string[]): Flight {
    const ids = stations.slice(1).map((to, i) => {
        const from = stations[i];
        const between = board.routes.filter(
            (route) =>
                (route.from === from && route.to === to) ||
                (route.from === to && route.to === from),
        );

        return between.toSorted((a, b) => a.id.localeCompare(b.id))[0].id;
    });
    const cars = ids.reduce(
        (sum, id) =>
            sum +
            (board.routes.find((route) => route.id === id) as FlightRoute & {
                length: number;
            })!.length,
        0,
    );

    return flight(ids, cars);
}

/**
 * Where a point on the ground lands in the frame of a camera, as MapLibre draws it: -1 to 1 across and up, null
 * behind the camera. The vertical field of view is the city's 45°.
 */
function onScreen(pose: Pose, point: Point, aspect: number): Point | null {
    const eye = project(pose.lon, pose.lat);
    const [b, p] = [
        (pose.bearing * Math.PI) / 180,
        (pose.pitch * Math.PI) / 180,
    ];
    const forward = [
        Math.sin(b) * Math.sin(p),
        Math.cos(b) * Math.sin(p),
        -Math.cos(p),
    ];
    const right = [Math.cos(b), -Math.sin(b), 0];
    const up = [
        right[1] * forward[2] - right[2] * forward[1],
        right[2] * forward[0] - right[0] * forward[2],
        right[0] * forward[1] - right[1] * forward[0],
    ];
    const v = [point[0] - eye[0], point[1] - eye[1], -pose.altitude];
    const dot = (a: number[]) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
    const depth = dot(forward);
    const half = Math.tan((45 / 2) * (Math.PI / 180));

    return depth <= 0
        ? null
        : [dot(right) / (depth * half * aspect), dot(up) / (depth * half)];
}

/** Walls on every side of the target with a 2 m gap at it, so that no height of the camera sees past them. */
function walls(target: Point): Box[] {
    const [x, y] = target;
    const far = 5000;

    return [
        { minX: x - far, maxX: x - 1, minY: y - far, maxY: y + far, top: 1000 },
        { minX: x + 1, maxX: x + far, minY: y - far, maxY: y + far, top: 1000 },
        { minX: x - 1, maxX: x + 1, minY: y - far, maxY: y - 1, top: 1000 },
        { minX: x - 1, maxX: x + 1, minY: y + 1, maxY: y + far, top: 1000 },
    ];
}

describe('the framing', () => {
    // The longest a seat can claim: a chain across the city, cut where its 45 cars run out.
    const chain = [
        'aspero-kopstadso',
        'kopstadso-saltholmen',
        'saltholmen-kungssten-a',
        'frolunda-torg-kungssten',
        'frolunda-torg-axel-dahlstroms-torg',
        'axel-dahlstroms-torg-linneplatsen-a',
        'mariaplan-linneplatsen',
        'mariaplan-jarntorget-a',
        'klippan-jarntorget',
        'klippan-eriksberg',
        'eriksberg-varvaderstorget',
        'varvaderstorget-varmfrontsgatan',
        'varmfrontsgatan-wieselgrensplatsen',
        'wieselgrensplatsen-lindholmen',
        'lindholmen-lundbystrand',
        'lundbystrand-stenpiren',
        'stenpiren-brunnsparken',
    ];
    const lengthOf = (id: string) =>
        (
            board.routes.find((route) => route.id === id) as FlightRoute & {
                length: number;
            }
        ).length;
    const longest = chain.filter(
        (_, i) =>
            chain.slice(0, i + 1).reduce((sum, id) => sum + lengthOf(id), 0) <=
            45,
    );
    const flights = {
        'the longest a seat can claim': flight(
            longest,
            longest.reduce((sum, id) => sum + lengthOf(id), 0),
        ),
        'one short route': flight(['stenpiren-jarntorget']),
        'a ferry line': lineFlight(LINES[5].stations),
        ...Object.fromEntries(
            LINES.slice(0, 5).map((line) => [
                `tram line ${line.type}`,
                lineFlight(line.stations),
            ]),
        ),
    };

    it.each(Object.entries(flights))(
        'keeps the lead and the next stretch of %s in frame, also over buildings, at a pitch of 35 to 65°',
        (_, each) => {
            const path = flightPath(each, geometry)!;

            for (const isLifted of [false, true]) {
                for (const aspect of [16 / 9, 9 / 16]) {
                    const camera = flightCamera(path, each.length);
                    let last = 0;

                    for (let s = 0; s <= camera.seconds + 1; s += 0.5) {
                        const lead = distanceAt(path, each.length, s);
                        const boxes = isLifted
                            ? walls(pointAlong(path, lead + 200))
                            : [];
                        const pose = camera.at(
                            s,
                            s - last,
                            () => 0,
                            boxes,
                            aspect,
                        );
                        const where = `${s} s, ${aspect.toFixed(2)}, ${isLifted ? 'lifted' : 'low'}`;

                        last = s;
                        expect(pose.pitch, where).toBeGreaterThanOrEqual(35);
                        expect(pose.pitch, where).toBeLessThanOrEqual(65);

                        const [x, y] = onScreen(
                            pose,
                            pointAlong(path, lead),
                            aspect,
                        ) ?? [Infinity, Infinity];

                        expect(
                            Math.abs(x),
                            `lead x, ${where}`,
                        ).toBeLessThanOrEqual(0.8);
                        expect(
                            Math.abs(y),
                            `lead y, ${where}`,
                        ).toBeLessThanOrEqual(0.8);

                        for (let ahead = 50; ahead <= 200; ahead += 50) {
                            const [ax, ay] = onScreen(
                                pose,
                                pointAlong(path, lead + ahead),
                                aspect,
                            ) ?? [Infinity, Infinity];

                            expect(
                                Math.abs(ax),
                                `${ahead} m ahead x, ${where}`,
                            ).toBeLessThanOrEqual(1);
                            expect(
                                Math.abs(ay),
                                `${ahead} m ahead y, ${where}`,
                            ).toBeLessThanOrEqual(1);
                        }
                    }
                }
            }
        },
    );

    it('flies the longest of these at the 45 s cap', () => {
        expect(
            flightSeconds(flights['the longest a seat can claim'].length),
        ).toBe(45);
    });
});
