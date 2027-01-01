import { describe, expect, it } from 'vite-plus/test';
import type { EventData, MatchEvent } from '../types';
import { BOARD } from './map-view';
import { event, saved } from './saved.test-helper';
import { headingOf, inPicture, sizeOf, tripsOf, withOffsets } from './trips';
import type { Trip } from './trips';

const { map } = saved('start');
const [WHOLE, CLOSE] = [0.3, 0.75];

type Moved = EventData['pawn_moved'];

const moved = (
    from: string,
    to: string,
    kind: Moved['kind'] = 'direct-flight',
    seat = 0,
    link: Moved['link'] = null,
) => event('pawn_moved', { seat, from, to, kind, link, card: null });
const sailed = (from: string, to: string, seat = 0) =>
    moved(from, to, 'drive-or-ferry', seat, 'sea');
const walked = (from: string, to: string, seat = 0) =>
    moved(from, to, 'drive-or-ferry', seat, 'land');
const treated = event('fever_treated', {
    seat: 0,
    cityId: 'riga',
    fever: 'glass',
    pieces: 1,
});
const undone = event('action_taken_back', { seat: 0 });

const trips = (events: MatchEvent[], scale = CLOSE) =>
    tripsOf(events, map, scale);
const only = (event: MatchEvent, scale = CLOSE) => trips([event], scale)[0];
const placeOf = (id: string) => {
    const { x, y } = map.cities.find((city) => city.id === id)!;

    return { x, y };
};
const ends = ({ lines }: Trip) => [lines[0][0], lines.at(-1)!.at(-1)!];
const pointsOf = ({ lines }: Trip) => lines.flat();

/** From the point of a trip to the top of its picture, in board units. */
const topOf = (
    { carrier }: Trip,
    { y, lift, angle }: Trip['lines'][0][0],
    scale: number,
) => {
    return (
        y -
        lift +
        (map.sheet.objects[`${carrier}-${headingOf(angle)}`].covers[1] *
            sizeOf(scale)) /
            scale
    );
};

describe('what travels', () => {
    it.each<[Moved['kind'], Moved['link'], Trip['carrier']]>([
        ['drive-or-ferry', 'land', 'pawn'],
        ['drive-or-ferry', 'sea', 'boat'],
        ['direct-flight', null, 'plane'],
        ['charter-flight', null, 'plane'],
        ['shuttle-flight', null, 'plane'],
        ['station-flight', null, 'plane'],
        ['airlift', null, 'helicopter'],
        ['to-pawn', null, 'helicopter'],
    ])('for %s by %s is the %s', (kind, link, carrier) => {
        const trip = moved('goteborg', 'helsinki', kind, 2, link);

        expect(only(trip)).toMatchObject({ carrier, seat: 2 });
        expect(
            only(
                event('pawn_moved_by_other', {
                    ...trip.data,
                    movedBy: 1,
                } as EventData['pawn_moved_by_other']),
            ),
        ).toMatchObject({ carrier, seat: 2 });
    });

    it.each([
        ['submarine', null],
        ['submarine', 'sea'],
        ['toString', null],
        ['drive-or-ferry', 'tunnel'],
        ['drive-or-ferry', 'toString'],
    ])(
        'is nothing for "%s" by %s, which this page does not know',
        (kind, link) => {
            const unknown = moved(
                'riga',
                'tunis',
                kind as Moved['kind'],
                0,
                link as Moved['link'],
            );

            expect(trips([unknown])).toEqual([]);
            // The trip before it would end where the pawn does not stand.
            expect(trips([moved('goteborg', 'riga'), unknown])).toEqual([]);
            expect(trips([unknown, moved('tunis', 'perth')])).toHaveLength(1);
        },
    );
});

