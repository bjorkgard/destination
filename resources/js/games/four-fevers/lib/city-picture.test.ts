import { describe, expect, it } from 'vite-plus/test';
import type { Fever, Match } from '../types';
import { cityPictures, overlap, pressedCities } from './city-picture';
import type { CityPicture } from './city-picture';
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

const sizeOf = ({ box }: CityPicture) => [
    Math.round(box.right - box.left),
    Math.round(box.bottom - box.top),
];

describe('the pieces in a city', () => {
    it.each<[string, Partial<Record<Fever, number>>, number[], number[]]>([
        ['no piece', {}, [8, 8], [8, 8]],
        ['one', { moss: 1 }, [22, 22], [20, 20]],
        ['two of one fever', { moss: 2 }, [22, 22], [34, 20]],
        ['three of one fever', { moss: 3 }, [22, 22], [34, 32]],
        ['two fevers', { moss: 1, static: 2 }, [29, 14], [54, 25]],
        ['three fevers', { ember: 1, moss: 1, static: 1 }, [29, 26], [54, 50]],
    ])('take the size of the design: %s', (_, pieces, onPhone, close) => {
        expect(sizeOf(pictureOf(pieces, 0.3))).toEqual(onPhone);
        expect(sizeOf(pictureOf(pieces, 0.75))).toEqual(close);
    });

    it('grow with the map up to 1.35', () => {
        expect(sizeOf(pictureOf({ moss: 1 }, 0.4))).toEqual([22, 22]);
        expect(sizeOf(pictureOf({ moss: 1 }, 0.47))).toEqual([26, 26]);
        expect(sizeOf(pictureOf({ moss: 1 }, 0.6))).toEqual([30, 30]);
    });

    it('have a fixed place for each fever in a square', () => {
        const { places } = pictureOf({ static: 1, ember: 3, moss: 2 }, 0.3);

        expect(
            places.map(({ fever, x, y }) => [
                fever,
                Math.sign(x),
                Math.sign(y),
            ]),
        ).toEqual([
            ['ember', -1, -1],
            ['moss', -1, 1],
            ['static', 1, 1],
        ]);
    });

    it('tell when a fever fills its place', () => {
        const { places } = pictureOf({ glass: 3, moss: 2 }, 0.3);

        expect(places.map(({ isFull }) => isFull)).toEqual([true, false]);
    });
});

describe('the pawns and the station', () => {
    // Everyone and a station in one city, for each of the 48.
    const crowded = (cityId: string) =>
        saved('start', {
            seats: Array.from({ length: 4 }, () => ({
                ...start.match.seats[0],
                cityId,
            })),
            stations: [cityId],
            pieces: Object.fromEntries(
                start.map.cities.map(({ id }) => [
                    id,
                    { ember: 1, glass: 1, moss: 1 },
                ]),
            ),
        });

    it.each([0.3, 0.55, 0.6, 0.702, 1])(
        'cover no pieces and not each other at scale %d',
        (scale) => {
            for (const { id } of start.map.cities) {
                const pictures = cityPictures(crowded(id), scale);
                const own = pictures.get(id)!;
                const half = own.pawnSize / 2;
                const marks = [...own.pawns, own.station!].map(({ x, y }) => ({
                    left: x - half,
                    right: x + half,
                    top: y - half,
                    bottom: y + half,
                }));

                expect(own.pawns).toHaveLength(4);
                marks.forEach((mark, index) => {
                    expect(overlap(mark, own.box)).toBe(0);
                    marks
                        .slice(index + 1)
                        .forEach((other) =>
                            expect(overlap(mark, other)).toBeCloseTo(0),
                        );
                });
            }
        },
    );

    it('are counted in the box that the name stands outside', () => {
        const { whole, box, station, pawns, pawnSize } = cityPictures(
            start,
            0.6,
        ).get('goteborg')!;

        expect(pawnSize).toBeCloseTo(12, 0);
        expect(pawns.map(({ seat }) => seat)).toEqual([0, 1, 2]);

        for (const { x, y } of [...pawns, station!]) {
            expect(whole.left).toBeLessThanOrEqual(x - 6);
            expect(whole.right).toBeGreaterThanOrEqual(x + 6);
            expect(whole.top).toBeLessThanOrEqual(y - 6);
            expect(whole.bottom).toBeGreaterThanOrEqual(y + 6);
        }

        expect(whole).not.toEqual(box);
    });
});

describe('a press', () => {
    const at = (id: string) => start.map.cities.find((city) => city.id === id)!;

    it('on a city finds it, and on the sea nothing', () => {
        expect(pressedCities(start.map, at('perth'), 1)).toEqual(['perth']);
        expect(pressedCities(start.map, { x: 600, y: 890 }, 1)).toEqual([]);
    });

    it('between two cities finds both', () => {
        const [accra, dakar] = [at('accra'), at('dakar')];

        expect(
            pressedCities(
                start.map,
                { x: (accra.x + dakar.x) / 2, y: (accra.y + dakar.y) / 2 },
                0.3,
            ).toSorted(),
        ).toEqual(['accra', 'dakar']);
    });

    it('on a name at the edge is a press on that city', () => {
        // Under the line from Anchorage, and over the two lines from Auckland.
        expect(pressedCities(start.map, { x: 40, y: 139 }, 0.7)).toContain(
            'sapporo',
        );
        expect(
            pressedCities(start.map, { x: 1160, y: 745 }, 0.7).toSorted(),
        ).toEqual(['guayaquil', 'vancouver']);
    });
});
