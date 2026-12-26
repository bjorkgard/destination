import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import {
    AreaLabels,
    RouteBadge,
    StationName,
} from '@/components/game/board-shapes';
import { isRoundBadge } from '@/components/game/badges';
import { STATION_GAP, STATION_RADIUS, routeLine } from '@/lib/game';
import type { Point } from '@/lib/game';
import type { GameMap } from '@/types/game';
import { PARALLEL_SHIFT } from '../../lib/board-view';

/** The real board, because the names are placed for its routes. */
const map: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

/** The 34 names, three of them on two lines. */
const NAME_LINES = 37;

type Box = { left: number; right: number; top: number; bottom: number };

function attribute(tag: string, name: string): string | undefined {
    return tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
}

/** The widest letters of Instrument Sans in these names, on average over a name, measured in the font: 0.716 em for capitals and 0.583 for the rest. */
function widthOf(text: string): number {
    return text.length * (text === text.toUpperCase() ? 0.72 : 0.59);
}

/** The room that every line of the drawn texts takes, from the attributes that place it. */
function boxesOf(markup: string, outline: number): (Box & { text: string })[] {
    return [...markup.matchAll(/(<text[^>]*>)(.*?)<\/text>/g)].flatMap(
        ([, open, content]) => {
            const spacing = parseFloat(
                attribute(open, 'letter-spacing') ?? '0',
            );
            const size = Number(attribute(open, 'font-size'));
            const anchor = attribute(open, 'text-anchor');
            let baseline = Number(attribute(open, 'y'));

            return [...content.matchAll(/(<tspan[^>]*>)([^<]+)/g)].map(
                ([, line, text]) => {
                    const x = Number(attribute(line, 'x'));
                    const width =
                        (widthOf(text) + text.length * spacing) * size;
                    const left =
                        anchor === 'start'
                            ? x
                            : x - (anchor === 'end' ? width : width / 2);
                    baseline += Number(attribute(line, 'dy'));

                    return {
                        text,
                        left: left - outline,
                        right: left + width + outline,
                        // Room for the ring over Å and the tail of j.
                        top: baseline - 0.95 * size - outline,
                        bottom: baseline + 0.25 * size + outline,
                    };
                },
            );
        },
    );
}

function distanceTo(box: Box, { x, y }: Point): number {
    return Math.hypot(
        Math.max(box.left - x, 0, x - box.right),
        Math.max(box.top - y, 0, y - box.bottom),
    );
}

function overlaps(one: Box, other: Box): boolean {
    return (
        one.left < other.right &&
        other.left < one.right &&
        one.top < other.bottom &&
        other.top < one.bottom
    );
}

/** The room of the sign of every open route, or of its owner's marker. */
function signs(owner?: number): { id: string; box: Box }[] {
    return map.routes.map((route) => {
        const [badge] = renderToStaticMarkup(
            createElement(RouteBadge, {
                route,
                map,
                parallelShift: PARALLEL_SHIFT,
                isOverview: false,
                owner,
                markerSize: 20,
                isClosed: false,
                isShaded: false,
            }),
        ).match(/^<svg[^>]*>/)!;
        const [left, top, width, height] = ['x', 'y', 'width', 'height'].map(
            (name) => Number(attribute(badge, name)),
        );

        return {
            id: route.id,
            box: { left, top, right: left + width, bottom: top + height },
        };
    });
}

/** The names of all stations, with their outline. */
function stationNames(): (Box & { text: string })[] {
    return map.stations.flatMap((station) =>
        boxesOf(
            renderToStaticMarkup(createElement(StationName, { station })),
            2.5,
        ),
    );
}

