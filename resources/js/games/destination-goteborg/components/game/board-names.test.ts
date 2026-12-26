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
import { routeLine } from '@/lib/game';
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

        expect(names).toHaveLength(37);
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

/** How wide each letter of the station names is in em, measured in Instrument Sans 500. */
const LETTER_WIDTHS: Record<string, number> = Object.fromEntries(
    (
        [
            [0.197, ' '],
            [0.25, 'ijl'],
            [0.362, 'f'],
            [0.392, 'rt'],
            [0.441, 'J'],
            [0.483, 's'],
            [0.53, 'vy'],
            [0.546, 'akäå'],
            [0.569, 'exé'],
            [0.598, 'oöuLF'],
            [0.613, 'bdghnp'],
            [0.64, 'BES'],
            [0.661, 'PT'],
            [0.702, 'K'],
            [0.753, 'AHVCD'],
            [0.79, 'GOÖ'],
            [0.931, 'mM'],
            [1.088, 'W'],
        ] as [number, string][]
    ).flatMap(([width, letters]) =>
        letters.split('').map((letter) => [letter, width]),
    ),
);

/** The room of the letters of a station name, without the outline, which a sign may cover. */
function letterBoxes(station: GameMap['stations'][number]): Box[] {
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
            const width =
                size *
                text
                    .split('')
                    .reduce((sum, letter) => sum + LETTER_WIDTHS[letter], 0);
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
        const letters = map.stations.flatMap((station) =>
            letterBoxes(station).map((box) => ({ id: station.id, box })),
        );

        expect(letters).toHaveLength(37);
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
