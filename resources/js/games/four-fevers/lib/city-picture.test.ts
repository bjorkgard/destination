import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { FEVERS } from '../types';
import type { Fever, Match, Sides } from '../types';
import {
    LARGEST,
    SPREAD,
    cityLayout,
    cityPictures,
    contentsOf,
    edgeNamePlaces,
    numberBox,
    pressedCities,
} from './city-picture';
import type { CityPicture, Contents, GroundPlace } from './city-picture';
import { BOARD, MIDDLE } from './map-view';
import type { Box, Point } from './map-view';
import { saved } from './saved.test-helper';

const start = saved('start');

function pictureOf(
    pieces: Partial<Record<Fever, number>>,
    scale: number,
    changes: Partial<Match> = {},
): CityPicture {
    const table = saved('start', { pieces: { tunis: pieces }, ...changes });

    return cityPictures(table, scale).get('tunis')!;
}

const namesOf = ({ objects }: CityPicture) => objects.map(({ name }) => name);

describe('what stands in a city', () => {
    const [phone, close] = [0.3, 0.75];

    it.each<[string, Partial<Record<Fever, number>>, string[], string[]]>([
        ['nothing', {}, [], []],
        ['one', { moss: 1 }, ['moss-0'], ['moss-0']],
        [
            'three of one fever',
            { moss: 3 },
            ['moss-0'],
            ['moss-2', 'moss-0', 'moss-1'],
        ],
        [
            'three of two fevers',
            { moss: 1, static: 2 },
            ['moss-0', 'static-0'],
            ['static-2', 'moss-0', 'static-1'],
        ],
        [
            'more than three',
            { static: 1, ember: 3, moss: 2 },
            ['ember-0', 'moss-0', 'static-0'],
            ['ember-0', 'moss-0', 'static-0'],
        ],
    ])(
        'is each piece from half scale and else one object for each fever, from the back: %s',
        (_, pieces, onPhone, near) => {
            expect(namesOf(pictureOf(pieces, phone))).toEqual(onPhone);
            expect(namesOf(pictureOf(pieces, 0.499))).toEqual(onPhone);
            expect(namesOf(pictureOf(pieces, 0.5))).toEqual(near);
            expect(namesOf(pictureOf(pieces, close))).toEqual(near);
        },
    );

    it('counts when the pawns and a station leave no place for the pieces', () => {
        const here = { ...start.match.seats[0], cityId: 'tunis' };
        const isCounted = (changes: Partial<Match>) =>
            pictureOf({ moss: 3 }, close, changes).objects.some(
                ({ number }) => number !== undefined,
            );

        expect(isCounted({ seats: [here, here], stations: [] })).toBe(false);
        expect(isCounted({ seats: [here], stations: ['tunis'] })).toBe(true);
    });

    it('has fixed places for four fevers, each with its number', () => {
        const { objects } = pictureOf(
            { static: 1, glass: 2, ember: 3, moss: 2 },
            phone,
        );
        const places = Object.fromEntries(
            objects.map(({ kind, number }) => [
                kind,
                [Math.sign(number!.x), Math.sign(number!.y), number!.count],
            ]),
        );

        // Ember and Glass stand behind, and their numbers above the middle.
        expect(places).toMatchObject({
            ember: [expect.anything(), -1, 3],
            glass: [1, -1, 2],
            moss: [expect.anything(), 1, 2],
            static: [1, 1, 1],
        });
    });

    it('has the own pawn in front of the others, first in the row', () => {
        const seats = start.match.seats.map((seat) => ({
            ...seat,
            cityId: 'tunis',
        }));

        expect(
            contentsOf({ ...start.match, seats, seat: 2 }, 'tunis').pawns,
        ).toEqual([2, 0, 1]);
        expect(
            namesOf(pictureOf({ moss: 1 }, phone, { seats, seat: 2 })).at(-1),
        ).toBe('pawn-2');
    });

    it('never has a number under 12 px, whatever is in the city', () => {
        const seats = start.match.seats.map((seat) => ({
            ...seat,
            cityId: 'tunis',
        }));

        for (const scale of [0.25, 0.3, 0.45, 0.5, 1]) {
            for (const pieces of [
                { moss: 2 },
                { ember: 1, moss: 3 },
                { ember: 3, glass: 3, moss: 3, static: 3 },
            ]) {
                for (const changes of [
                    {},
                    { seats, stations: ['tunis'] },
                ] as Partial<Match>[]) {
                    for (const { number } of pictureOf(pieces, scale, changes)
                        .objects) {
                        expect(number?.size ?? 12).toBeGreaterThanOrEqual(
                            11.999,
                        );
                    }
                }
            }
        }
    });

    it('is inside the box that the name stands outside', () => {
        const { objects, box } = cityPictures(start, phone).get('goteborg')!;

        expect(objects).toHaveLength(4);

        for (const { body, number } of objects) {
            for (const one of number ? [body, numberBox(number)] : [body]) {
                expect(box.left).toBeLessThanOrEqual(one.left);
                expect(box.right).toBeGreaterThanOrEqual(one.right);
                expect(box.top).toBeLessThanOrEqual(one.top);
                expect(box.bottom).toBeGreaterThanOrEqual(one.bottom);
            }
        }
    });
});