describe('the names of the areas', () => {
    const names = boxesOf(renderToStaticMarkup(createElement(AreaLabels)), 0);

    /** Every area name with something nearer than it may be. */
    function touching(isTouched: (box: Box) => boolean): string[] {
        return names.filter(isTouched).map(({ text }) => text);
    }

    it('writes seven names, two of them on two lines, inside the map', () => {
        expect(names.map(({ text }) => text)).toEqual([
            'HISINGEN',
            'LUNDBY',
            'ÖRGRYTE',
            'VÄSTRA',
            'FRÖLUNDA',
            'SÖDRA',
            'SKÄRGÅRDEN',
            'Göta älv',
            'Delsjön',
        ]);
        expect(
            touching(
                ({ left, right, top, bottom }) =>
                    left < 0 || top < 0 || right > 1200 || bottom > 800,
            ),
        ).toEqual([]);
    });

    // A picked route is 23 units wide with its mark at scale 1, and 24 when it is yours.
    it('lets no name touch a route', () => {
        const points = map.routes.flatMap((route) => {
            const line = routeLine(route, map, PARALLEL_SHIFT);
            const angle = (line.angle * Math.PI) / 180;

            return Array.from(
                { length: Math.ceil(line.length) },
                (_, along) => ({
                    x: line.x + along * Math.cos(angle),
                    y: line.y + along * Math.sin(angle),
                }),
            );
        });

        expect(points.length).toBeGreaterThan(5000);
        expect(
            touching((box) =>
                points.some((point) => distanceTo(box, point) < 15),
            ),
        ).toEqual([]);
    });

    // A picked station has a radius of 17.5.
    it('lets no name touch a station', () => {
        expect(
            touching((box) =>
                map.stations.some((station) => distanceTo(box, station) < 18),
            ),
        ).toEqual([]);
    });

    it('lets no name touch the name of a station', () => {
        const names = stationNames();

        expect(names).toHaveLength(NAME_LINES);
        expect(
            touching((box) => names.some((other) => overlaps(box, other))),
        ).toEqual([]);
    });

    it.each([
        ['an open route', undefined, 22],
        ['a claimed route', 0, 20],
    ])('lets no name touch the badge of %s', (_, owner, size) => {
        const badges = signs(owner).map(({ box }) => box);

        expect(badges).toHaveLength(86);
        for (const { left, right } of badges) {
            expect(right - left).toBeCloseTo(size);
        }

        expect(
            touching((box) => badges.some((badge) => overlaps(box, badge))),
        ).toEqual([]);
    });
});

/**
 * How wide Chrome draws each line of the station names at weight 500 and 16 units, with kerning: in Familjen Grotesk on the
 * page of a match, and in Instrument Sans inside `.game`, where the profile shows the map.
 */
const LINE_WIDTHS: Record<string, [match: number, profile: number]> = {
    Asperö: [48.55, 53.39],
    Köpstadsö: [72.88, 79.63],
    Saltholmen: [79.06, 85.78],
    Kungssten: [72.67, 79.97],
    Opaltorget: [74.03, 81.63],
    'Frölunda Torg': [96.44, 103.75],
    'Axel Dahlströms': [112.33, 122.66],
    torg: [28.2, 31.22],
    Mariaplan: [72.7, 74.03],
    Klippan: [53.44, 57.3],
    Eriksberg: [66, 70.94],
    Lindholmen: [81.7, 89.31],
    Vårväderstorget: [113.34, 121.39],
    Varmfrontsgatan: [118.88, 127.83],
    Wieselgrensplatsen: [136.92, 148.66],
    Hjalmar: [55.97, 57.97],
    Brantingsplatsen: [118.64, 126.95],
    Lundbystrand: [96.34, 103.73],
    Stenpiren: [67, 73.19],
    Järntorget: [69.45, 77.69],
    Brunnsparken: [98.55, 104.56],
    Drottningtorget: [106.55, 119.78],
    Vasaplatsen: [86.3, 91],
    Linnéplatsen: [89.44, 96.69],
    Sahlgrenska: [87.03, 91.75],
    Chalmers: [66.7, 71.88],
    Korsvägen: [73.47, 78.86],
    'Sankt Sigfrids Plan': [131.38, 139.77],
    Olskrokstorget: [101.56, 111.2],
    'Gamlestads Torg': [117.64, 126.06],
    'Östra Sjukhuset': [109.67, 118.81],
    Kortedala: [67.64, 72.63],
    Torg: [31.61, 33.91],
    Komettorget: [85.55, 96.56],
    Hjällbo: [49.27, 51.64],
    Angered: [58.67, 65.08],
    Mölndal: [57.39, 60.14],
};

/** The room of the letters of a station name, without the outline, which a sign may cover. In the wider font if none is said. */
function letterBoxes(
    station: GameMap['stations'][number],
    widthOfLine = (text: string) => Math.max(...LINE_WIDTHS[text]),
): Box[] {
    const [, open, content] = renderToStaticMarkup(
        createElement(StationName, { station }),
    ).match(/(<text[^>]*>)(.*?)<\/text>/)!;
    const size = Number(attribute(open, 'font-size'));
    const share = { start: 0, middle: 0.5, end: 1 }[
        attribute(open, 'text-anchor')!
    ]!;
    let baseline = Number(attribute(open, 'y'));

    return [...content.matchAll(/(<tspan[^>]*>)([^<]+)/g)].map(
        ([, line, text]) => {
            const width = widthOfLine(text);
            const left = Number(attribute(line, 'x')) - share * width;
            baseline += Number(attribute(line, 'dy'));

            return {
                left,
                right: left + width,
                top: baseline - 0.75 * size,
                bottom: baseline + 0.25 * size,
            };
        },
    );
}

/** Every line of every station name. */
const letters = map.stations.flatMap((station) =>
    letterBoxes(station).map((box) => ({ id: station.id, box })),
);

