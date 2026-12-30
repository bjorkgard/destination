import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import type { Match } from '../types';
import { PLACES } from './board-places';
import {
    LARGEST,
    NAME_LINE,
    cityPictures,
    edgeNamePlaces,
    numberBox,
} from './city-picture';
import {
    BOARD,
    MIDDLE,
    citiesNear,
    edgeNames,
    linkPaths,
    namePlace,
    pictureOf,
    placeOnBoard,
    showsNames,
    wholeScale,
} from './map-view';
import type { Box, Point } from './map-view';
import { saved } from './saved.test-helper';

const { map } = saved('start');
const SWEDISH = JSON.parse(readFileSync('lang/sv.json', 'utf8')) as Record<
    string,
    string
>;
const city = (id: string) => map.cities.find((one) => one.id === id)!;

describe('the map', () => {
    it.each([
        ['1440 x 900', { width: 1068, height: 712 }, BOARD, 0.791],
        ['1366 x 768', { width: 870, height: 580 }, BOARD, 0.644],
        ['1024 x 768', { width: 664, height: 500 }, MIDDLE, 0.553],
        ['360 x 640', { width: 360, height: 276 }, MIDDLE, 0.3],
    ])('shows whole at %s', (_, size, part, scale) => {
        expect(wholeScale(size, part)).toBeCloseTo(scale, 3);
    });

    it.each([
        ['the whole board', BOARD],
        ['its middle in a small window', MIDDLE],
    ])('has every city inside %s, whatever stands in it', (_, part) => {
        const [left, top, right, bottom] = LARGEST;

        expect(
            map.cities
                .filter(
                    ({ x, y }) =>
                        x + left < part.left ||
                        x + right > part.left + part.width ||
                        y + top < 0 ||
                        y + bottom > part.height,
                )
                .map(({ id }) => id),
        ).toEqual([]);
    });

    it('has 48 cities and 90 links, three of them with both ends at the edge', () => {
        const paths = map.links.map((link) => linkPaths(link, map));

        expect(map.cities).toHaveLength(48);
        expect(paths).toHaveLength(90);
        expect(paths.filter((parts) => parts.length === 2)).toHaveLength(3);
        expect(paths.filter((parts) => parts.length === 1)).toHaveLength(87);
    });

    it('draws a straight link, the curve and a link over the edge', () => {
        const pathsOf = (from: string, to: string) =>
            linkPaths(
                map.links.find((link) => link.from === from && link.to === to)!,
                map,
            );

        expect(pathsOf('vancouver', 'denver')).toEqual(['M140 223L213 308']);
        expect(pathsOf('vancouver', 'panama-city')).toEqual([
            'M140 223Q70 431.5 290 520',
        ]);
        expect(pathsOf('anchorage', 'sapporo')).toEqual([
            'M62 102L-75 139.6',
            'M1060 274L1275 247.9',
        ]);
    });

    it.each([
        ['of the board', BOARD, [139.6, 247.9, 316.7, 701, 655.1, 791.6]],
        ['of its middle', MIDDLE, [119, 257, 284, 776, 649, 817]],
    ])('names the other city at each edge %s', (_, part, heights) => {
        const names = edgeNames(map, part);

        expect(names.map(({ cityId, side }) => [side, cityId])).toEqual([
            ['left', 'sapporo'],
            ['right', 'anchorage'],
            ['left', 'auckland'],
            ['right', 'vancouver'],
            ['left', 'auckland'],
            ['right', 'guayaquil'],
        ]);
        expect(names.map(({ y }) => y)).toEqual(heights);
    });
});

describe('the places for cards, tracks and fevers', () => {
    const places = Object.entries(PLACES);
    /** At 1143 x 710 px, the smallest window with places. */
    const LEAST_SCALE = 0.58;

    it.each(places)(
        '%s: inside the board, and large enough for a finger',
        (_, { x, y, width, height }) => {
            expect(x).toBeGreaterThan(BOARD.left);
            expect(x + width).toBeLessThan(BOARD.left + BOARD.width);
            expect(y).toBeGreaterThan(0);
            expect(y + height).toBeLessThan(BOARD.height);
            expect(
                Math.min(width, height) * LEAST_SCALE,
            ).toBeGreaterThanOrEqual(44);
        },
    );

    it.each(places)(
        '%s: clear of every route and of what stands in a full city',
        (_, { x, y, width, height }) => {
            const [left, top, right, bottom] = LARGEST;
            const from = (at: Point) =>
                Math.hypot(
                    Math.max(x - at.x, 0, at.x - x - width),
                    Math.max(y - at.y, 0, at.y - y - height),
                );
            const routes = map.links.flatMap((link) =>
                linkPaths(link, map).flatMap(alongPath),
            );

            expect(Math.min(...routes.map(from))).toBeGreaterThan(16);
            expect(
                map.cities
                    .filter(
                        (one) =>
                            one.x + left < x + width &&
                            one.x + right > x &&
                            one.y + top < y + height &&
                            one.y + bottom > y,
                    )
                    .map(({ id }) => id),
            ).toEqual([]);
        },
    );
});