describe('a city without fevers', () => {
    /** The symbol on the disc, in board units from the middle of the city. On a phone the disc keeps its size in pixels. */
    const symbolAt = (scale: number) => Math.max(8, (0.62 * 6) / scale - 0.5);

    const cases = [
        [1, false],
        [2, false],
        [3, false],
        [4, false],
        [0, true],
        [1, true],
        [2, true],
        [3, true],
        [4, true],
    ].flatMap(([pawns, hasStation]) =>
        // A phone, both sides of where pieces stand one by one, and a close view.
        [0.3, 0.499, 0.5, 0.75, 1.5].map(
            (scale) => [pawns, hasStation, scale] as [number, boolean, number],
        ),
    );

    function standing(pawns: number, hasStation: boolean, scale: number) {
        const [seat] = start.match.seats;

        return pictureOf({}, scale, {
            seat: 0,
            seats: Array.from({ length: pawns }, () => ({
                ...seat,
                cityId: 'tunis',
            })),
            stations: hasStation ? ['tunis'] : [],
        }).objects;
    }

    it.each(cases)(
        'shows its symbol beside %i pawns, with a station: %s, at %f',
        (pawns, hasStation, scale) => {
            const objects = standing(pawns, hasStation, scale);
            const fromMiddle = ({ left, right, top, bottom }: Box) =>
                Math.hypot(
                    Math.max(left, -right, 0),
                    Math.max(top, -bottom, 0),
                ) / scale;

            expect(objects).toHaveLength(pawns + Number(hasStation));

            for (const { body } of objects) {
                expect(fromMiddle(body)).toBeGreaterThanOrEqual(
                    symbolAt(scale),
                );
            }
        },
    );

    it.each(cases)(
        'has %i pawns, with a station: %s, at %f on the ground that the disc lies on',
        (pawns, hasStation, scale) => {
            const objects = standing(pawns, hasStation, scale);
            // Some stand behind others, but none further away than the disc reaches.
            for (const { y } of objects) {
                expect(Math.abs(y / scale)).toBeLessThanOrEqual(13);
            }
        },
    );

    it('has a lone thing on the same side in every case', () => {
        for (const [pawns, hasStation] of [
            [1, false],
            [0, true],
        ] as const) {
            const [{ body }] = standing(pawns, hasStation, 0.75);

            expect(body.left).toBeGreaterThan(0);
        }
    });

    it('has a station and pawns on one side each', () => {
        for (const pawns of [1, 2, 3, 4]) {
            const sides = standing(pawns, true, 0.75).map(({ kind, body }) => [
                kind,
                body.left > 0,
            ]);

            expect(new Set(sides.map(String))).toEqual(
                new Set(['station,false', 'pawn,true']),
            );
        }
    });

    it('has the own pawn in front, and no other one larger', () => {
        for (const [pawns, hasStation, scale] of cases) {
            const own = standing(pawns, hasStation, scale).at(-1);

            if (pawns === 0) {
                continue;
            }

            expect(own!.name).toBe('pawn-0');

            for (const { kind, size } of standing(pawns, hasStation, scale)) {
                // The four bodies differ a little in shape.
                expect(kind === 'station' || size < 1.07 * own!.size).toBe(
                    true,
                );
            }
        }
    });

    it('keeps its name outside the disc', () => {
        const { box } = pictureOf({}, 0.75);

        expect(Math.max(box.left, box.top)).toBeLessThanOrEqual(-13 * 0.75);
        expect(Math.min(box.right, box.bottom)).toBeGreaterThanOrEqual(
            13 * 0.75,
        );
    });
});