describe('the way', () => {
    it.each([
        ['helicopter', 'airlift'],
        ['pawn', 'drive-or-ferry'],
    ] as const)('of a %s is straight and on the map', (_, kind) => {
        const trip = only(moved('goteborg', 'helsinki', kind, 0, 'land'));
        const [from, to] = [placeOf('goteborg'), placeOf('helsinki')];

        expect(ends(trip)).toMatchObject([from, to]);
        expect(trip.lines).toHaveLength(1);
        expect(pointsOf(trip).every(({ y }) => y === from.y)).toBe(true);
        expect(pointsOf(trip).every(({ lift }) => lift === 0)).toBe(true);
    });

    it.each([
        ['vancouver', 'panama-city'],
        ['panama-city', 'vancouver'],
    ])('of a boat follows the curve from %s to %s', (from, to) => {
        const trip = only(sailed(from, to));
        const points = pointsOf(trip);

        expect(ends(trip)).toMatchObject([placeOf(from), placeOf(to)]);
        // The middle of the curve that linkPaths() draws: a quarter of each end and half of the control point.
        expect(points[(points.length - 1) / 2]).toMatchObject({
            x: expect.closeTo((140 + 290) / 4 + 70 / 2),
            y: expect.closeTo((223 + 520) / 4 + 431.5 / 2),
        });
        // It turns on the way, and one picture is not enough.
        expect(trip.headings.length).toBeGreaterThan(1);
    });

    it.each(
        [
            ['anchorage', 'sapporo'],
            ['vancouver', 'auckland'],
            ['guayaquil', 'auckland'],
        ].flatMap(([west, east]) => [
            { from: west, to: east, isWestward: true },
            { from: east, to: west, isWestward: false },
        ]),
    )(
        'of a boat from $from to $to goes out over one edge and in over the other',
        ({ from, to, isWestward }) => {
            const trip = only(sailed(from, to));
            const [out, back] = trip.lines;
            const [west, east] = [BOARD.left, BOARD.left + BOARD.width];

            expect(trip.lines).toHaveLength(2);
            expect(ends(trip)).toMatchObject([placeOf(from), placeOf(to)]);
            expect([out.at(-1)!.x, back[0].x]).toEqual(
                isWestward ? [west, east] : [east, west],
            );
            // Nobody sees it jump, and at both cities it shows in full.
            expect([out.at(-1)!.opacity, back[0].opacity]).toEqual([0, 0]);
            expect(ends(trip).map(({ opacity }) => opacity)).toEqual([1, 1]);
            // Both parts lead the same way over the picture.
            expect(
                pointsOf(trip).every(
                    ({ angle }) =>
                        Math.cos((angle * Math.PI) / 180) < 0 === isWestward,
                ),
            ).toBe(true);
        },
    );

    it('of a plane rises by 22% of the distance over a straight line', () => {
        const trip = only(moved('tunis', 'perth'));
        const [from, to] = ends(trip);
        const points = pointsOf(trip);

        expect(Math.max(...points.map(({ lift }) => lift))).toBeCloseTo(
            0.22 * Math.hypot(to.x - from.x, to.y - from.y),
        );
        expect([from.lift, to.lift]).toEqual([0, 0]);

        for (const { x, y } of points) {
            expect(
                (x - from.x) * (to.y - from.y) - (y - from.y) * (to.x - from.x),
            ).toBeCloseTo(0);
        }
    });

    it.each([WHOLE, CLOSE])(
        'of a plane from Anchorage to Helsinki is lower, so that it stays on the map at scale %d',
        (scale) => {
            const trip = only(moved('anchorage', 'helsinki'), scale);
            const points = pointsOf(trip);
            const distance = Math.hypot(721 - 62, 102 - 62);
            const highest = Math.max(...points.map(({ lift }) => lift));

            expect(highest).toBeGreaterThan(0);
            expect(highest).toBeLessThan(0.22 * distance);

            for (const point of points) {
                expect(topOf(trip, point, scale)).toBeGreaterThanOrEqual(0);
            }
        },
    );

    it('keeps the arc of a plane that flies down from a city at the top', () => {
        const trip = only(moved('helsinki', 'cape-town'), WHOLE);

        expect(
            Math.max(...pointsOf(trip).map(({ lift }) => lift)),
        ).toBeGreaterThan(50);
    });

    it('turns without going the long way round', () => {
        for (const trip of [
            only(moved('tunis', 'anchorage')),
            only(sailed('panama-city', 'vancouver')),
            only(sailed('sapporo', 'anchorage')),
        ]) {
            const angles = pointsOf(trip).map(({ angle }) => angle);

            angles
                .slice(1)
                .forEach((angle, index) =>
                    expect(Math.abs(angle - angles[index])).toBeLessThan(45),
                );
        }
    });

    it('shows its time by how far it goes', () => {
        const offsets = withOffsets(
            only(sailed('anchorage', 'sapporo')).lines,
        ).map(({ offset }) => offset);

        expect(offsets[0]).toBe(0);
        expect(offsets.at(-1)).toBe(1);
        expect(offsets).toEqual(offsets.toSorted((a, b) => a - b));
    });
});

