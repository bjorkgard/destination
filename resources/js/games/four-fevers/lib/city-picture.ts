import { FEVERS } from '../types';
import type { City, Fever, Label, Match, Table, WorldMap } from '../types';
import {
    CLOSE_SCALE,
    MAP,
    citiesNear,
    edgeNames,
    labelScale,
    linkPaths,
    namePlace,
} from './map-view';
import type { Box, EdgeName, Point, Size } from './map-view';
import { cityName } from './names';

/** The pieces of one fever in a city. All numbers are pixels from the middle of the city. */
export type FeverPlace = Point &
    Size & {
        fever: Fever;
        count: number;
        /** One more of it breaks out. */
        isFull: boolean;
    };

/** What a city shows, in pixels from its middle. */
export type CityPicture = {
    places: FeverPlace[];
    /** Round the pieces, or the dot of a city without any. */
    box: Box;
    pawns: (Point & { seat: number })[];
    station: Point | null;
    /** The width and the height of a pawn, and of a station. */
    pawnSize: number;
    /** Round all of it. The name stands outside. */
    whole: Box;
};

type Side = Label['side'];

/** The place of each fever in a square, by column and row. */
const CORNERS: Record<Fever, [number, number]> = {
    ember: [-1, -1],
    glass: [1, -1],
    moss: [-1, 1],
    static: [1, 1],
};

/** From the pieces to the pawns and the station, with room for the white line. */
const PAWN_GAP = 5.5;

/** Between two pawns. */
const BETWEEN = 2;

/** About the width of a letter in a name on the map. Only for what is moved out of the way of names. */
const LETTER = 6.4;

/** The height of a line of a name. */
export const NAME_LINE = 13;

/** How far from its line a name at the edge has its middle. */
const EDGE_NAME_GAP = 14;

/** How far from a name at the edge a press still finds it. */
const PRESS_MARGIN = 16;

export function isClose(scale: number): boolean {
    return scale >= CLOSE_SCALE;
}

/** How much larger the marks of the whole map are than on a phone. */
export function growth(scale: number): number {
    return isClose(scale)
        ? 1
        : 1 + 0.35 * Math.min(1, Math.max(0, (scale - 0.4) / 0.14));
}

/** What every city shows at this scale. Pawns and stations lie where they hide least. */
export function cityPictures(
    { match, map, rules }: Table,
    scale: number,
): Map<string, CityPicture> {
    const placesOf = new Map(
        map.cities.map(({ id }) => [
            id,
            feverPlaces(match.pieces[id] ?? {}, rules.piecesPerCity, scale),
        ]),
    );
    const boxOf = (id: string) => boxRound(placesOf.get(id)!, scale);
    const size = isClose(scale) ? 14 : 9 * growth(scale);

    return new Map(
        map.cities.map((city) => {
            const { id } = city;
            const box = boxOf(id);
            const seats = seatsIn(match, id);
            const hasStation = match.stations.includes(id);
            const obstacles =
                seats.length > 0 || hasStation
                    ? obstaclesRound(city, map, boxOf, scale)
                    : null;
            const pawns =
                obstacles === null || seats.length === 0
                    ? []
                    : bestPlaces(box, seats.length, size, obstacles);
            const [station = null] =
                obstacles === null || !hasStation
                    ? []
                    : bestPlaces(box, 1, size, {
                          ...obstacles,
                          pawns: pawns.map((pawn) => around(pawn, size)),
                      });

            return [
                id,
                {
                    places: placesOf.get(id)!,
                    box,
                    pawns: pawns.map((place, index) => ({
                        ...place,
                        seat: seats[index],
                    })),
                    station,
                    pawnSize: size,
                    whole: union([
                        box,
                        ...[...pawns, ...(station ? [station] : [])].map(
                            (place) => around(place, size),
                        ),
                    ]),
                },
            ];
        }),
    );
}

/** The own pawn first. */
function seatsIn({ seats, seat: own }: Match, cityId: string): number[] {
    return seats
        .flatMap((seat, index) => (seat.cityId === cityId ? [index] : []))
        .toSorted((a, b) => Number(b === own) - Number(a === own));
}

