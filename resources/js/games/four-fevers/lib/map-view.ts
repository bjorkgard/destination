import type { City, Label, LabelScale, Link, WorldMap } from '../types';

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Box = { left: number; right: number; top: number; bottom: number };

/** The map in board units. */
export const MAP: Size = { width: 1200, height: 900 };

/** From this scale a city shows its pieces, and under it a number for each fever. */
export const CLOSE_SCALE = 0.69;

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
const NAME_GAP = { beside: 4.5, above: 2.5 };

/** The scale that shows the whole map. */
export function wholeScale({ width, height }: Size): number {
    return Math.min(width / MAP.width, height / MAP.height);
}

/** Which of its places a name has at this scale. Null when no names show. */
export function labelScale(scale: number): LabelScale | null {
    if (scale < NAMES_SCALE) {
        return null;
    }

    if (scale < 0.575) {
        return '0.55';
    }

    if (scale <= 0.69) {
        return '0.60';
    }

    return scale <= 0.72 ? '0.70' : '0.75';
}

/** The name as it is written there. Of three words the last stands alone. */
export function nameLines(name: string, { twoLines }: Label): string[] {
    const space = name.lastIndexOf(' ');

    return twoLines && space !== -1
        ? [name.slice(0, space), name.slice(space + 1)]
        : [name];
}

/**
 * The top left corner of a name, in pixels from its city. The box is round everything in the city, also from there. For
 * a name that is `free`, leave the pawns and the station out of it.
 */
export function namePlace(
    { side, push }: Label,
    box: Box,
    { width, height }: Size,
): { left: number; top: number } {
    switch (side) {
        case 'n':
            return {
                left: -width * push,
                top: box.top - NAME_GAP.above - height,
            };
        case 's':
            return { left: -width * push, top: box.bottom + NAME_GAP.above };
        case 'e':
            return { left: box.right + NAME_GAP.beside, top: -height * push };
        case 'w':
            return {
                left: box.left - NAME_GAP.beside - width,
                top: -height * push,
            };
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
