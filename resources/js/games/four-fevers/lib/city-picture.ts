import { FEVERS } from '../types';
import type {
    Fever,
    Match,
    ObjectSheet,
    Sides,
    Table,
    WorldMap,
} from '../types';
import {
    BOARD,
    CLOSE_SCALE,
    citiesNear,
    edgeNames,
    showsNames,
} from './map-view';
import type { BoardPart, Box, EdgeName, Point } from './map-view';
import { cityName } from './names';

/** What is in a city. All that it shows depends on this and on the scale, never on its neighbours. */
export type Contents = {
    fevers: Partial<Record<Fever, number>>;
    /** The seats of the pawns, the own one first. */
    pawns: number[];
    hasStation: boolean;
};

type Kind = Fever | 'pawn' | 'station';

/** A number on the board. The size is the one of its text. */
export type CountPlace = Point & { count: number; size: number };

/** A thing is as large as fits in its place, and rests on the middle of the lower side. */
type Thing = {
    kind: Kind;
    /** The seat of a pawn, and of a piece which of the three bodies it has. */
    which: number;
    /** From the middle of the city. */
    place: Sides;
    /** How many pieces it stands for. Without it the thing is only itself. */
    number?: CountPlace;
};

/** The broken ground under three pieces of a fever: its middle, and how far it reaches to the side. */
export type GroundPlace = Point & { fever: Fever; reach: number };

/** An object of the sheet on the map, in pixels from the middle of its city. */
export type PlacedObject = Point & {
    /** Its name on the sheet. `x` and `y` are the point where it stands. */
    name: string;
    kind: Kind;
    which: number;
    /** Pixels for each unit of the sheet. */
    size: number;
    body: Box;
    number?: CountPlace;
    /** On a pawn: the disc with the symbol of its role. Without it there is no room for one. */
    roleDisc?: RoleDiscPlace;
};

/** The middle of a disc, and how wide it is. */
export type RoleDiscPlace = Point & { size: number };

/** What a city shows, in pixels from its middle and from the back to the front. */
export type CityPicture = {
    grounds: PlacedObject[];
    /** None in a city that is only its disc. */
    objects: PlacedObject[];
    /** Round the disc and all objects and numbers. The name stands outside. */
    box: Box;
};

/** How many things a city has room for before it counts. */
const ROOM = 4;

/** The least height of a number, in pixels. */
const LEAST_NUMBER = 12;

/** The least width of the disc with the symbol of a role, in pixels, and its width as a share of the height of a large pawn. */
const ROLE_DISC = { least: 14, share: 0.4 };

/**
 * How far down the head of the pawn of each seat reaches, as a share of its height on the sheet. It tells whose the pawn is,
 * so the disc lies under it.
 */
const HEADS = [0.42, 0.54, 0.58, 0.48];

/** How much of its size a number takes. */
const DIGIT = { width: 0.56, height: 0.72 };

/** Round all fevers of a city that counts. */
const COUNTED: Sides = [-45, -43, 45, 30];

/** The places of one to four things. */
const SINGLES: Sides[][] = [
    [[-30, -40, 30, 23]],
    [
        [-46, -31, -1, 22],
        [1, -31, 46, 22],
    ],
    [
        [-46, -14, -1, 30],
        [1, -14, 46, 30],
        [-22, -54, 22, -10],
    ],
    [
        [-45, -42, -1, -4],
        [1, -42, 45, -4],
        [-45, -10, -1, 29],
        [1, -10, 45, 29],
    ],
];

/**
 * Beside the disc of a city without fevers, so that its colour and symbol show. The feet stand on the ground at its height.
 * What is alone stands to the right, since fewer routes run there and its shadow falls away from the disc. In the far view
 * the disc keeps a least size, so there it needs more room.
 */
function besideDisc(scale: number): Record<'left' | 'right', Sides> {
    const inner = scale < CLOSE_SCALE ? 12.5 : 9;

    return { left: [-45, -43, -inner, 12], right: [inner, -43, 45, 12] };
}

/** The height of the broken ground for its width. */
export const SPREAD = 32 / 51;