describe('the names of the stations', () => {
    // A free step reaches 5.5 units from the middle of its line, and the outline of a name 2.5 from its letters.
    it('lets no name cover the steps of a route, not even of one from its own station', () => {
        const lines = map.routes.map((route) => {
            const line = routeLine(route, map, PARALLEL_SHIFT);
            const angle = (line.angle * Math.PI) / 180;

            return {
                id: route.id,
                points: Array.from(
                    { length: Math.ceil(line.length - 2 * STATION_GAP) },
                    (_, along) => ({
                        x: line.x + (STATION_GAP + along) * Math.cos(angle),
                        y: line.y + (STATION_GAP + along) * Math.sin(angle),
                    }),
                ),
            };
        });

        expect(letters).toHaveLength(NAME_LINES);
        expect(
            letters.flatMap(({ id, box }) =>
                lines
                    .filter(({ points }) =>
                        points.some((point) => distanceTo(box, point) < 8),
                    )
                    .map((line) => `${id} on ${line.id}`),
            ),
        ).toEqual([]);
    });

    it('lets no name touch another one, or another station', () => {
        expect(
            letters.flatMap(({ id, box }) => [
                ...letters
                    .filter(
                        (other) => other.id > id && overlaps(box, other.box),
                    )
                    .map((other) => `${id} on ${other.id}`),
                ...map.stations
                    .filter(
                        (station) =>
                            station.id !== id &&
                            distanceTo(box, station) < STATION_RADIUS + 2.5,
                    )
                    .map((station) => `${id} on the ring of ${station.id}`),
            ]),
        ).toEqual([]);
    });
});

describe('the station that a name belongs to', () => {
    // Brunnsparken has three stations close by, so its name needs more.
    it.each([
        ['the match', 0],
        ['the profile', 1],
    ])(
        'is nearer than any other by at least 3 units, and by 6 for Brunnsparken, in the font of %s',
        (_, font) => {
            const wrong = map.stations.flatMap((station) => {
                const boxes = letterBoxes(
                    station,
                    (text) => LINE_WIDTHS[text][font],
                );
                const distanceOf = (point: Point) =>
                    Math.min(...boxes.map((box) => distanceTo(box, point)));
                const least = station.id === 'brunnsparken' ? 6 : 3;

                return map.stations
                    .filter((other) => other !== station)
                    .map((other) => ({
                        name: `${station.name} at ${other.name}`,
                        margin: distanceOf(other) - distanceOf(station),
                    }))
                    .filter(({ margin }) => margin < least);
            });

            expect(wrong).toEqual([]);
        },
    );

    // The two lines of one name are 18 units apart, so without an empty line between them two names read as one.
    it('is never in doubt because another name stands right under it', () => {
        const pairs = letters.flatMap(({ id, box }) =>
            letters
                .filter(
                    (lower) =>
                        lower.id !== id &&
                        lower.box.top >= box.top &&
                        lower.box.top - box.bottom < 16 &&
                        lower.box.left < box.right &&
                        box.left < lower.box.right,
                )
                .map((lower) => `${lower.id} under ${id}`),
        );

        expect(pairs).toEqual([]);
    });
});

describe('the signs of the routes', () => {
    /** The middle of each sign, and how far it reaches. A square one with round corners reaches a little further. */
    const all = signs().map(({ id, box }) => ({
        id,
        x: (box.left + box.right) / 2,
        y: (box.top + box.bottom) / 2,
        reach: isRoundBadge(map.routes.find((route) => route.id === id)!.type)
            ? 11
            : 13.1,
    }));

    // The white ring of a station has a radius of 13.5.
    it('lets no sign touch a station', () => {
        expect(
            all.flatMap((sign) =>
                map.stations
                    .filter(
                        ({ x, y }) =>
                            Math.hypot(sign.x - x, sign.y - y) <
                            sign.reach + 13.5,
                    )
                    .map((station) => `${sign.id} on ${station.id}`),
            ),
        ).toEqual([]);
    });

    it('lets no sign touch the letters of a station name', () => {
        expect(letters).toHaveLength(NAME_LINES);
        expect(letters.every(({ box }) => box.right > box.left)).toBe(true);
        expect(
            all.flatMap((sign) =>
                letters
                    .filter(({ box }) => distanceTo(box, sign) < sign.reach)
                    .map(({ id }) => `${sign.id} on ${id}`),
            ),
        ).toEqual([]);
    });

    it('lets no sign touch another one', () => {
        expect(all).toHaveLength(86);
        expect(
            all.flatMap((one, index) =>
                all
                    .slice(index + 1)
                    .filter(
                        (other) =>
                            Math.hypot(one.x - other.x, one.y - other.y) <
                            one.reach + other.reach,
                    )
                    .map((other) => `${one.id} on ${other.id}`),
            ),
        ).toEqual([]);
    });
});
