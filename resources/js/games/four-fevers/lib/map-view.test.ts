import { describe, expect, it } from 'vite-plus/test';
import {
    citiesNear,
    edgeNames,
    labelScale,
    linkPaths,
    nameLines,
    namePlace,
    pictureOf,
    wholeScale,
} from './map-view';
import { saved } from './saved.test-helper';

const { map } = saved('start');
const city = (id: string) => map.cities.find((one) => one.id === id)!;

describe('the map', () => {
    it.each([
        ['1440 x 900', { width: 962, height: 632 }, 0.702],
        ['1024 x 768', { width: 664, height: 500 }, 0.553],
        ['360 x 640', { width: 360, height: 276 }, 0.3],
    ])('shows whole at %s', (_, board, scale) => {
        expect(wholeScale(board)).toBeCloseTo(scale, 3);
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
            'M62 102L0 119',
            'M1060 274L1200 257',
        ]);
    });

    it('names the other city at each edge', () => {
        expect(
            edgeNames(map).map(({ cityId, side, y }) => [side, cityId, y]),
        ).toEqual([
            ['left', 'sapporo', 119],
            ['right', 'anchorage', 257],
            ['left', 'auckland', 284],
            ['right', 'vancouver', 776],
            ['left', 'auckland', 649],
            ['right', 'guayaquil', 817],
        ]);
    });
});

describe('the names', () => {
    it.each([
        [0.553, '0.55'],
        [0.575, '0.60'],
        [0.69, '0.60'],
        [0.702, '0.70'],
        [0.72, '0.70'],
        [0.75, '0.75'],
        [1, '0.75'],
    ] as const)('at scale %d use the places of %s', (scale, name) => {
        expect(labelScale(scale)).toBe(name);
    });

    it('are not on a map that is too small', () => {
        expect(labelScale(0.549)).toBeNull();
        expect(labelScale(0.336)).toBeNull();
    });

    it('stand outside the box of the city, pushed along its side', () => {
        const box = { left: -10, right: 20, top: -8, bottom: 12 };
        const name = { width: 40, height: 13 };
        const at = (side: 'n' | 'e' | 's' | 'w', push: number) =>
            namePlace({ side, push }, box, name);

        expect(at('n', 0.5)).toEqual({ left: -20, top: -23.5 });
        expect(at('s', 0.05)).toEqual({ left: -2, top: 14.5 });
        expect(at('e', 1)).toEqual({ left: 24.5, top: -13 });
        expect(at('w', 1)).toEqual({ left: -54.5, top: -13 });
    });

    it('break into two lines only where the place says so', () => {
        expect(nameLines('La Paz', city('la-paz').labels['0.55'])).toEqual([
            'La',
            'Paz',
        ]);
        expect(nameLines('La Paz', city('la-paz').labels['0.60'])).toEqual([
            'La Paz',
        ]);
        expect(
            nameLines('Dar es Salaam', { side: 'w', push: 0, twoLines: true }),
        ).toEqual(['Dar es', 'Salaam']);
    });
});

describe('a press on the map', () => {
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
