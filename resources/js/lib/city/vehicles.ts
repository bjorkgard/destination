import type { CityGeometry, Point } from './geo';
import { project } from './geo';
import type { RouteType } from '@/types/game';

/**
 * The lines the vehicles run, as stations in order. Each runs out to its last station and back on the same track.
 * The colours are the vehicle types of the game, not any operator's livery.
 */
export const LINES: {
    kind: 'tram' | 'ferry';
    type: RouteType;
    stations: string[];
}[] = [
    {
        kind: 'tram',
        type: '1',
        stations: [
            'saltholmen',
            'kungssten',
            'mariaplan',
            'jarntorget',
            'brunnsparken',
            'drottningtorget',
            'olskrokstorget',
            'gamlestads-torg',
        ],
    },
    {
        kind: 'tram',
        type: '2',
        stations: [
            'axel-dahlstroms-torg',
            'linneplatsen',
            'jarntorget',
            'stenpiren',
            'brunnsparken',
            'vasaplatsen',
            'korsvagen',
            'molndal',
        ],
    },
    {
        kind: 'tram',
        type: '3',
        stations: [
            'mariaplan',
            'jarntorget',
            'vasaplatsen',
            'chalmers',
            'korsvagen',
            'sankt-sigfrids-plan',
            'ostra-sjukhuset',
        ],
    },
    {
        kind: 'tram',
        type: '4',
        stations: [
            'varvaderstorget',
            'wieselgrensplatsen',
            'hjalmar-brantingsplatsen',
            'brunnsparken',
            'drottningtorget',
            'korsvagen',
        ],
    },
    {
        kind: 'tram',
        type: '5',
        stations: [
            'frolunda-torg',
            'axel-dahlstroms-torg',
            'sahlgrenska',
            'linneplatsen',
            'vasaplatsen',
            'brunnsparken',
            'hjalmar-brantingsplatsen',
            'gamlestads-torg',
        ],
    },
    {
        kind: 'ferry',
        type: 'ferry',
        stations: ['stenpiren', 'lindholmen', 'eriksberg', 'klippan'],
    },
    {
        kind: 'ferry',
        type: 'ferry',
        stations: ['stenpiren', 'lundbystrand'],
    },
];

/** A line out and back as one closed path, resampled every metre and smoothed, so mapped corners do not jerk. */
export type Loop = {
    kind: 'tram' | 'ferry';
    /** The colour; 'any' for a grey route. */
    type: RouteType | 'any';
    routes: string[];
    /** How many run on it. By default one every so many metres. */
    count?: number;
    points: Point[];
    distances: number[];
    length: number;
};

/** The route between two stations and whether it is drawn the other way. Parallel routes share a track, so -a will do. */
function routeBetween(
    geometry: CityGeometry,
    from: string,
    to: string,
): { id: string; reversed: boolean } {
    for (const [id, reversed] of [
        [`${from}-${to}`, false],
        [`${from}-${to}-a`, false],
        [`${to}-${from}`, true],
        [`${to}-${from}-a`, true],
    ] as const) {
        if (id in geometry.routes) {
            return { id, reversed };
        }
    }

    throw new Error(`No route between ${from} and ${to}`);
}

export function buildLoops(geometry: CityGeometry): Loop[] {
    return LINES.map((line) => {
        const routes: string[] = [];
        const out: Point[] = [];

        line.stations.slice(1).forEach((to, i) => {
            const { id, reversed } = routeBetween(
                geometry,
                line.stations[i],
                to,
            );
            const coordinates = geometry.routes[id].coordinates.map(
                ([lon, lat]) => project(lon, lat),
            );

            routes.push(id);
            out.push(
                ...(reversed ? coordinates.reverse() : coordinates).slice(
                    out.length > 0 ? 1 : 0,
                ),
            );
        });

        return outAndBack(line.kind, line.type, routes, withoutSpurs(out));
    });
}

/** A track run out to its end and back on itself, as one loop. */
export function outAndBack(
    kind: Loop['kind'],
    type: Loop['type'],
    routes: string[],
    track: Point[],
    count?: number,
): Loop {
    return {
        kind,
        type,
        routes,
        count,
        ...smoothLoop(
            [...track, ...track.slice(1, -1).reverse()],
            SMOOTHING[kind],
        ),
    };
}

/** Metres either side that a point is averaged over. Ferries swing wide into a pier. */
const SMOOTHING = { tram: 6, ferry: 40 };

const TURN_BACK = Math.cos((150 * Math.PI) / 180);

/**
 * Leaves out where a route reaches a station off the track and goes back the same way: each route starts and ends at
 * the station's own point, which can lie beside the track.
 */
function withoutSpurs(points: Point[]): Point[] {
    const kept: Point[] = [];

    for (const p of points) {
        while (kept.length >= 2) {
            const [a, b] = [kept[kept.length - 2], kept[kept.length - 1]];
            const [ux, uy, vx, vy] = [
                b[0] - a[0],
                b[1] - a[1],
                p[0] - b[0],
                p[1] - b[1],
            ];
            const lengths = Math.hypot(ux, uy) * Math.hypot(vx, vy);

            if (lengths > 0 && (ux * vx + uy * vy) / lengths > TURN_BACK) {
                break;
            }

            kept.pop();
        }

        kept.push(p);
    }

    return kept;
}

function smoothLoop(
    corners: Point[],
    smoothing: number,
): Pick<Loop, 'points' | 'distances' | 'length'> {
    const raw: Point[] = [];
    let carry = 0;

    corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);

        for (; carry < length; carry += 1) {
            raw.push([
                a[0] + ((b[0] - a[0]) * carry) / length,
                a[1] + ((b[1] - a[1]) * carry) / length,
            ]);
        }

        carry -= length;
    });

    const n = raw.length;
    const points = raw.map((_, i): Point => {
        let x = 0;
        let y = 0;

        for (let k = -smoothing; k <= smoothing; k++) {
            const p = raw[(i + k + n) % n];
            x += p[0];
            y += p[1];
        }

        return [x / (2 * smoothing + 1), y / (2 * smoothing + 1)];
    });
    const distances = [0];

    points.forEach((a, i) => {
        const b = points[(i + 1) % n];
        distances.push(distances[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    });

    return { points, distances, length: distances[n] };
}

/** The point a distance along a loop, any distance, wrapped round. */
export function pointAt(
    loop: Loop,
    distance: number,
): { x: number; y: number } {
    const d = ((distance % loop.length) + loop.length) % loop.length;
    let lo = 0;
    let hi = loop.distances.length - 1;

    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;

        if (loop.distances[mid] <= d) {
            lo = mid;
        } else {
            hi = mid;
        }
    }

    const a = loop.points[lo];
    const b = loop.points[(lo + 1) % loop.points.length];
    const f =
        (d - loop.distances[lo]) /
        (loop.distances[lo + 1] - loop.distances[lo] || 1);

    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f };
}