/** Round what stands in a city, on the board. The middle, and how far it reaches each way. */
export const RING = { x: 0, y: 7, across: 55, down: 35 };

/**
 * The largest box round what stands in a city, in board units. The drawing of the map keeps clear of the names from the
 * box of a disc to this one: map.py and MapPictureTest.php read it.
 */
export const LARGEST: Sides = [-46, -54, 46, 42];

/** How far the colour of the disc of a city reaches from its middle, in board units. */
export const DISC = 13;

/** Round the disc with its two edges. The name stands outside this also when nothing is in the city. */
const DOT: Sides = [-17, -17, 17, 17];

/** About the width of a letter in a name on the map. */
const LETTER = 6.4;

/** The height of a line of a name. */
export const NAME_LINE = 13;

/** How far from its line a name at the edge of the middle has its own: under it to the left, and over it to the right. */
const EDGE_NAME_GAP = { under: 26, over: 46 };

/**
 * At the edge of the board: under its line, in pixels. The two lines from Auckland are steep, so there one name stands over
 * its line, in board units, and the other one under both, in the corner. Each lies so many pixels inside the edge, clear of
 * the frame.
 */
const BOARD_NAME_GAP = { under: 17, above: 26, inside: 12 };

/** How far from a name at the edge a press still finds it. */
const PRESS_MARGIN = 16;

export function contentsOf(
    { pieces, seats, seat: own, stations }: Match,
    cityId: string,
): Contents {
    return {
        fevers: pieces[cityId] ?? {},
        pawns: seats
            .flatMap((seat, index) => (seat.cityId === cityId ? [index] : []))
            .toSorted((a, b) => Number(b === own) - Number(a === own)),
        hasStation: stations.includes(cityId),
    };
}

/** Whether the pieces stand one by one, and else each fever is one object with its number. */
export function showsEachPiece(
    { fevers, pawns, hasStation }: Contents,
    scale: number,
): boolean {
    const count = FEVERS.reduce((sum, fever) => sum + (fevers[fever] ?? 0), 0);

    return (
        scale >= CLOSE_SCALE &&
        count <= 3 &&
        count + Number(pawns.length > 0) + Number(hasStation) <= ROOM
    );
}

/**
 * What stands where in a city, in board units from its middle and from the back to the front. The places are such that two
 * cities never touch, whatever is in them. One that counts has fixed places: Ember top left, Glass top right, Moss bottom
 * left and Static bottom right, or in that order beside each other. The own pawn stands in front, and there it is the
 * largest.
 */
export function cityLayout(
    contents: Contents,
    scale: number,
): { things: Thing[]; grounds: GroundPlace[] } {
    const { fevers, pawns, hasStation } = contents;
    const here = FEVERS.filter((fever) => (fevers[fever] ?? 0) > 0);

    if (here.length === 0) {
        return { things: withoutFevers(contents, scale), grounds: [] };
    }

    if (!showsEachPiece(contents, scale)) {
        return counted(contents, here, scale);
    }

    const pieces = here.flatMap((fever) =>
        Array.from({ length: fevers[fever]! }, () => fever),
    );
    const total = pieces.length + Number(pawns.length > 0) + Number(hasStation);
    const places = SINGLES[total - 1];
    const things = pieces.map((kind, which): Thing => ({
        kind,
        which,
        place: places[which],
    }));

    if (hasStation) {
        things.push({ kind: 'station', which: 0, place: places[total - 1] });
    }

    const row = pawns.length > 0 ? together(places[pieces.length], pawns) : [];
    const isBehind = ({ place }: Thing) =>
        row.length === 0 || place[3] <= row[0].place[3];

    things.sort(fromTheBack);

    return {
        things: [
            ...things.filter(isBehind),
            ...row,
            ...things.filter((thing) => !isBehind(thing)),
        ],
        grounds:
            here.length === 1 && pieces.length === 3
                ? [{ fever: here[0], x: 0, y: total === 3 ? 8 : 3, reach: 51 }]
                : [],
    };
}

const fromTheBack = (one: Thing, other: Thing) => one.place[3] - other.place[3];

