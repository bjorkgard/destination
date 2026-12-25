import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import {
    AreaLabels,
    RouteBadge,
    StationName,
} from '@/components/game/board-shapes';
import { routeLine } from '@/lib/game';
import type { Point } from '@/lib/game';
import type { GameMap } from '@/types/game';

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

    // A picked route is 28 units wide.
    it('lets no name touch a route', () => {
        const points = map.routes.flatMap((route) => {
            const line = routeLine(route, map, 7);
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
        const stationNames = map.stations.flatMap((station) =>
            boxesOf(
                renderToStaticMarkup(createElement(StationName, { station })),
                2.5,
            ),
        );

        expect(stationNames).toHaveLength(37);
        expect(
            touching((box) =>
                stationNames.some((other) => overlaps(box, other)),
            ),
        ).toEqual([]);
    });

    it.each([
        ['an open route', undefined],
        ['a claimed route', 0],
    ])('lets no name touch the badge of %s', (_, owner) => {
        const badges = map.routes.map((route): Box => {
            const [badge] = renderToStaticMarkup(
                createElement(RouteBadge, {
                    route,
                    map,
                    parallelShift: 7,
                    isOverview: false,
                    owner,
                    isClosed: false,
                }),
            ).match(/^<svg[^>]*>/)!;
            const [left, top, width, height] = [
                'x',
                'y',
                'width',
                'height',
            ].map((name) => Number(attribute(badge, name)));

            return { left, top, right: left + width, bottom: top + height };
        });

        expect(badges).toHaveLength(86);
        expect(badges.every(({ left, right }) => right - left >= 22)).toBe(
            true,
        );
        expect(
            touching((box) => badges.some((badge) => overlaps(box, badge))),
        ).toEqual([]);
    });
});