describe('several trips', () => {
    it('of one pawn are its last two, in order', () => {
        const [one, two, ...rest] = trips([
            moved('goteborg', 'riga'),
            sailed('riga', 'helsinki'),
            moved('helsinki', 'tunis'),
        ]);

        expect(rest).toEqual([]);
        expect([one.carrier, two.carrier]).toEqual(['boat', 'plane']);
        expect(ends(two)[1]).toMatchObject(placeOf('tunis'));
    });

    it('show both when a pawn moves and is moved back', () => {
        const [one, two] = trips([
            moved('goteborg', 'riga'),
            moved('riga', 'goteborg', 'to-pawn'),
        ]);

        expect(ends(one)[0]).toMatchObject(placeOf('goteborg'));
        // Not beside each other, since they are not there at the same time.
        expect(ends(two)).toMatchObject([placeOf('riga'), placeOf('goteborg')]);
    });

    it.each([WHOLE, CLOSE])(
        'between the same two cities go beside each other and stay on the map at scale %d',
        (scale) => {
            const pair = trips(
                [
                    moved('goteborg', 'helsinki', 'direct-flight', 0),
                    moved('goteborg', 'helsinki', 'direct-flight', 1),
                ],
                scale,
            );
            const [one, two] = pair.map(pointsOf);

            one.forEach(({ x, y, lift }, index) =>
                expect(
                    Math.hypot(
                        x - two[index].x,
                        y - lift - (two[index].y - two[index].lift),
                    ) * scale,
                ).toBeGreaterThan(20),
            );

            for (const trip of pair) {
                for (const point of pointsOf(trip)) {
                    expect(topOf(trip, point, scale)).toBeGreaterThanOrEqual(0);
                }
            }
        },
    );

    it('of two pawns that meet go beside each other too, but two pawns on foot end where they stand', () => {
        const [one, two] = trips([
            sailed('goteborg', 'riga', 0),
            sailed('riga', 'goteborg', 1),
        ]);

        expect(ends(one)).toMatchObject([placeOf('goteborg'), placeOf('riga')]);
        expect(ends(two)[0].y).toBeGreaterThan(placeOf('riga').y);

        for (const trip of trips([
            walked('goteborg', 'riga', 0),
            walked('goteborg', 'riga', 1),
        ])) {
            expect(ends(trip)[1]).toMatchObject(placeOf('riga'));
        }
    });
});

describe('an action that was taken back', () => {
    it('has no trip, and the flight after it has', () => {
        const [trip, ...rest] = trips([
            sailed('goteborg', 'helsinki'),
            undone,
            moved('goteborg', 'tunis'),
        ]);

        expect(rest).toEqual([]);
        expect(trip.carrier).toBe('plane');
        expect(ends(trip)[0]).toMatchObject(placeOf('goteborg'));
    });

    it('is the last one that took an action, also one that is no move', () => {
        expect(
            trips([moved('goteborg', 'riga'), treated, undone]),
        ).toHaveLength(1);
        expect(
            trips([
                moved('goteborg', 'riga'),
                event('passed', { seat: 0, actionsLeft: 2 }),
                undone,
            ]),
        ).toHaveLength(1);
        expect(
            trips([moved('goteborg', 'riga'), treated, undone, undone]),
        ).toEqual([]);
    });

    it('is not Airlift or the station of Government Grant, which take no action', () => {
        const airlift = moved('riga', 'tunis', 'airlift', 1);
        const grant = [
            event('event_played', {
                seat: 0,
                event: 'government-grant',
                leftMatch: false,
            }),
            event('station_built', {
                seat: 0,
                cityId: 'riga',
                movedFrom: null,
                card: null,
            }),
        ];

        expect(
            trips([moved('goteborg', 'riga'), airlift, undone]).map(
                ({ carrier }) => carrier,
            ),
        ).toEqual(['helicopter']);
        expect(trips([moved('goteborg', 'riga'), ...grant, undone])).toEqual(
            [],
        );
    });

    it('can lie before these events, and then nothing travels back', () => {
        expect(trips([undone])).toEqual([]);
    });
});

describe('the part in the picture', () => {
    const trip = only(moved('goteborg', 'helsinki', 'airlift'));
    const box = { left: 600, right: 900, top: 0, bottom: 300 };
    /** Half a vehicle, in board units. */
    const half = (20 * sizeOf(CLOSE)) / CLOSE;

    it('is all of it when the start shows', () => {
        expect(inPicture(trip, { ...box, left: 500 }, CLOSE)).toEqual(trip);

        const boat = only(sailed('anchorage', 'sapporo'), WHOLE);

        // On a phone the edge of the board lies outside the picture.
        expect(
            inPicture(
                boat,
                { left: 0, right: 1200, top: 0, bottom: 900 },
                WHOLE,
            ),
        ).toEqual(boat);
    });

    it('begins where it comes in when only the goal shows', () => {
        const [start, goal] = ends(inPicture(trip, box, CLOSE)!);

        expect(start).toMatchObject({
            x: expect.closeTo(box.left - half),
            y: 62,
        });
        expect(goal).toEqual(ends(trip)[1]);
    });

    it('begins at the edge of the board when the second part is all that shows', () => {
        const boat = only(sailed('anchorage', 'sapporo'));
        const part = inPicture(
            boat,
            { left: 900, right: 1275, top: 0, bottom: 500 },
            CLOSE,
        )!;

        expect(part.lines).toEqual([boat.lines[1]]);
    });

    it('is the way when that alone shows, and nothing when none of it does', () => {
        expect(
            inPicture(trip, { ...box, left: 620, right: 660 }, CLOSE),
        ).not.toBeNull();
        expect(
            inPicture(trip, { ...box, top: 400, bottom: 700 }, CLOSE),
        ).toBeNull();
    });
});