/** On both sides of the disc: the own pawn to the right and the others to the left, or a station there and all pawns to the right. */
function withoutFevers(
    { pawns, hasStation }: Contents,
    scale: number,
): Thing[] {
    const { left, right } = besideDisc(scale);
    const station = (place: Sides): Thing => ({
        kind: 'station',
        which: 0,
        place,
    });

    if (hasStation) {
        return pawns.length > 0
            ? [station(left), ...together(right, pawns)]
            : [station(right)];
    }

    return [
        ...together(left, pawns.slice(1)),
        ...together(right, pawns.slice(0, 1)),
    ];
}

/** The pawns that share one place, the own one to the left in front. From three on there are two rows. */
function together([left, top, right, bottom]: Sides, pawns: number[]): Thing[] {
    const pawn = (index: number, place: Sides): Thing => ({
        kind: 'pawn',
        which: pawns[index],
        place,
    });

    if (pawns.length < 2) {
        return pawns.map((_, index) => pawn(index, [left, top, right, bottom]));
    }

    if (pawns.length === 2) {
        const width = (right - left) / 1.7;

        return [
            pawn(1, [right - width, top, right, bottom]),
            pawn(0, [left, top, left + width, bottom]),
        ];
    }

    const width = (right - left) / 2.1;
    const step = 0.72 * width;
    const height = bottom - top;
    const behind = pawns.slice(2).map((_, index) => {
        const end = right - (pawns.length - 3 - index) * step;

        return pawn(index + 2, [end - width, top, end, top + 0.8 * height]);
    });
    const front = [1, 0].map((index) =>
        pawn(index, [
            left + index * step,
            top + 0.2 * height,
            left + index * step + width,
            bottom,
        ]),
    );

    return [...behind, ...front];
}

/** A row in front of the fevers, the others half behind the own one. */
function inFront(
    pawns: number[],
    left: number,
    right: number,
    bottom: number,
): Thing[] {
    const own = { width: 27, height: 45 };
    const other = { width: 21, height: 36 };
    const covered = 8;
    const others = pawns.length - 1;
    const step =
        others > 1
            ? Math.min(
                  17,
                  (right - left - own.width - other.width + covered) /
                      (others - 1),
              )
            : 17;
    const width =
        others > 0
            ? own.width - covered + other.width + step * (others - 1)
            : own.width;
    const start = left <= -40 ? left : (left + right - width) / 2;

    return pawns
        .map((which, index): Thing => {
            const { width, height } = index === 0 ? own : other;
            const from =
                index === 0
                    ? start
                    : start + own.width - covered + (index - 1) * step;
            const foot = index === 0 ? bottom : bottom - 3;

            return {
                kind: 'pawn',
                which,
                place: [from, foot - height, from + width, foot],
            };
        })
        .toReversed();
}

