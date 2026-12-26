import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import type { GameMap, Route } from '../types/game';
import { findStation, routeLine } from './game';
import type { Point } from './game';
import { LAND, PARKS, cornersOf } from './land';
import type { BoardShape } from './land';

/** The real board, because the shapes are drawn for its stations. */
const map: GameMap = JSON.parse(
    readFileSync(new URL('../../maps/goteborg.json', import.meta.url), 'utf8'),
);

/** Where cars start, as in board-shapes.tsx. Closer to a station a route may still be on the shore. */
const STATION_GAP = 19;

/** PARALLEL_SHIFT of the board, written again because platform files import nothing from a game's module. */
const PARALLEL_SHIFT = 10;

function contains(shape: BoardShape, point: Point): boolean {
    if (shape.kind === 'ellipse') {
        return (
            ((point.x - shape.centre.x) / shape.rx) ** 2 +
                ((point.y - shape.centre.y) / shape.ry) ** 2 <
            1
        );
    }

    const corners = cornersOf(shape, map);

    return corners.reduce((isInside, corner, index) => {
        const previous = corners.at(index - 1)!;
        const crosses =
            corner.y > point.y !== previous.y > point.y &&
            point.x <
                ((previous.x - corner.x) * (point.y - corner.y)) /
                    (previous.y - corner.y) +
                    corner.x;

        return crosses ? !isInside : isInside;
    }, false);
}

function isOnLand(point: Point): boolean {
    return LAND.some((shape) => contains(shape, point));
}

/** How far a point is from the nearest shore of the mainland or Hisingen. */
function distanceToShore(point: Point): number {
    return Math.min(
        ...LAND.flatMap((shape) =>
            cornersOf(shape, map).map((corner, index, corners) => {
                const previous = corners.at(index - 1)!;
                const dx = corner.x - previous.x;
                const dy = corner.y - previous.y;
                const share = Math.min(
                    Math.max(
                        ((point.x - previous.x) * dx +
                            (point.y - previous.y) * dy) /
                            (dx ** 2 + dy ** 2),
                        0,
                    ),
                    1,
                );

                return Math.hypot(
                    point.x - previous.x - share * dx,
                    point.y - previous.y - share * dy,
                );
            }),
        ),
    );
}

/** Points every 2 units along the drawn part of a route, leaving out the island a station stands on. */
function routeSamples(route: Route): Point[] {
    const line = routeLine(route, map, PARALLEL_SHIFT);
    const angle = (line.angle * Math.PI) / 180;
    const stations = [route.from, route.to].map((id) => findStation(map, id));
    const islands = LAND.filter((shape) =>
        stations.some(
            (station) => shape.kind === 'ellipse' && contains(shape, station),
        ),
    );

    return Array.from(
        { length: Math.floor((line.length - 2 * STATION_GAP) / 2) + 1 },
        (_, index) => {
            const along = STATION_GAP + index * 2;

            return {
                x: line.x + along * Math.cos(angle),
                y: line.y + along * Math.sin(angle),
            };
        },
    ).filter((point) => !islands.some((island) => contains(island, point)));
}

function routeById(id: string): Route {
    return map.routes.find((route) => route.id === id)!;
}

describe('land', () => {
    const corners = new Set(
        LAND.flatMap((shape) =>
            shape.kind === 'polygon'
                ? shape.corners.filter((corner) => typeof corner === 'string')
                : [],
        ),
    );
    const landings = new Set(
        map.routes
            .filter(({ type }) => type === 'ferry')
            .flatMap(({ from, to }) => [from, to]),
    );

    it('puts only landing stations on the shore', () => {
        expect([...corners].filter((id) => !landings.has(id))).toEqual([]);
    });

    it('has land under every station that is not on the shore', () => {
        const stations = map.stations.filter(({ id }) => !corners.has(id));

        expect(
            stations
                .filter((station) => !isOnLand(station))
                .map(({ id }) => id),
        ).toEqual([]);
    });

    it('puts the shore corners on their stations', () => {
        const { x, y } = findStation(map, 'lundbystrand');

        expect(cornersOf(LAND[0], map)).toContainEqual({ x, y });
    });

    it('keeps every ferry over water', () => {
        const ferries = map.routes.filter(({ type }) => type === 'ferry');

        expect(ferries).toHaveLength(7);
        expect(
            ferries
                .filter((route) => routeSamples(route).some(isOnLand))
                .map(({ id }) => id),
        ).toEqual([]);
    });

    it('keeps the routes along the shore on land', () => {
        const routes = [
            'klippan-jarntorget',
            'kungssten-klippan',
            'saltholmen-kungssten-b',
            'lundbystrand-hjalmar-brantingsplatsen',
        ].map(routeById);

        expect(
            routes
                .filter((route) => !routeSamples(route).every(isOnLand))
                .map(({ id }) => id),
        ).toEqual([]);
    });

    // Its cars start 10u to the left of Saltholmen, which is on the shore, and the ferry to Klippan leaves on that side.
    // The limit is 7 because its farthest point off land went from 3.4 to 6.3 units when the parallel routes moved further apart.
    it('keeps the left route from Saltholmen to Kungssten on land or along the shore', () => {
        const samples = routeSamples(routeById('saltholmen-kungssten-a'));

        expect(
            samples.filter(
                (point) => !isOnLand(point) && distanceToShore(point) > 7,
            ),
        ).toEqual([]);
    });

    it('lets no route cross a park', () => {
        expect(
            map.routes
                .filter((route) =>
                    routeSamples(route).some((point) =>
                        PARKS.some((park) => contains(park, point)),
                    ),
                )
                .map(({ id }) => id),
        ).toEqual([]);
    });

    it('lays every park on land', () => {
        const centres = PARKS.map((park) =>
            park.kind === 'ellipse' ? park.centre : cornersOf(park, map)[0],
        );

        expect(centres.every(isOnLand)).toBe(true);
    });
});