describe('near cities', () => {
    /** The scales of a phone's whole map, both sides of where the pieces stand one by one, and a close map. */
    const SCALES = [0.283, 0.3125, 0.4, 0.5, 0.6, 1.5];

    /** As many pieces of the first fevers. Which ones they are changes little, and four of them take every place. */
    const PIECES = [
        [],
        [1],
        [2],
        [3],
        [1, 1],
        [2, 1],
        [3, 3],
        [1, 1, 1],
        [3, 3, 3],
        [3, 3, 3, 3],
    ];

    const CONTENTS: Contents[] = PIECES.flatMap((counts) =>
        [0, 1, 2, 3, 4].flatMap((pawns) =>
            [false, true].map((hasStation) => ({
                fevers: Object.fromEntries(
                    counts.map((count, index) => [FEVERS[index], count]),
                ),
                pawns: Array.from({ length: pawns }, (_, seat) => seat),
                hasStation,
            })),
        ),
    );

    type Shapes = {
        pawns: number;
        around: Sides;
        boxes: Sides[];
        grounds: GroundPlace[];
    };

    /** In pixels. Göteborg and Riga come this near at the smallest scale, and nobody can see it. */
    const UNSEEN = 0.15;

    /** All that a city covers: each thing as its whole place, the numbers and the broken ground. */
    function shapesOf(contents: Contents, scale: number): Shapes {
        const { things, grounds: whole } = cityLayout(contents, scale);
        const spared = UNSEEN / scale / 2;
        const boxes = things
            .flatMap(({ place, number }): Sides[] => {
                const box = number && numberBox(number);

                return box
                    ? [place, [box.left, box.top, box.right, box.bottom]]
                    : [place];
            })
            .map(([left, top, right, bottom]): Sides => [
                left + spared,
                top + spared,
                right - spared,
                bottom - spared,
            ]);
        const grounds = whole.map((ground) => ({
            ...ground,
            reach: ground.reach - spared,
        }));
        const all = [
            ...boxes,
            ...grounds.map(({ x, y, reach }) => [
                x - reach,
                y - reach * SPREAD,
                x + reach,
                y + reach * SPREAD,
            ]),
        ];

        return {
            pawns: contents.pawns.length,
            around: [
                Math.min(...all.map(([left]) => left)),
                Math.min(...all.map(([, top]) => top)),
                Math.max(...all.map(([, , right]) => right)),
                Math.max(...all.map(([, , , bottom]) => bottom)),
            ],
            boxes,
            grounds,
        };
    }

    /** The other box is that much further to the right and down. */
    const boxesTouch = (
        one: Sides,
        other: Sides,
        right: number,
        down: number,
    ) =>
        one[0] < other[2] + right &&
        one[2] > other[0] + right &&
        one[1] < other[3] + down &&
        one[3] > other[1] + down;

    /** Broken ground is round when the board is drawn that much higher. */
    const groundTouches = (
        { x, y, reach }: GroundPlace,
        [left, top, right, bottom]: Sides,
    ) =>
        Math.hypot(
            x - Math.min(Math.max(x, left), right),
            (y - Math.min(Math.max(y, top), bottom)) / SPREAD,
        ) < reach;

    function touches(one: Shapes, other: Shapes, x: number, y: number) {
        return (
            boxesTouch(one.around, other.around, x, y) &&
            (one.boxes.some((box) =>
                other.boxes.some((beside) => boxesTouch(box, beside, x, y)),
            ) ||
                one.grounds.some((ground) => {
                    const from = {
                        ...ground,
                        x: ground.x - x,
                        y: ground.y - y,
                    };

                    return (
                        other.boxes.some((box) => groundTouches(from, box)) ||
                        other.grounds.some(
                            (beside) =>
                                Math.hypot(
                                    from.x - beside.x,
                                    (from.y - beside.y) / SPREAD,
                                ) <
                                from.reach + beside.reach,
                        )
                    );
                }) ||
                other.grounds.some((ground) => {
                    const from = {
                        ...ground,
                        x: ground.x + x,
                        y: ground.y + y,
                    };

                    return one.boxes.some((box) => groundTouches(from, box));
                }))
        );
    }

    it('are never larger than the box that the map keeps names clear of', () => {
        const all = SCALES.flatMap((scale) =>
            CONTENTS.flatMap((contents) => shapesOf(contents, scale).boxes),
        );

        // Rounded, since shapesOf spares a part of a pixel.
        expect([
            Math.round(Math.min(...all.map(([left]) => left))),
            Math.round(Math.min(...all.map(([, top]) => top))),
            Math.round(Math.max(...all.map(([, , right]) => right))),
            Math.round(Math.max(...all.map(([, , , bottom]) => bottom))),
        ]).toEqual(LARGEST);
    });

    it('never touch, whatever is in them', () => {
        const { cities } = start.map;
        const pairs = cities.flatMap((one, index) =>
            cities
                .slice(index + 1)
                .map((other) => ({
                    ids: `${one.id} ${other.id}`,
                    x: other.x - one.x,
                    y: other.y - one.y,
                }))
                .filter(({ x, y }) => Math.abs(x) < 125 && Math.abs(y) < 125),
        );
        const found: string[] = [];
        let tried = 0;

        for (const scale of SCALES) {
            const shapes = CONTENTS.map((contents) =>
                shapesOf(contents, scale),
            );

            for (const { ids, x, y } of pairs) {
                shapes.forEach((one, first) =>
                    shapes.forEach((other, second) => {
                        // There are only four pawns.
                        if (one.pawns + other.pawns > 4) {
                            return;
                        }

                        tried++;

                        if (touches(one, other, x, y)) {
                            found.push(
                                `${scale} ${ids} ${JSON.stringify([CONTENTS[first], CONTENTS[second]])}`,
                            );
                        }
                    }),
                );
            }
        }

        expect(found.slice(0, 12)).toEqual([]);
        expect(tried).toBeGreaterThan(2_000_000);
    });
});