/** Each fever as one object with its number, and the pawns in front. */
function counted(
    { fevers, pawns, hasStation }: Contents,
    here: Fever[],
    scale: number,
): { things: Thing[]; grounds: GroundPlace[] } {
    const things: Thing[] = [];
    const grounds: GroundPlace[] = [];
    const smallest = LEAST_NUMBER / scale;

    /** The object, and its number over the lower or upper part of that side. */
    function add(
        fever: Fever,
        place: Sides,
        {
            side = 'right',
            isHigh = false,
            least = 0,
        }: { side?: 'left' | 'right'; isHigh?: boolean; least?: number } = {},
    ) {
        const [left, top, right, bottom] = place;
        const count = fevers[fever]!;
        const size = Math.max(least, smallest);
        const [width, height] = [DIGIT.width * size, DIGIT.height * size];

        things.push({
            kind: fever,
            which: 0,
            place:
                side === 'right'
                    ? [
                          left,
                          top,
                          Math.max(left + 12, right - 0.3 * width),
                          bottom,
                      ]
                    : [
                          Math.min(right - 12, left + 0.3 * width),
                          top,
                          right,
                          bottom,
                      ],
            number: {
                count,
                x: side === 'right' ? right - width / 2 : left + width / 2,
                y: isHigh ? top + height / 2 + 1 : bottom - height / 2,
                size,
            },
        });

        if (count === 3) {
            const reach = Math.min(
                (right - left) / 2 + 1,
                (0.45 * (bottom - top)) / SPREAD,
            );

            grounds.push({
                fever,
                x: (left + right) / 2,
                y: bottom - 0.92 * reach * SPREAD,
                reach,
            });
        }
    }

    const [, top, right, bottom] = COUNTED;
    let [left] = COUNTED;
    const hasPawns = pawns.length > 0;

    if (!hasPawns && (here.length === 1 || (here.length === 2 && hasStation))) {
        const places = hasStation ? SINGLES[here.length] : [COUNTED];

        here.forEach((fever, index) =>
            add(fever, places[index], { least: hasStation ? 34 : 42 }),
        );

        if (hasStation) {
            things.push({
                kind: 'station',
                which: 0,
                place: places[here.length],
            });
        }
    } else if (!hasPawns && here.length === 2) {
        // Beside each other, with the numbers under them.
        const size = Math.max(38, smallest);

        here.forEach((fever, index) => {
            const from = left + 45 * index;
            const x = from + 22.5;
            const count = fevers[fever]!;

            things.push({
                kind: fever,
                which: 0,
                place: [from + 1, top, from + 44, bottom - 0.62 * size],
                number: { count, x, y: bottom - 0.36 * size, size },
            });

            if (count === 3) {
                grounds.push({
                    fever,
                    x,
                    y: bottom - 0.62 * size - 11,
                    reach: 23,
                });
            }
        });
    } else {
        if (hasStation) {
            // A column of its own, behind the pawns if there are any.
            const width = here.length > 2 ? 26 : 30;

            things.push({
                kind: 'station',
                which: 0,
                place: [
                    left,
                    hasPawns ? top : top + 14,
                    left + width,
                    bottom - 14,
                ],
            });
            left += width + 1;
        }

        const width = right - left;

        if (hasPawns && here.length <= 2) {
            // The numbers stand high, where no pawn covers them.
            const each = width / here.length;
            const push = here.length === 1 && !hasStation ? 16 : 0;

            here.forEach((fever, index) => {
                const from = left + index * each;

                add(fever, [from + push, top, from + each - 1, 12], {
                    isHigh: true,
                    least: 34,
                });
            });
        } else {
            // With pawns in front the numbers stand outside, and all of it is lower. Two of them over each other need room.
            const high = Math.max(28, Math.min(35, 10.6 / scale));
            const start = hasPawns ? Math.min(top, 22 - 2 * high) : top;
            const row = hasPawns ? high : (bottom - top) / 2;

            here.forEach((fever) => {
                const index = FEVERS.indexOf(fever);
                const isLeft = index % 2 === 0;
                const x = isLeft ? left : left + width / 2;
                const y = index < 2 ? start : start + row;

                add(
                    fever,
                    [x + 0.5, y + 0.5, x + width / 2 - 0.5, y + row - 0.5],
                    { side: hasPawns && isLeft ? 'left' : 'right' },
                );
            });
        }
    }

    things.sort(fromTheBack);

    if (hasPawns) {
        things.push(
            ...(here.length === 1 && !hasStation
                ? inFront(pawns, -45, 24, 31)
                : inFront(pawns, -29, 30, 42)),
        );
    }

    return { things, grounds };
}

/** What every city shows at this scale. */
export function cityPictures(
    { match, map }: Pick<Table, 'match' | 'map'>,
    scale: number,
): Map<string, CityPicture> {
    return new Map(
        map.cities.map(({ id }) => {
            const { things, grounds } = cityLayout(
                contentsOf(match, id),
                scale,
            );
            const objects = withRoleDiscs(
                things.map((thing) =>
                    placedThing(thing, map.sheet, match.cured, scale),
                ),
            );

            return [
                id,
                {
                    grounds: grounds.map((ground) =>
                        placedGround(ground, map.sheet, match.cured, scale),
                    ),
                    objects,
                    box: union([
                        boxOf(DOT, scale),
                        ...objects.flatMap(({ body, number }) =>
                            number ? [body, numberBox(number)] : [body],
                        ),
                    ]),
                },
            ];
        }),
    );
}