/** Points along a line or a curve of a link, a hundredth apart. */
function alongPath(path: string): Point[] {
    const numbers = path.match(/-?[\d.]+/g)!.map(Number);
    const [x, y] = numbers;
    const [endX, endY] = numbers.slice(-2);
    const [overX, overY] =
        numbers.length === 6
            ? numbers.slice(2, 4)
            : [(x + endX) / 2, (y + endY) / 2];

    return Array.from({ length: 101 }, (_, step) => {
        const at = step / 100;
        const mix = (from: number, over: number, to: number) =>
            (1 - at) ** 2 * from + 2 * at * (1 - at) * over + at ** 2 * to;

        return { x: mix(x, overX, endX), y: mix(y, overY, endY) };
    });
}

describe('the names', () => {
    it('show from the scale where all of them have room', () => {
        expect(showsNames(0.55)).toBe(true);
        expect(showsNames(0.549)).toBe(false);
        expect(showsNames(0.336)).toBe(false);
    });

    it('stand outside the box of the city, pushed along its side', () => {
        const box = { left: -10, right: 20, top: -8, bottom: 12 };
        const name = { width: 40, height: 13 };
        const at = (side: 'n' | 'e' | 's' | 'w', push: number) =>
            namePlace({ side, push }, box, name);

        expect(at('n', 0.5)).toEqual({ left: -20, top: -23 });
        expect(at('s', 0.05)).toEqual({ left: -2, top: 14 });
        // At the middle of the box, and at its upper part.
        expect(at('e', 0.5)).toEqual({ left: 23.5, top: -4.5 });
        expect(at('w', 1)).toEqual({ left: -53.5, top: -17 });
    });

    /** As widthOnMap in MapPictureTest.php: in em, and never less than drawn. */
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
    const widthOf = (name: string) =>
        Array.from(name).reduce(
            (sum, letter) =>
                sum +
                12 *
                    (LETTERS.find(([letters]) =>
                        letters.includes(letter),
                    )?.[1] ?? 0.9),
            0,
        );
    /** The top of a line has no letter in it. */
    const ABOVE_LETTERS = 1.5;

    /** From real matches, the ones where most other places would fail, and the two that the owner approved. */
    const POSITIONS = JSON.parse(
        readFileSync(
            'tests/Fixtures/Games/FourFevers/crowded-positions.json',
            'utf8',
        ),
    ) as (Pick<Match, 'pieces' | 'stations' | 'cured'> & { seats: string[] })[];

    it.each([
        ['English', 'the whole board', (name: string) => name, BOARD],
        ['English', 'its middle', (name: string) => name, MIDDLE],
        [
            'Swedish',
            'the whole board',
            (name: string) => SWEDISH[name] ?? name,
            BOARD,
        ],
        [
            'Swedish',
            'its middle',
            (name: string) => SWEDISH[name] ?? name,
            MIDDLE,
        ],
    ])(
        'never lie on each other, on what stands in another city or over the edge in %s, on %s',
        (_language, _part, translated, part) => {
            const [start, end] = [part.left, part.left + part.width];
            const faults: string[] = [];
            const meets = (one: Box, other: Box) =>
                one.left < other.right &&
                one.right > other.left &&
                one.top < other.bottom &&
                one.bottom > other.top;

            for (const scale of [0.55, 0.58, 0.6, 0.67, 0.75, 1]) {
                const edges = edgeNamePlaces(map, scale, part).map(
                    ({ cityId, side, x, middle }) => {
                        const width = widthOf(
                            `‹ ${translated(city(cityId).name)}`,
                        );
                        const left = side === 'left' ? x : x - width;

                        return {
                            id: `the edge name ${cityId}`,
                            left,
                            right: left + width,
                            top: middle - NAME_LINE / 2 + ABOVE_LETTERS,
                            bottom: middle + NAME_LINE / 2,
                        };
                    },
                );

                // They have no room, and do not show, in a smaller picture of the board.
                const places =
                    part === BOARD && scale >= 0.58
                        ? Object.entries(PLACES).map(
                              ([id, { x, y, width, height }]) => ({
                                  id,
                                  boxes: [
                                      {
                                          left: x * scale,
                                          right: (x + width) * scale,
                                          top: y * scale,
                                          bottom: (y + height) * scale,
                                      },
                                  ],
                              }),
                          )
                        : [];

                POSITIONS.forEach(({ seats, ...position }, index) => {
                    const match = {
                        ...position,
                        seat: 0,
                        seats: seats.map((cityId) => ({ cityId })),
                    } as Match;
                    const pictures = cityPictures({ match, map }, scale);
                    const at = ({ x, y }: Point, box: Box): Box => ({
                        left: x * scale + box.left,
                        right: x * scale + box.right,
                        top: y * scale + box.top,
                        bottom: y * scale + box.bottom,
                    });
                    const things = map.cities.map((one) => {
                        const { objects, box } = pictures.get(one.id)!;

                        return {
                            id: one.id,
                            boxes: (objects.length === 0
                                ? [box]
                                : objects.flatMap(({ body, number }) =>
                                      number
                                          ? [body, numberBox(number)]
                                          : [body],
                                  )
                            ).map((thing) => at(one, thing)),
                        };
                    });
                    const names = map.cities.map((one) => {
                        const width = widthOf(translated(one.name));
                        const { left, top } = namePlace(
                            one.label,
                            pictures.get(one.id)!.box,
                            { width, height: NAME_LINE },
                        );

                        return {
                            id: one.id,
                            ...at(one, {
                                left,
                                right: left + width,
                                top: top + ABOVE_LETTERS,
                                bottom: top + NAME_LINE,
                            }),
                        };
                    });

                    [...names, ...edges].forEach((name, order, all) => {
                        const met = [
                            ...all
                                .slice(order + 1)
                                .filter((other) => meets(name, other))
                                .map(({ id }) => `the name of ${id}`),
                            ...[...things, ...places]
                                .filter(
                                    ({ id, boxes }) =>
                                        id !== name.id &&
                                        boxes.some((box) => meets(name, box)),
                                )
                                .map(({ id }) => `what stands in ${id}`),
                            ...(name.left < start * scale ||
                            name.top < 0 ||
                            name.right > end * scale ||
                            name.bottom > part.height * scale
                                ? ['the edge']
                                : []),
                        ];

                        faults.push(
                            ...met.map(
                                (what) =>
                                    `position ${index} at ${scale}: ${name.id} on ${what}`,
                            ),
                        );
                    });
                });
            }

            expect(faults).toEqual([]);
        },
    );
});