describe('a press', () => {
    const [phone, close] = [0.3, 0.75];
    const cityAt = (id: string) =>
        start.map.cities.find((city) => city.id === id)!;
    /** So many pixels from the middle of a city. */
    const from = (id: string, { x, y }: Point, scale: number): Point => ({
        x: cityAt(id).x + x / scale,
        y: cityAt(id).y + y / scale,
    });

    it('on a city finds it, and on the sea nothing', () => {
        expect(pressedCities(start, cityAt('perth'), 1)).toEqual(['perth']);
        expect(pressedCities(start, { x: 600, y: 890 }, 1)).toEqual([]);
    });

    it('between two cities finds both', () => {
        const table = saved('start', { pieces: {} });
        const [accra, dakar] = [cityAt('accra'), cityAt('dakar')];

        expect(
            pressedCities(
                table,
                { x: (accra.x + dakar.x) / 2, y: (accra.y + dakar.y) / 2 },
                phone,
            ).toSorted(),
        ).toEqual(['accra', 'dakar']);
    });

    it('on the tip of the tallest object finds its city, and nothing without the object', () => {
        const pieces = { tunis: { ember: 1, glass: 1, moss: 1 } };
        const table = saved('start', {
            pieces,
            stations: ['tunis'],
            seats: start.match.seats.map((seat) => ({
                ...seat,
                cityId: 'tunis',
            })),
        });
        const { objects } = cityPictures(table, 1.5).get('tunis')!;
        const { body } = objects.reduce((one, other) =>
            other.body.top < one.body.top ? other : one,
        );
        const tip = { x: (body.left + body.right) / 2, y: body.top + 1 };
        const press = from('tunis', tip, 1.5);

        expect(Math.hypot(tip.x, tip.y)).toBeGreaterThan(22);
        expect(pressedCities(table, press, 1.5)).toEqual(['tunis']);
        expect(
            pressedCities(
                saved('start', { pieces: {}, stations: [] }),
                press,
                1.5,
            ),
        ).toEqual([]);
    });

    it('on a number finds its city far from the dot too', () => {
        const table = saved('start', {
            pieces: { tunis: { ember: 2, glass: 2, moss: 2, static: 2 } },
        });
        const far = cityPictures(table, 1.5)
            .get('tunis')!
            .objects.map(({ number }) => number!)
            .filter(({ x, y }) => Math.hypot(x, y) > 22);

        expect(far).not.toEqual([]);

        for (const number of far) {
            expect(
                pressedCities(table, from('tunis', number, 1.5), 1.5),
            ).toEqual(['tunis']);
        }
    });

    it.each([
        ['an object', 'object'],
        ['its number', 'number'],
        ['the broken ground', 'ground'],
    ])('on %s means its city alone, also with another one near', (_, what) => {
        const pieces = Object.fromEntries(
            start.map.cities.map(({ id }) => [id, { moss: 3 }]),
        );
        const table = saved('start', { pieces, seats: [], stations: [] });

        for (const { id } of start.map.cities) {
            const {
                objects: [{ body, number }],
                grounds: [ground],
            } = cityPictures(table, phone).get(id)!;
            const at =
                what === 'number'
                    ? number!
                    : what === 'object'
                      ? {
                            x: (body.left + body.right) / 2,
                            y: (body.top + body.bottom) / 2,
                        }
                      : {
                            x: ground.body.left + 0.5,
                            y: (ground.body.top + ground.body.bottom) / 2,
                        };

            expect(pressedCities(table, from(id, at, phone), phone)).toEqual([
                id,
            ]);
        }
    });

    it('beside every object keeps the rule of the near cities', () => {
        const table = saved('start', { pieces: { tunis: { moss: 1 } } });
        const press = (right: number) =>
            pressedCities(
                table,
                from('tunis', { x: right, y: 0 }, close),
                close,
            );

        expect(press(-21)).toEqual(['tunis']);
        expect(press(-23)).toEqual([]);
    });

    // The map at 1366 x 768 and at 1280 x 720, when the seats have moved out of the height that it takes.
    it.each([0.653, 0.6])(
        'on each of the six names at the edge is a press on that city alone, at %f',
        (scale) => {
            for (const { cityId, side, x, middle } of edgeNamePlaces(
                start.map,
                scale,
                BOARD,
            )) {
                const { length } = cityAt(cityId).name;

                // On its first letter, in its middle and on its last.
                for (const along of [4, 3.2 * length, 6 * length]) {
                    expect(
                        pressedCities(
                            start,
                            {
                                x:
                                    (side === 'left' ? x + along : x - along) /
                                    scale,
                                y: middle / scale,
                            },
                            scale,
                        ),
                    ).toEqual([cityId]);
                }
            }
        },
    );

    it('on a name at the edge of the middle is a press on that city too', () => {
        // Under the line from Anchorage, and over the two lines from Auckland.
        expect(pressedCities(start, { x: 40, y: 139 }, 0.7, MIDDLE)).toContain(
            'sapporo',
        );
        expect(
            pressedCities(start, { x: 1160, y: 701 }, 0.7, MIDDLE).toSorted(),
        ).toEqual(['guayaquil', 'vancouver']);
    });
});