function feverPlaces(
    pieces: Partial<Record<Fever, number>>,
    limit: number,
    scale: number,
): FeverPlace[] {
    const here = FEVERS.filter((fever) => (pieces[fever] ?? 0) > 0);
    const isNear = isClose(scale);
    const grown = growth(scale);
    const place = (fever: Fever, at: Point, size: Size): FeverPlace => ({
        ...at,
        ...size,
        fever,
        count: pieces[fever]!,
        isFull: pieces[fever]! >= limit,
    });

    if (here.length === 1) {
        const [fever] = here;
        const count = pieces[fever]!;

        return [
            place(
                fever,
                { x: 0, y: 0 },
                isNear
                    ? {
                          width: count > 1 ? 34 : 20,
                          height: count > 2 ? 32 : 20,
                      }
                    : { width: 22 * grown, height: 22 * grown },
            ),
        ];
    }

    const isRow = here.length === 2;
    const width = isNear ? 27 : 14.5 * grown;
    const height = isNear ? 25 : (isRow ? 14 : 13) * grown;

    return here.map((fever, index) => {
        const [column, row] = isRow ? [index * 2 - 1, 0] : CORNERS[fever];

        return place(
            fever,
            { x: (column * width) / 2, y: (row * height) / 2 },
            { width, height },
        );
    });
}

/** Of a square also the places that are empty. */
function boxRound(places: FeverPlace[], scale: number): Box {
    if (places.length === 0) {
        return around({ x: 0, y: 0 }, 8 * growth(scale));
    }

    const [{ width, height }] = places;
    const [columns, rows] =
        places.length === 1 ? [1, 1] : places.length === 2 ? [2, 1] : [2, 2];

    return {
        left: (-columns * width) / 2,
        right: (columns * width) / 2,
        top: (-rows * height) / 2,
        bottom: (rows * height) / 2,
    };
}

type Obstacles = {
    /** Those of the city itself, which nothing may cover. */
    pawns: Box[];
    pieces: Box[];
    names: Box[];
    /** Points along the links. */
    links: Point[];
    map: Box;
    /** Where the name of the city stands. */
    nameSide: Side | null;
};

function obstaclesRound(
    city: City,
    map: WorldMap,
    boxOf: (id: string) => Box,
    scale: number,
): Obstacles {
    const others = map.cities.filter(({ id }) => id !== city.id);
    const from = ({ x, y }: Point): Point => ({
        x: (x - city.x) * scale,
        y: (y - city.y) * scale,
    });
    const named = labelScale(scale);
    const label = named === null ? null : city.labels[named];
    const nameOf = (one: City) => {
        const at = one.labels[named!];
        const name = cityName(one);
        const lines = at.twoLines ? 2 : 1;
        const size = {
            width: (name.length * LETTER) / lines,
            height: lines * NAME_LINE,
        };
        const { left, top } = namePlace(at, boxOf(one.id), size);

        return {
            left,
            top,
            right: left + size.width,
            bottom: top + size.height,
        };
    };

    return {
        pawns: [],
        pieces: others.map((other) =>
            // The white line of the other city counts too.
            grow(moved(boxOf(other.id), from(other)), 4.5),
        ),
        names:
            named === null
                ? []
                : [
                      ...others.map((other) =>
                          moved(nameOf(other), from(other)),
                      ),
                      ...(label?.free ? [nameOf(city)] : []),
                  ],
        links: map.links.flatMap((link) =>
            linkPaths(link, map).flatMap((path) => pointsAlong(path).map(from)),
        ),
        map: {
            left: -city.x * scale,
            right: (MAP.width - city.x) * scale,
            top: -city.y * scale,
            bottom: (MAP.height - city.y) * scale,
        },
        nameSide: label === null || label.free ? null : label.side,
    };
}

