import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { cityMarks } from '../lib/choices';
import { saved } from '../lib/saved.test-helper';
import type { Fever, Match } from '../types';
import { MapDrawing } from './world-map';

const english = { locale: 'en', texts: {} };

beforeEach(() => setLocaleFrom({ locale: 'en', translations: english }));

function markup(
    {
        name = 'start',
        scale = 0.6,
        picked = null,
    }: {
        name?: string;
        scale?: number;
        picked?: Parameters<typeof MapDrawing>[0]['picked'];
    } = {},
    changes: Partial<Match> = {},
): string {
    const table = saved(name, changes);

    return renderToStaticMarkup(
        createElement(MapDrawing, {
            table,
            scale,
            marks: cityMarks(table.match),
            picked,
            isShaded: picked !== null,
        }),
    );
}

/** The markup of each city, by its ID. */
function citiesOf(html: string): Record<string, string> {
    return Object.fromEntries(
        html
            .split('<g data-lamp="city-')
            .slice(1)
            .map((part) => [
                part.slice(0, part.indexOf('"')),
                `<g data-lamp="city-${part.split('<g data-layer')[0]}`,
            ]),
    );
}

const count = (html: string, pattern: RegExp) =>
    [...html.matchAll(pattern)].length;
const namesOf = (html: string) =>
    [...html.matchAll(/data-name="([^"]+)"[^>]*>(.*?)<\/text>/g)].map(
        ([, id, text]) => [id, textOf(text)],
    );
const textOf = (html: string) => html.replaceAll(/<[^>]*>/g, '');

describe('the map', () => {
    it('draws all 48 cities and all 90 links', () => {
        const html = markup();

        expect(Object.keys(citiesOf(html))).toHaveLength(48);
        expect(count(html, /data-link="/g)).toBe(90);
    });

    it('draws both ends of the three links over the edge, with the name of the other city', () => {
        const html = markup();
        const ends = [...html.matchAll(/data-link="([^"]+)"[^>]* d="([^"]+)"/g)]
            .filter(([, , path]) => count(path, /M/g) === 2)
            .map(([, link]) => link);

        expect(ends).toEqual([
            'anchorage sapporo',
            'vancouver auckland',
            'guayaquil auckland',
        ]);
        expect(
            [...html.matchAll(/data-edge="[^"]+"[^>]*>([^<]+)</g)]
                .map(([, name]) => name)
                .toSorted(),
        ).toEqual([
            'Anchorage ›',
            'Guayaquil ›',
            'Vancouver ›',
            '‹ Auckland',
            '‹ Auckland',
            '‹ Sapporo',
        ]);
    });

    it('tells land from sea by the line and not by its colour', () => {
        const linkOf = (link: string) =>
            new RegExp(`<path data-link="${link}"[^>]*>`).exec(markup())![0];

        expect(linkOf('vancouver denver')).not.toContain('stroke-dasharray');
        expect(linkOf('anchorage sapporo')).toContain('stroke-dasharray');
    });

    it('names every city where there is room, and none on a phone', () => {
        expect(namesOf(markup())).toHaveLength(48);
        expect(namesOf(markup({ scale: 0.3 }))).toEqual([]);
        expect(markup({ scale: 0.3 })).not.toContain('data-edge');
    });

    it('names a picked city and where the pawn stands also without room for the others', () => {
        const picked = { cityId: 'rotterdam', from: 'goteborg' };

        expect(
            Object.fromEntries(namesOf(markup({ scale: 0.3, picked }))),
        ).toEqual({ goteborg: 'Göteborg', rotterdam: 'Rotterdam' });
    });

    it('has the Swedish names', () => {
        setLocaleFrom({
            locale: 'sv',
            translations: {
                locale: 'sv',
                texts: { Prague: 'Prag', 'Cape Town': 'Kapstaden' },
            },
        });

        const names = Object.fromEntries(namesOf(markup()));

        expect(names).toMatchObject({
            prague: 'Prag',
            'cape-town': 'Kapstaden',
            porto: 'Porto',
        });
    });
});

describe('a city', () => {
    const cities = (pieces: Partial<Record<Fever, number>>, scale: number) =>
        citiesOf(markup({ scale }, { pieces: { tunis: pieces } })).tunis;

    it('tells each fever by a shape of its own, and its number in the whole map', () => {
        const shapes = (['ember', 'glass', 'moss', 'static'] as const).map(
            (fever) => {
                const html = cities({ [fever]: 2 }, 0.3);

                expect(textOf(html)).toBe('2');

                return / d="([^"]+)"/.exec(html)![1];
            },
        );

        expect(new Set(shapes).size).toBe(4);
    });

    it('shows every piece from close', () => {
        const html = cities({ ember: 1, moss: 3 }, 0.75);

        expect(count(html, /data-fever="ember"/g)).toBe(1);
        expect(count(html, /data-fever="moss"/g)).toBe(3);
        expect(textOf(html)).toBe('');
    });

    it('has a filled place for the third piece, at both scales', () => {
        for (const scale of [0.3, 0.75]) {
            expect(cities({ moss: 3 }, scale)).toContain('data-full');
            expect(cities({ moss: 2 }, scale)).not.toContain('data-full');
        }
    });

    it('shows its pawns and its station', () => {
        const { goteborg, riga } = citiesOf(markup());

        expect(count(goteborg, /data-pawn="/g)).toBe(3);
        expect(count(goteborg, /data-station/g)).toBe(1);
        expect(riga).not.toMatch(/data-pawn|data-station/);
    });
});

describe('the marks for where you can go', () => {
    const marksOf = (html: string) =>
        Object.entries(citiesOf(html)).flatMap(([id, city]) => {
            const [, mark] = /data-mark="(\w+)"/.exec(city) ?? [];

            return mark === undefined ? [] : [[id, mark]];
        });

    it('are a whole line where it is free and a dashed one for a card', () => {
        const html = markup();

        expect(Object.fromEntries(marksOf(html))).toEqual({
            alexandria: 'card',
            'cape-town': 'card',
            helsinki: 'free',
            houston: 'card',
            reykjavik: 'free',
            rotterdam: 'free',
        });

        const lineOf = (id: string) =>
            /data-mark="\w+".*?<\/g>/.exec(citiesOf(html)[id])![0];

        expect(lineOf('houston')).toContain('stroke-dasharray');
        expect(lineOf('helsinki')).not.toContain('stroke-dasharray');
    });

    it('are dots where a city is protected', () => {
        const { match, map } = saved('start');
        const draw = (kind: 'card' | 'protected') =>
            renderToStaticMarkup(
                createElement(MapDrawing, {
                    table: { match, map, rules: saved('start').rules },
                    scale: 0.6,
                    marks: new Map([['helsinki', kind]]),
                    picked: null,
                    isShaded: false,
                }),
            );
        const lineOf = (kind: 'card' | 'protected') =>
            /data-mark="\w+".*?<\/g>/.exec(citiesOf(draw(kind)).helsinki)![0];

        expect(marksOf(draw('protected'))).toEqual([['helsinki', 'protected']]);
        expect(lineOf('protected')).toContain('stroke-linecap="round"');
        expect(lineOf('card')).not.toContain('stroke-linecap');
    });

    it('give way to the one of the picked city', () => {
        const html = markup({
            picked: { cityId: 'helsinki', from: 'goteborg' },
        });

        expect(marksOf(html)).toEqual([['helsinki', 'picked']]);
    });
});