describe('the disc with the symbol of a role', () => {
    /** Two windows with the whole board: 1143 x 710 and 1440 x 900 px. */
    const WHOLE = [0.58, 0.79];
    /** How far down the head of each seat reaches, measured on the sheet. */
    const HEADS = [0.41, 0.54, 0.575, 0.48];

    const crowded = JSON.parse(
        readFileSync(
            'tests/Fixtures/Games/FourFevers/crowded-positions.json',
            'utf8',
        ),
    ) as (Pick<Match, 'pieces' | 'stations' | 'cured'> & { seats: string[] })[];

    const inCities = (
        cityIds: string[],
        changes: Partial<Match> = {},
    ): Match => ({
        ...start.match,
        pieces: {},
        stations: [],
        ...changes,
        seats: cityIds.map((cityId, seat) => ({
            ...start.match.seats[seat % 3],
            cityId,
        })),
    });

    /** The seats that show one, from the back to the front, and what is wrong with any of them. */
    function discsOf(match: Match, scale: number) {
        const pictures = cityPictures({ match, map: start.map }, scale);
        const shown: number[] = [];
        const faults: string[] = [];

        for (const [cityId, { objects }] of pictures) {
            const numbers = objects.flatMap(({ number }) =>
                number ? [numberBox(number)] : [],
            );

            objects.forEach(({ kind, which, body, roleDisc }, index) => {
                if (roleDisc === undefined) {
                    return;
                }

                const { x, y, size } = roleDisc;
                const radius = size / 2;
                const head = body.top + HEADS[which] * (body.bottom - body.top);
                const covers = [
                    ...objects.slice(index + 1).map((other) => other.body),
                    ...numbers,
                ].filter(
                    ({ left, right, top, bottom }) =>
                        Math.hypot(
                            Math.max(left - x, 0, x - right),
                            Math.max(top - y, 0, y - bottom),
                        ) <
                        radius - 0.001,
                );

                shown.push(which);
                faults.push(
                    ...[
                        kind !== 'pawn' && 'not on a pawn',
                        size < 14 && 'too small',
                        (x - radius < body.left - 0.001 ||
                            x + radius > body.right + 0.001 ||
                            y + radius > body.bottom + 0.001) &&
                            'outside its pawn',
                        y - radius < head && 'on the head',
                        covers.length > 0 && 'covered',
                    ]
                        .filter((fault) => fault !== false)
                        .map((fault) => `${which} in ${cityId}: ${fault}`),
                );
            });
        }

        return { shown, faults };
    }

    it.each([...WHOLE, 1, 1.5, 2.2])(
        'is whole and clear of the head and of what lies in front, in every crowded position at %s',
        (scale) => {
            const all = crowded.map(({ seats, ...position }) =>
                discsOf(inCities(seats, position), scale),
            );

            expect(crowded).toHaveLength(24);
            expect(all.flatMap(({ faults }) => faults)).toEqual([]);
            expect(all.flatMap(({ shown }) => shown)).not.toEqual([]);
        },
    );

    it.each<[number, number[]]>([
        [0.58, []],
        [0.79, []],
        [1, [0]],
        // One of the back row too. The other has both of the front over it.
        [2.2, [3, 1, 0]],
    ])(
        'has no room on four pawns at the start before the map is close: at %s',
        (scale, seats) => {
            const match = inCities(Array(4).fill('goteborg'), {
                stations: ['goteborg'],
            });

            expect(discsOf(match, scale)).toEqual({ shown: seats, faults: [] });
        },
    );

    it.each([0, 1, 2, 3])(
        'shows on a pawn of seat %s that stands alone at 1440 x 900',
        (seat) => {
            const cityIds = ['riga', 'porto', 'tunis', 'perth'];
            const { shown, faults } = discsOf(inCities(cityIds), 0.79);

            expect(shown).toContain(seat);
            expect(faults).toEqual([]);
        },
    );

    it("never shows on a phone's whole map", () => {
        for (const match of [
            inCities(['riga', 'porto', 'tunis', 'perth']),
            ...crowded.map(({ seats, ...position }) =>
                inCities(seats, position),
            ),
        ]) {
            expect(discsOf(match, 0.313).shown).toEqual([]);
        }
    });
});
