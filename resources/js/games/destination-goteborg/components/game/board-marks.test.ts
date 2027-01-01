import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap } from '@/types/game';
import { FRAME_EDGE } from '../../lib/board-view';
import { BoardDrawing } from './board';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const read = (path: string) =>
    readFileSync(new URL(path, import.meta.url), 'utf8');

const map: GameMap = JSON.parse(read('../../../../../maps/goteborg.json'));
const css = read('../../../../../css/app.css');
const [boardBlock] = css.match(/\.goteborg-board \{[^}]*\}/)!;

/**
 * Every colour that touches the map itself, with what wears it. The picture has other shades than these two, so
 * BoardMapTest measures the strip and the ink on its pixels.
 */
const ON_THE_MAP: [color: string, marks: string, least: number][] = [
    [
        '--color-strip',
        'beds of routes, dark lines, rings of stations, lines of trips and pins',
        3,
    ],
    ['--color-on-board', 'closed routes', 3],
    ['--color-game-navy', 'edges of pins and of the markers of owners', 3],
];

/** Every other colour of the drawing, with the dark thing that it lies on, or the edge that it has. */
const NOT_ON_THE_MAP: Record<string, string> = {
    'stroke-white': 'a dark line',
    'fill-game-sky':
        'its own edge: pins in navy, the ring of a picked station in strip',
    'stroke-game-sky': 'a dark line',
    'fill-(--color-copper)': 'the ring of the station',
    'fill-key': 'inside the white line',
    'stroke-key': 'inside the white line',
    'fill-on-board': 'names, with their pale edge',
    'stroke-(--color-name-edge)': 'the edge of the names, and of the discs',
    'fill-(--color-disc)': 'the rail of the frame',
    'fill-white': 'the discs',
    'fill-shade-down': 'the shade itself',
    'fill="var(--color-type-*)"': 'the bed of the route',
    'fill="var(--color-player-*)"':
        'the bed of the route, or the edge of the marker',
    'stroke="white"': 'the bed of the route',
};

const ON_THE_MAP_CLASSES = [
    'fill-(--color-strip)',
    'stroke-(--color-strip)',
    'stroke-on-board',
    // Navy: the edge and letter of a pin, and the edge and shape of an owner's marker.
    'stroke="currentColor"',
    'fill="currentColor"',
];

/** The value of a token on the board, and else the one of the page. */
function valueOf(token: string): number[] {
    const pattern = new RegExp(`${token}: #([\\da-f]{6});`);
    const [, hex] = boardBlock.match(pattern) ?? css.match(pattern)!;

    return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
}

const [, ...shade] = boardBlock.match(
    /--color-shade-down: rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\);/,
)!;
const [shadeRed, shadeGreen, shadeBlue, strength] = shade.map(Number);

const shaded = (color: number[]) =>
    color.map(
        (level, index) =>
            level * (1 - strength) +
            [shadeRed, shadeGreen, shadeBlue][index] * strength,
    );

function luminance(color: number[]): number {
    const [red, green, blue] = color.map((level) =>
        level / 255 <= 0.04045
            ? level / 255 / 12.92
            : ((level / 255 + 0.055) / 1.055) ** 2.4,
    );

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: number[], other: number[]): number {
    const [dark, light] = [luminance(one), luminance(other)].sort(
        (a, b) => a - b,
    );

    return (light + 0.05) / (dark + 0.05);
}

/** A board with every mark that there is: routes of five, a last move, a closed route, a picked one, trips and the score. */
function fullBoard(scale: number): string {
    const claims = map.routes
        .filter(({ id }) => !id.endsWith('-b'))
        .slice(0, 40)
        .map(({ id }) => ({ routeId: id, type: null, taxis: 0 }));
    const game = {
        results: null,
        events: [
            {
                sequence: 1,
                type: 'route_claimed',
                data: { seat: 1, points: 1, ...claims[1] },
            },
        ],
        seats: ['You', 'Anna', 'Birgitta', 'Carl', 'Doris'].map((name) => ({
            name,
        })),
        view: {
            seat: 0,
            seats: Array.from({ length: 5 }, (_, seat) => ({
                score: 7 * seat,
                claims: claims.filter((__, index) => index % 5 === seat),
            })),
        },
    } as unknown as GameData;

    return renderToStaticMarkup(
        createElement(
            'svg',
            null,
            createElement(BoardDrawing, {
                map,
                game,
                rules: {
                    routePoints: { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15 },
                    // With more seats both lines of a pair are open. Here the other one closes.
                    closedParallelSeats: 5,
                    longestRouteBonus: 10,
                    lastRoundCars: 3,
                },
                scale,
                edge: FRAME_EDGE,
                claimable: new Set([
                    'korsvagen-molndal-a',
                    'olskrokstorget-ostra-sjukhuset',
                ]),
                selectedRouteId: 'korsvagen-molndal-a',
                selectedStationId: 'korsvagen',
                trips: map.trips.slice(0, 12).map((trip) => ({
                    trip,
                    letter: 'A',
                    hasLine: true,
                })),
                isShaded: true,
            }),
        ),
    );
}

/** The colours in a drawing, without the painted pieces, which lie on the bed of their route. */
function coloursIn(html: string): string[] {
    const flat = html.replace(/<g data-piece="">.*?<\/svg><\/g><\/g>/g, '');
    const classes = [...flat.matchAll(/ class="([^"]*)"/g)].flatMap(
        ([, names]) =>
            names.split(' ').filter((name) => /^(fill|stroke)-/.test(name)),
    );
    const attributes = [
        ...flat.matchAll(/ (?:fill|stroke)="(?!none|transparent)[^"]*"/g),
    ].map(([attribute]) =>
        attribute.trim().replace(/(--color-(?:type|player)-)[^)]*/, '$1*'),
    );

    return [...new Set([...classes, ...attributes])].filter(
        // The shadow of a piece, under it.
        (name) => name !== 'fill-none' && !name.includes('var(--shade)'),
    );
}

describe('the marks on the pale map', () => {
    it('are all in the list above, so that a new colour is thought of', () => {
        const drawn = [0.27, 1].flatMap((scale) => coloursIn(fullBoard(scale)));

        expect([...new Set(drawn)].toSorted()).toEqual(
            [...ON_THE_MAP_CLASSES, ...Object.keys(NOT_ON_THE_MAP)].toSorted(),
        );
    });

    it.each(
        ON_THE_MAP.flatMap(([color, marks, least]) =>
            ['--color-land', '--color-sea', '--color-park'].map(
                (ground) => [color, ground, least, marks] as const,
            ),
        ),
    )('have in %s on %s at least %d to 1 (%s)', (color, ground, least) => {
        const [mark, under] = [valueOf(color), valueOf(ground)];

        expect(contrast(mark, under)).toBeGreaterThanOrEqual(least);
        expect(contrast(shaded(mark), shaded(under))).toBeGreaterThanOrEqual(
            least,
        );
    });

    it.each([
        ['--color-on-board', '--color-name-edge', 4.5],
        ['--color-player-0', '--color-disc', 4.5],
        // What tells the marks apart from their own dark edge.
        ['--color-game-sky', '--color-strip', 3],
        ['--color-player-0', '--color-strip', 3],
    ])('have %s on %s with at least %d to 1', (color, ground, least) => {
        const [mark, under] = [valueOf(color), valueOf(ground)];

        expect(contrast(mark, under)).toBeGreaterThanOrEqual(least);
        expect(contrast(shaded(mark), shaded(under))).toBeGreaterThanOrEqual(
            least,
        );
    });
});