/** Points on a link, close enough to tell whether a pawn lies on it. */
function pointsAlong(path: string): Point[] {
    const numbers = path.match(/-?[\d.]+/g)!.map(Number);
    const [x0, y0] = numbers;
    const [x2, y2] = numbers.slice(-2);
    // A straight line is a curve with its control point in the middle.
    const [x1, y1] =
        numbers.length === 6
            ? numbers.slice(2, 4)
            : [(x0 + x2) / 2, (y0 + y2) / 2];
    const steps = 40;

    return Array.from({ length: steps + 1 }, (_, step) => {
        const t = step / steps;
        const at = (a: number, b: number, c: number) =>
            (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c;

        return { x: at(x0, x1, x2), y: at(y0, y1, y2) };
    });
}

/** The side and the shape that hide the least, with a row or a column before a square. */
function bestPlaces(
    box: Box,
    count: number,
    size: number,
    obstacles: Obstacles,
): Point[] {
    const candidates = (['n', 'e', 's', 'w'] as const).flatMap((side) => {
        const isRow = side === 'n' || side === 's';
        const columns = [isRow ? count : 1, ...(count > 2 ? [2] : [])];

        return columns.flatMap((perRow, index) =>
            // In the middle of the side first, and else from one of its corners.
            [0, -1, 1].map((push) => ({
                side,
                cost: index + Math.abs(push),
                places: placesBeside(box, side, count, perRow, size, push),
            })),
        );
    });
    const [best] = candidates
        .map(({ side, cost, places }) => ({
            places,
            cost:
                cost +
                (side === obstacles.nameSide ? 60 : 0) +
                hidden(
                    union(places.map((place) => around(place, size))),
                    obstacles,
                ),
        }))
        .toSorted((a, b) => a.cost - b.cost);

    return best.places;
}

function placesBeside(
    box: Box,
    side: Side,
    count: number,
    perRow: number,
    size: number,
    push: number,
): Point[] {
    const step = size + BETWEEN;
    const rows = Math.ceil(count / perRow);
    const [width, height] = [perRow, rows].map(
        (number) => number * step - BETWEEN,
    );
    const alongX = (push * (box.right - box.left - width)) / 2;
    const alongY = (push * (box.bottom - box.top - height)) / 2;
    const middle = {
        n: { x: alongX, y: box.top - PAWN_GAP - height / 2 },
        s: { x: alongX, y: box.bottom + PAWN_GAP + height / 2 },
        e: { x: box.right + PAWN_GAP + width / 2, y: alongY },
        w: { x: box.left - PAWN_GAP - width / 2, y: alongY },
    }[side];

    return Array.from({ length: count }, (_, index) => ({
        x: middle.x - (width - size) / 2 + (index % perRow) * step,
        y: middle.y - (height - size) / 2 + Math.floor(index / perRow) * step,
    }));
}

/** How bad it is to lie there. Pieces, and what is outside the map, are worst. */
function hidden(
    at: Box,
    { pawns, pieces, names, links, map }: Obstacles,
): number {
    const total = (boxes: Box[]) =>
        boxes.reduce((sum, box) => sum + overlap(at, box), 0);

    return (
        1000 * total(pawns) +
        10 * total(pieces) +
        10 * (areaOf(at) - overlap(at, map)) +
        3 * total(names) +
        4 *
            links.filter(
                ({ x, y }) =>
                    x > at.left && x < at.right && y > at.top && y < at.bottom,
            ).length
    );
}

/** The area that two boxes share. */
export function overlap(one: Box, other: Box): number {
    const width =
        Math.min(one.right, other.right) - Math.max(one.left, other.left);
    const height =
        Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top);

    return width > 0 && height > 0 ? width * height : 0;
}

function areaOf({ left, right, top, bottom }: Box): number {
    return (right - left) * (bottom - top);
}

function around({ x, y }: Point, size: number): Box {
    return grow({ left: x, right: x, top: y, bottom: y }, size / 2);
}

function grow({ left, right, top, bottom }: Box, by: number): Box {
    return {
        left: left - by,
        right: right + by,
        top: top - by,
        bottom: bottom + by,
    };
}

function moved({ left, right, top, bottom }: Box, { x, y }: Point): Box {
    return {
        left: left + x,
        right: right + x,
        top: top + y,
        bottom: bottom + y,
    };
}

function union(boxes: Box[]): Box {
    return {
        left: Math.min(...boxes.map(({ left }) => left)),
        right: Math.max(...boxes.map(({ right }) => right)),
        top: Math.min(...boxes.map(({ top }) => top)),
        bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
    };
}

/**
 * The middle of each name at the edge, in pixels on the map. It stands under its line. Where two lines end close to each
 * other the names stand over both.
 */
export function edgeNamePlaces(
    map: WorldMap,
    scale: number,
): (EdgeName & { middle: number })[] {
    const names = edgeNames(map);

    return names.map((name) => {
        const neighbours = names.filter(
            ({ side, y }) => side === name.side && Math.abs(y - name.y) < 60,
        );
        const top = Math.min(...neighbours.map(({ y }) => y));
        const below = neighbours.filter(({ y }) => y > name.y).length;

        return {
            ...name,
            middle:
                neighbours.length === 1
                    ? name.y * scale + EDGE_NAME_GAP
                    : top * scale - EDGE_NAME_GAP - below * NAME_LINE,
        };
    });
}

/** The cities that a press may mean, by ID. `press` is in board units. A name at the edge counts while the names show. */
export function pressedCities(
    map: WorldMap,
    press: Point,
    scale: number,
): string[] {
    const near = citiesNear(map.cities, press, scale).map(({ id }) => id);
    const [x, y] = [press.x * scale, press.y * scale];
    const atEdge =
        labelScale(scale) === null
            ? []
            : edgeNamePlaces(map, scale)
                  .filter(({ cityId, side, middle }) => {
                      const { length } = cityName(
                          map.cities.find(({ id }) => id === cityId)!,
                      );
                      const fromEdge =
                          side === 'left' ? x : MAP.width * scale - x;

                      return (
                          fromEdge < (length + 2) * LETTER + PRESS_MARGIN &&
                          Math.abs(y - middle) <= PRESS_MARGIN
                      );
                  })
                  .map(({ cityId }) => cityId);

    return [...new Set([...near, ...atEdge])];
}