describe('a press on the map', () => {
    it('is as far from the left edge of what shows as from the corner of the picture', () => {
        expect(placeOnBoard({ x: 30, y: 60 }, 0.6, BOARD)).toEqual({
            x: -25,
            y: 100,
        });
        expect(placeOnBoard({ x: 30, y: 60 }, 0.6, MIDDLE)).toEqual({
            x: 50,
            y: 100,
        });
    });

    it('finds the cities within 22 px, the nearest first', () => {
        const { x, y } = city('kathmandu');
        const near = (scale: number, press: { x: number; y: number }) =>
            citiesNear(map.cities, press, scale).map(({ id }) => id);

        expect(near(0.3, { x: x + 21 / 0.3, y })).toContain('kathmandu');
        expect(near(0.3, { x: x - 23 / 0.3, y })).not.toContain('kathmandu');
        expect(near(1, { x, y })).toEqual(['kathmandu']);
    });

    it('between two cities gives both', () => {
        const [accra, dakar] = [city('accra'), city('dakar')];
        const press = {
            x: (accra.x + 2 * dakar.x) / 3,
            y: (accra.y + 2 * dakar.y) / 3,
        };

        expect(citiesNear(map.cities, press, 0.28).map(({ id }) => id)).toEqual(
            ['dakar', 'accra'],
        );
    });
});

describe('a picked city', () => {
    const phone = { width: 375, height: 300 };
    const [alexandria, athens, chittagong] = [
        city('alexandria'),
        city('athens'),
        city('chittagong'),
    ];

    it('shows with the own one when both fit', () => {
        const picture = pictureOf(athens, alexandria, phone, 0.313);

        expect(picture).toMatchObject({ scale: 0.75, isGoalAlone: false });
        expect(picture.centre).toEqual({
            x: (athens.x + alexandria.x) / 2,
            y: (athens.y + alexandria.y) / 2,
        });
    });

    it('comes no closer than both allow, and shows alone when that is below 0.45', () => {
        const far = { x: athens.x + 600, y: athens.y };
        const tooFar = { x: athens.x + 900, y: athens.y };

        const { scale } = pictureOf(far, athens, phone, 0.313);
        expect(scale).toBeGreaterThanOrEqual(0.45);
        expect(scale).toBeLessThan(0.75);
        expect(pictureOf(tooFar, athens, phone, 0.313)).toEqual({
            scale: 0.75,
            centre: tooFar,
            isGoalAlone: true,
        });
    });

    it('keeps a closer view, and stands alone without another city', () => {
        expect(pictureOf(chittagong, null, phone, 1)).toEqual({
            scale: 1,
            centre: { x: chittagong.x, y: chittagong.y },
            isGoalAlone: true,
        });
    });
});
