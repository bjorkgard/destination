import type { CityGeometry, Point } from './geo';
import { project } from './geo';
import type { RouteType } from '@/types/game';

/** Positions this many milliseconds old or more are no longer live: the loop vehicles come back. */
export const LIVE_FOR = 30_000;

/** How often the scene asks for positions, the same as the server refreshes them. */
export const POLL_EVERY = 10_000;

/** What the city positions endpoint answers. Times in milliseconds; the age by the server's own clock. */
export type LivePositions = {
    fetchedAt: number | null;
    age: number | null;
    vehicles: LivePosition[];
};

export type LivePosition = {
    kind: 'tram' | 'ferry';
    line: string;
    lat: number;
    lon: number;
};

/** A tram or ferry line of the board, in the scene's metres, to place a live vehicle along. */
export type LiveRoute = {
    kind: 'tram' | 'ferry';
    type: RouteType | 'any';
    points: Point[];
};

/** A live vehicle in the scene: where it stands, its colour and the way it faces. */
export type LiveVehicle = {
    kind: 'tram' | 'ferry';
    type: RouteType | 'any';
    x: number;
    y: number;
    yaw: number;
};

/** When the positions were taken, on this browser's clock. Null when there are none to show. */
export function takenAt(positions: LivePositions, now: number): number | null {
    return positions.age === null || positions.vehicles.length === 0
        ? null
        : now - positions.age;
}

export function isLive(taken: number | null, now: number): boolean {
    return taken !== null && now - taken < LIVE_FOR;
}

/** The board's tram and ferry lines. Ferries always take the ferry colour; bike lanes along a tram street are left out. */
export function liveRoutes(
    geometry: CityGeometry,
    routes: { id: string; type: string | null }[],
): LiveRoute[] {
    return routes.flatMap((route) => {
        const line = geometry.routes[route.id];

        if (!line || line.kind === 'straight' || route.type === 'bike') {
            return [];
        }

        return [
            {
                kind: line.kind,
                type:
                    line.kind === 'ferry'
                        ? 'ferry'
                        : ((route.type as RouteType | null) ?? 'any'),
                points: line.coordinates.map(([lon, lat]) => project(lon, lat)),
            },
        ];
    });
}

/**
 * Each position as a vehicle, standing where it is, facing along the nearest line of its kind and in that line's
 * colour. The API gives no heading; a vehicle looks the same both ways round, so the line's direction will do.
 */
export function placeLive(
    positions: LivePosition[],
    routes: LiveRoute[],
): LiveVehicle[] {
    return positions.map(({ kind, lon, lat }) => {
        const [x, y] = project(lon, lat);
        let nearest = {
            distance: Infinity,
            type: 'any' as LiveRoute['type'],
            yaw: 0,
        };

        for (const route of routes) {
            if (route.kind !== kind) {
                continue;
            }

            route.points.slice(1).forEach((b, i) => {
                const a = route.points[i];
                const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
                const t = Math.max(
                    0,
                    Math.min(
                        1,
                        ((x - a[0]) * dx + (y - a[1]) * dy) /
                            (dx * dx + dy * dy || 1),
                    ),
                );
                const distance = Math.hypot(
                    a[0] + dx * t - x,
                    a[1] + dy * t - y,
                );

                if (distance < nearest.distance) {
                    nearest = {
                        distance,
                        type: route.type,
                        yaw: Math.atan2(dy, dx),
                    };
                }
            });
        }

        return { kind, type: nearest.type, x, y, yaw: nearest.yaw };
    });
}