function placedThing(
    { kind, which, place, number }: Thing,
    sheet: ObjectSheet,
    cured: Fever[],
    scale: number,
): PlacedObject {
    const name = kind === 'station' ? kind : `${nameOf(kind, cured)}-${which}`;
    const [left, top, right, bottom] = sheet.objects[name].body;
    const size = Math.min(
        (place[2] - place[0]) / (right - left),
        (place[3] - place[1]) / (bottom - top),
    );

    return {
        ...placed(sheet, name, kind, size * scale, {
            x: ((place[0] + place[2] - size * (left + right)) / 2) * scale,
            y: (place[3] - size * bottom) * scale,
        }),
        which,
        ...(number && {
            number: {
                count: number.count,
                x: number.x * scale,
                y: number.y * scale,
                size: number.size * scale,
            },
        }),
    };
}

/** Gives each pawn its disc where that is not covered: by what stands in front of the pawn, or by a number, which lies over all. */
function withRoleDiscs(objects: PlacedObject[]): PlacedObject[] {
    const numbers = objects.flatMap(({ number }) =>
        number ? [numberBox(number)] : [],
    );

    return objects.map((object, index) =>
        object.kind === 'pawn'
            ? {
                  ...object,
                  roleDisc: roleDiscOn(object, [
                      ...objects.slice(index + 1).map(({ body }) => body),
                      ...numbers,
                  ]),
              }
            : object,
    );
}

/** As low on the pawn and as near its middle as it gets, in the largest part under the head that nothing covers. */
function roleDiscOn(
    { body, which }: PlacedObject,
    covers: Box[],
): RoleDiscPlace | undefined {
    const height = body.bottom - body.top;
    const widthIn = ({ left, right, top, bottom }: Box) =>
        Math.min(right - left, bottom - top);
    const [room] = covers
        .reduce(
            (rooms, cover) => rooms.flatMap((one) => beside(one, cover)),
            [{ ...body, top: body.top + HEADS[which] * height }],
        )
        .toSorted((a, b) => widthIn(b) - widthIn(a));
    const size = Math.min(
        widthIn(room),
        Math.max(ROLE_DISC.least, ROLE_DISC.share * height),
    );

    return size < ROLE_DISC.least
        ? undefined
        : {
              x: Math.min(
                  Math.max((body.left + body.right) / 2, room.left + size / 2),
                  room.right - size / 2,
              ),
              y: room.bottom - size / 2,
              size,
          };
}

/** What is left of a box on each side of one that lies over it. A side without anything left has a width or height under 0. */
function beside(box: Box, cover: Box): Box[] {
    const isApart =
        cover.left >= box.right ||
        cover.right <= box.left ||
        cover.top >= box.bottom ||
        cover.bottom <= box.top;

    return isApart
        ? [box]
        : [
              { ...box, right: cover.left },
              { ...box, left: cover.right },
              { ...box, bottom: cover.top },
              { ...box, top: cover.bottom },
          ];
}

function placedGround(
    { fever, x, y, reach }: GroundPlace,
    sheet: ObjectSheet,
    cured: Fever[],
    scale: number,
): PlacedObject {
    const name = `${nameOf(fever, cured)}-ground`;
    const [left, top, right, bottom] = sheet.objects[name].body;
    const size = (2 * reach) / (right - left);

    return placed(sheet, name, fever, size * scale, {
        x: (x - (size * (left + right)) / 2) * scale,
        y: (y - (size * (top + bottom)) / 2) * scale,
    });
}

function placed(
    { objects }: ObjectSheet,
    name: string,
    kind: Kind,
    size: number,
    { x, y }: Point,
): PlacedObject {
    const [left, top, right, bottom] = objects[name].body;

    return {
        name,
        kind,
        which: 0,
        size,
        x,
        y,
        body: {
            left: x + size * left,
            right: x + size * right,
            top: y + size * top,
            bottom: y + size * bottom,
        },
    };
}

function nameOf(kind: Kind, cured: Fever[]): string {
    return cured.some((fever) => fever === kind) ? `${kind}-cured` : kind;
}

