import type { City, Label, Link, WorldMap } from '../types';

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Box = { left: number; right: number; top: number; bottom: number };

/** The map in board units. */
export const MAP: Size = { width: 1200, height: 900 };

/** From this scale up to three pieces in a city stand one by one, and under it each fever has a number. */
export const CLOSE_SCALE = 0.5;

/** Under this scale the names have no room. */
const NAMES_SCALE = 0.55;

/** How close the map comes to a picked city that would be hidden. */
const PICKED_SCALE = 0.75;

/** Two cities that do not fit at this scale do not show together. */
const PAIR_SCALE = 0.45;

/** Free room round the cities of a picked move, in pixels. */
const PICKED_MARGIN = 24;

/** How far from a city a press still finds it, in pixels. */
const PRESS_RADIUS = 22;

/** From the box round a city to its name, in pixels. */
const NAME_GAP = { beside: 3.5, above: 2 };

/** The scale that shows the whole map. */
export function wholeScale({ width, height }: Size): number {
    return Math.min(width / MAP.width, height / MAP.height);
}

/** Whether the cities have their names at this scale. */
export function showsNames(scale: number): boolean {
    return scale >= NAMES_SCALE;
}

/**
 * The top left corner of a name, in pixels from its city. The box is round everything in the city, also from there.
 * Beside the box the push goes from its lower part to its upper part, so that the name follows what stands there.
 */
export function namePlace(
    { side, push }: Label,
    box: Box,
    { width, height }: Size,
): { left: number; top: number } {
    const beside =
        (box.top + box.bottom) / 2 -
        height * push +
        (box.bottom - box.top) * (0.5 - push) * 0.6;

    switch (side) {
        case 'n':
            return {
                left: -width * push,
                top: box.top - NAME_GAP.above - height,
            };
        case 's':
            return { left: -width * push, top: box.bottom + NAME_GAP.above };
        case 'e':
            return { left: box.right + NAME_GAP.beside, top: beside };
        case 'w':
            return { left: box.left - NAME_GAP.beside - width, top: beside };
    }
}

/** The lines of a link, as SVG paths in board units: two for one that goes over the edge of the map. */
export function linkPaths(
    { from, to, curve, edges }: Link,
    { cities }: WorldMap,
): string[] {
    const ends = [from, to].map((id) => {
        const { x, y } = cities.find((city) => city.id === id)!;

        return `${x} ${y}`;
    });

    if (edges !== null) {
        return ends.map((end, index) => `M${end}L${edges[index].join(' ')}`);
    }

    return [
        curve === null
            ? `M${ends.join('L')}`
            : `M${ends[0]}Q${curve.join(' ')} ${ends[1]}`,
    ];
}

export type EdgeName = Point & {
    /** The city at the other end. A press on its name is a press on it. */
    cityId: string;
    side: 'left' | 'right';
};

/** The names that stand where a link leaves the map, in board units. */
export function edgeNames({ links }: WorldMap): EdgeName[] {
    return links.flatMap(({ from, to, edges }) =>
        edges === null
            ? []
            : edges.map(([x, y], index) => ({
                  x,
                  y,
                  cityId: index === 0 ? to : from,
                  side: x === 0 ? 'left' : 'right',
              })),
    );
}

/** The cities that a press may mean, the nearest first. With more than one the player chooses in a list. */
export function citiesNear(
    cities: City[],
    press: Point,
    scale: number,
): City[] {
    const distance = ({ x, y }: City) =>
        Math.hypot(x - press.x, y - press.y) * scale;

    return cities
        .filter((city) => distance(city) <= PRESS_RADIUS)
        .toSorted((a, b) => distance(a) - distance(b));
}

/**
 * How the map shows a picked city that is hidden or under the slip: with the city that the pawn leaves, or alone when
 * the two do not fit. `view` is the part of the board that nothing covers.
 */
export function pictureOf(
    goal: Point,
    from: Point | null,
    view: Size,
    scale: number,
): { scale: number; centre: Point; isGoalAlone: boolean } {
    const closest = Math.max(scale, PICKED_SCALE);
    const both = from === null ? 0 : fittingScale(goal, from, view);

    return from === null || both < PAIR_SCALE
        ? {
              scale: closest,
              centre: { x: goal.x, y: goal.y },
              isGoalAlone: true,
          }
        : {
              scale: Math.min(closest, both),
              centre: { x: (goal.x + from.x) / 2, y: (goal.y + from.y) / 2 },
              isGoalAlone: false,
          };
}

function fittingScale(one: Point, other: Point, view: Size): number {
    return Math.min(
        (view.width - 2 * PICKED_MARGIN) / Math.abs(one.x - other.x),
        (view.height - 2 * PICKED_MARGIN) / Math.abs(one.y - other.y),
    );
}
