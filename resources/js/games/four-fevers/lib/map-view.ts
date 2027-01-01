import type { City, Label, Link, WorldMap } from '../types';

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Box = { left: number; right: number; top: number; bottom: number };

/** What shows of the board: its left edge and its size, in board units. All that turns units into pixels starts there. */
export type BoardPart = Size & { left: number };

/** The printed board. It goes on past the map on both sides. */
export const BOARD: BoardPart = { left: -75, width: 1350, height: 900 };

/** The map alone, without the frame and the title: as large as before in a small window. */
export const MIDDLE: BoardPart = { left: 0, width: 1200, height: 900 };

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

/** As LETTER_WIDTHS in MapPictureTest.php: how wide the letters of a name are, in em, and never less than drawn. */
const LETTERS: [string, number][] = [
    [' ', 0.2],
    ['ijl', 0.26],
    ['tf', 0.33],
    ['‹›r', 0.39],
    ['sz', 0.48],
    ['yLxvc', 0.52],
    ['ekoóö', 0.55],
    ['ughnabdpqT', 0.58],
    ['SPBRAVKC', 0.63],
    ['DGH', 0.68],
    ['N', 0.71],
    ['w', 0.8],
    ['m', 0.85],
];
const WIDEST_LETTER = 0.9;

/** The size of the text of a name, and the upper part of its line that has no letter in it, in pixels. */
const NAME_SIZE = 12;
export const ABOVE_LETTERS = 1.5;

/** The scale that shows all of this part of the board. */
export function wholeScale({ width, height }: Size, part: BoardPart): number {
    return Math.min(width / part.width, height / part.height);
}

/** The place on the board of a press, so many pixels from the corner of what shows. */
export function placeOnBoard(
    { x, y }: Point,
    scale: number,
    { left }: BoardPart,
): Point {
    return { x: x / scale + left, y: y / scale };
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

/** How wide a name on the map is at most, in pixels. Only the browser knows it exactly. */
export function nameWidth(name: string): number {
    return Array.from(name).reduce(
        (sum, letter) =>
            sum +
            NAME_SIZE *
                (LETTERS.find(([letters]) => letters.includes(letter))?.[1] ??
                    WIDEST_LETTER),
        0,
    );
}

/** Where the straight line from a city through its edge of the map leaves this part of the board. */
export function endOfLine(
    { x, y }: Point,
    [edgeX, edgeY]: readonly [number, number],
    { left, width }: BoardPart,
): Point {
    const end = edgeX === 0 ? left : left + width;
    const height = y + ((edgeY - y) * (end - x)) / (edgeX - x);

    return { x: end, y: Math.round(height * 10) / 10 };
}

/** The link between two cities, whichever of them it begins in. Without one it is a straight line, as for a flight. */
export function linkBetween(
    from: string,
    to: string,
    { links }: WorldMap,
): Link {
    return (
        links.find(
            (one) =>
                (one.from === from && one.to === to) ||
                (one.from === to && one.to === from),
        ) ?? straightLink(from, to)
    );
}

export function straightLink(from: string, to: string): Link {
    return { from, to, kind: 'land', curve: null, edges: null };
}

/** The lines of a link, as SVG paths in board units: two for one that goes over the edge, to the edge of the board. */
export function linkPaths(
    { from, to, curve, edges }: Link,
    { cities }: WorldMap,
): string[] {
    const places = [from, to].map((id) =>
        cities.find((city) => city.id === id)!,
    );
    const ends = places.map(({ x, y }) => `${x} ${y}`);

    if (edges !== null) {
        return places.map((city, index) => {
            const { x, y } = endOfLine(city, edges[index], BOARD);

            return `M${ends[index]}L${x} ${y}`;
        });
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

/** The names that stand where a link leaves this part of the board, in board units. */
export function edgeNames(
    { cities, links }: WorldMap,
    part: BoardPart,
): EdgeName[] {
    return links.flatMap(({ from, to, edges }) =>
        edges === null
            ? []
            : edges.map((edge, index) => {
                  const [own, other] = index === 0 ? [from, to] : [to, from];

                  return {
                      ...endOfLine(
                          cities.find(({ id }) => id === own)!,
                          edge,
                          part,
                      ),
                      cityId: other,
                      side: edge[0] === 0 ? 'left' : 'right',
                  };
              }),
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
 * the two do not fit, or only under `least`. `view` is the part of the board that nothing covers. `standing` is what has to
 * show over the middle of a city, in board units.
 */
export function pictureOf(
    goal: Point,
    from: Point | null,
    view: Size,
    scale: number,
    standing = 0,
    least = 0,
): { scale: number; centre: Point; isGoalAlone: boolean } {
    const closest = Math.max(scale, PICKED_SCALE);
    const both = from === null ? 0 : fittingScale(goal, from, view, standing);

    return from === null || both < Math.max(PAIR_SCALE, least)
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

function fittingScale(
    one: Point,
    other: Point,
    view: Size,
    standing: number,
): number {
    return Math.min(
        (view.width - 2 * PICKED_MARGIN) / Math.abs(one.x - other.x),
        (view.height - 2 * PICKED_MARGIN) / Math.abs(one.y - other.y),
        view.height / (Math.abs(one.y - other.y) + 2 * standing),
    );
}