function boxOf([left, top, right, bottom]: Sides, scale: number): Box {
    return {
        left: left * scale,
        right: right * scale,
        top: top * scale,
        bottom: bottom * scale,
    };
}

export function numberBox({ x, y, size }: CountPlace): Box {
    const [across, down] = [
        (DIGIT.width * size) / 2,
        (DIGIT.height * size) / 2,
    ];

    return {
        left: x - across,
        right: x + across,
        top: y - down,
        bottom: y + down,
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
 * Where each name at the edge starts, or ends to the right, and its middle, in pixels on the board. They are so far from
 * their lines that what stands in Anchorage, Sapporo, Brisbane or Auckland has room.
 */
export function edgeNamePlaces(
    map: WorldMap,
    scale: number,
    part: BoardPart = BOARD,
): (EdgeName & { middle: number })[] {
    const names = edgeNames(map, part);
    const isBoard = part === BOARD;
    const inside = isBoard ? BOARD_NAME_GAP.inside : 2;

    return names.map((name) => {
        const x = name.x * scale + (name.side === 'left' ? inside : -inside);
        const near = names.filter(
            ({ side, y }) => side === name.side && Math.abs(y - name.y) < 100,
        );
        const others = near.filter(({ y }) => y !== name.y);

        if (name.side === 'left' || (isBoard && others.length === 0)) {
            const { under } = isBoard ? BOARD_NAME_GAP : EDGE_NAME_GAP;

            return { ...name, x, middle: name.y * scale + under };
        }

        const isUpper = others.every(({ y }) => y > name.y);

        if (isBoard) {
            const middle = isUpper
                ? (name.y - BOARD_NAME_GAP.above) * scale
                : BOARD.height * scale - inside;

            return { ...name, x, middle };
        }

        // Over both lines, one name over the other.
        const top = Math.min(...near.map(({ y }) => y));

        return {
            ...name,
            x,
            middle:
                top * scale -
                EDGE_NAME_GAP.over -
                (isUpper ? others.length : 0) * NAME_LINE,
        };
    });
}

/**
 * The cities that a press may mean, by ID. `press` is in board units. On an object, its number or the broken ground it is
 * that city alone, also far from its middle. A name at the edge counts while the names show.
 */
export function pressedCities(
    { match, map }: Pick<Table, 'match' | 'map'>,
    press: Point,
    scale: number,
    part: BoardPart = BOARD,
): string[] {
    const pictures = cityPictures({ match, map }, scale);
    const pressed = map.cities.find((city) =>
        isOn(pictures.get(city.id)!, {
            x: (press.x - city.x) * scale,
            y: (press.y - city.y) * scale,
        }),
    );

    if (pressed) {
        return [pressed.id];
    }

    const near = citiesNear(map.cities, press, scale).map(({ id }) => id);
    const [x, y] = [press.x * scale, press.y * scale];
    const atEdge = !showsNames(scale)
        ? []
        : edgeNamePlaces(map, scale, part)
              .filter(({ cityId, side, x: start, middle }) => {
                  const { length } = cityName(
                      map.cities.find(({ id }) => id === cityId)!,
                  );
                  const along = side === 'left' ? x - start : start - x;

                  return (
                      along < (length + 2) * LETTER + PRESS_MARGIN &&
                      Math.abs(y - middle) <= PRESS_MARGIN
                  );
              })
              .map(({ cityId }) => cityId);

    return [...new Set([...near, ...atEdge])];
}

function isOn({ objects, grounds }: CityPicture, { x, y }: Point): boolean {
    const isIn = ({ left, right, top, bottom }: Box) =>
        x >= left && x <= right && y >= top && y <= bottom;

    return (
        objects.some(
            ({ body, number }) =>
                isIn(body) || (number !== undefined && isIn(numberBox(number))),
        ) ||
        // Round, so that its corners do not reach into another city.
        grounds.some(
            ({ body: { left, right, top, bottom } }) =>
                Math.hypot(
                    (2 * x - left - right) / (right - left),
                    (2 * y - top - bottom) / (bottom - top),
                ) <= 1,
        )
    );
}
