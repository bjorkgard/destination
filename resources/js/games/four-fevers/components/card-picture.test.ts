import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import { ROLES } from '../lib/roles';
import { saved } from '../lib/saved.test-helper';
import type { EventCard } from '../types';
import { CardDrawing, CityPicture } from './card-picture';

const { map } = saved('start');
const EVENTS: EventCard[] = [
    'airlift',
    'forecast',
    'government-grant',
    'one-quiet-night',
    'resilient-population',
];

const cityMarkup = (id: string, isInfection = false) =>
    renderToStaticMarkup(
        createElement(CityPicture, {
            city: map.cities.find((city) => city.id === id)!,
            fever: 'moss',
            map,
            isInfection,
        }),
    );

const drawingMarkup = (name: (typeof ROLES)[number] | EventCard) =>
    renderToStaticMarkup(createElement(CardDrawing, { name, map }));

describe('the map on a city card', () => {
    it.each(map.cities)('has $id in its middle', ({ id, x, y }) => {
        const places = [
            ...cityMarkup(id).matchAll(
                /style="width:750%;translate:-([\d.]+)% -([\d.]+)%"/g,
            ),
        ];

        // The painted map, and the flat land under it.
        expect(places).toHaveLength(2);

        for (const [, across, down] of places) {
            // So much of the board lies to the left of the middle and over it. The board begins at x = -75.
            expect((Number(across) / 100) * 1350 - 75).toBeCloseTo(x, 1);
            expect((Number(down) / 100) * 900).toBeCloseTo(y, 1);
        }
    });

    it('has the formats and sizes of the board, over the flat land', () => {
        const html = cityMarkup('riga');
        const { avif, webp } = map.pictures;

        expect(html).toContain(
            `<source type="image/avif" srcSet="${avif.small} 1350w, ${avif.large} 2700w"`,
        );
        expect(html).toContain(`${webp.small} 1350w, ${webp.large} 2700w`);
        expect(html.indexOf('#four-fevers-land')).toBeLessThan(
            html.indexOf('<picture'),
        );
    });

    it('has the disc of the fever, and a tint only on an infection card', () => {
        expect(cityMarkup('riga')).toContain('data-fever="moss"');
        expect(cityMarkup('riga')).not.toContain('data-tint');
        expect(cityMarkup('riga', true)).toContain('data-tint');
    });
});

describe('the drawing on a card', () => {
    it('has a cell of its own for every role and event', () => {
        const cells = [...ROLES, ...EVENTS].map(
            (name) =>
                /left:(-?\d+)%;top:(-?\d+)%/.exec(drawingMarkup(name))![0],
        );

        expect(new Set(cells).size).toBe(12);

        for (const cell of cells) {
            const [left, top] = cell.match(/-?\d+/g)!.map(Number);

            // Each is 102% of its box, of which 1% is cut off on every side.
            expect([-1, -103, -205, -307]).toContain(left);
            expect([-1, -103, -205]).toContain(top);
        }
    });

    it('comes from the sheet, in both formats', () => {
        const html = drawingMarkup('medic');

        expect(html).toContain(`srcSet="${map.cards.avif}"`);
        expect(html).toContain(`src="${map.cards.webp}"`);
    });
});

it.each([
    ['map', cityMarkup('riga', true)],
    ['drawing', drawingMarkup('airlift')],
])('the %s says nothing to a screen reader', (_, html) => {
    expect(html).toMatch(/^<span aria-hidden="true"/);
    expect(html).toContain('alt=""');
    // One that no one sees is not loaded.
    expect(html).toContain('loading="lazy"');
});

describe('with more contrast, and in forced colours', () => {
    const isGone = (tag: string) =>
        tag.includes('contrast-more:hidden!') &&
        tag.includes('forced-colors:hidden!');

    it('every part of the map is gone but the disc, which a used card needs for its symbol', () => {
        const parts = [
            ...cityMarkup('riga', true).matchAll(
                /<svg[^>]*><(use|circle)|<(picture)[^>]*>|<span (data-tint)[^>]*>/g,
            ),
        ].map(([tag, ...names]) => [names.find(Boolean), isGone(tag)]);

        // The land, the painted map, the tint and the disc.
        expect(parts).toEqual([
            ['use', true],
            ['picture', true],
            ['data-tint', true],
            ['circle', false],
        ]);
    });

    it('nothing is left of a drawing', () => {
        expect(isGone(/^<span[^>]*>/.exec(drawingMarkup('airlift'))![0])).toBe(
            true,
        );
    });
});
