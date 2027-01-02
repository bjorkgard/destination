import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { cityMarks } from '../lib/choices';
import {
    NAME_LINE,
    cityPictures,
    edgeNamePlaces,
    numberBox,
} from '../lib/city-picture';
import type { CityPicture } from '../lib/city-picture';
import {
    ABOVE_LETTERS,
    BOARD,
    MIDDLE,
    namePlace,
    nameWidth,
    showsNames,
} from '../lib/map-view';
import type { BoardPart, Box } from '../lib/map-view';
import { cityName } from '../lib/names';
import { badgePlaces } from '../lib/outbreak-badges';
import { POSITIONS } from '../lib/positions.test-helper';
import { event, saved } from '../lib/saved.test-helper';
import { distance, tripsOf } from '../lib/trips';
import type { Trip } from '../lib/trips';
import type { EventData, Fever, Match } from '../types';
import { MapDrawing } from './world-map';

const english = { locale: 'en', texts: {} };

beforeEach(() => setLocaleFrom({ locale: 'en', translations: english }));

function markup(
    {
        name = 'start',
        scale = 0.6,
        picked = null,
        picture = null,
        trips = [],
        numbers,
        part,
    }: {
        name?: string;
        scale?: number;
        picture?: string | null;
        trips?: Trip[];
        numbers?: Map<string, number[]>;
        part?: BoardPart;
        picked?: Parameters<typeof MapDrawing>[0]['picked'];
    } = {},
    changes: Partial<Match> = {},
): string {
    const table = saved(name, changes);
    const { cities } = table.map;

    return renderToStaticMarkup(
        createElement(MapDrawing, {
            table,
            scale,
            marks: cityMarks(table.match),
            picked,
            isShaded: picked !== null,
            picture,
            trips,
            numbers,
            numberPlaces:
                numbers &&
                badgePlaces(
                    numbers,
                    table.map,
                    cityPictures(table, scale),
                    showsNames(scale)
                        ? cities
                        : cities.filter(
                              ({ id }) =>
                                  id === picked?.cityId || id === picked?.from,
                          ),
                    scale,
                    part ?? BOARD,
                ),
            part,
        }),
    );
}

/** The markup of each layer in the order that they are drawn, with that of each city in it. */
function layersOf(
    html: string,
): { name: string; cities: [string, string][] }[] {
    return html
        .split('<g data-layer="')
        .slice(1)
        .map((layer) => ({
            name: layer.slice(0, layer.indexOf('"')),
            cities: layer
                .split('<g data-city="')
                .slice(1)
                .map((city) => [
                    city.slice(0, city.indexOf('"')),
                    `<g data-city="${city}`,
                ]),
        }));
}

/** All that a city shows, without its disc and its name. */
const cityOf = (html: string, id: string) =>
    layersOf(html)
        .filter(({ name }) => !name.endsWith('discs'))
        .flatMap(({ cities }) => cities)
        .filter(([city]) => city === id)
        .map(([, inside]) => inside)
        .join('');

/** The place of each picture and number on the map, with the groups around it. */
function placesIn(html: string) {
    const zeros: number[][] = [];
    const places: Record<'name' | 'x' | 'y' | 'width' | 'height', unknown>[] =
        [];

    for (const [, end, tag, attributes] of html.matchAll(
        /<(\/?)(g|svg|text)\b([^>]*)>/g,
    )) {
        if (end) {
            zeros.pop();
            continue;
        }

        const read = (name: string) =>
            new RegExp(` ${name}="([^"]*)"`).exec(attributes)?.[1];
        const [, right = 0, down = 0] =
            /translate\((\S+) (\S+)\)/.exec(read('transform') ?? '') ?? [];
        const [x, y] = zeros.at(-1) ?? [0, 0];

        zeros.push([x + Number(right), y + Number(down)]);

        if (tag !== 'g') {
            places.push({
                name: read('data-art') ?? tag,
                x: x + Number(read('x')),
                y: y + Number(read('y')),
                width: Number(read('width') ?? read('font-size')),
                height: Number(read('height') ?? read('font-size')),
            });
        }
    }

    return places;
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

        expect(count(html, /data-lamp="city-/g)).toBe(48);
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

/** The disc of a city. */
const discOf = (id: string, scale = 0.75) =>
    layersOf(markup({ scale }))
        .filter(({ name }) => name.endsWith('discs'))
        .flatMap(({ cities }) => cities)
        .find(([city]) => city === id)![1];

describe('a city', () => {
    const PICTURE = '/objects.avif';
    const { objects } = saved('start').map.sheet;

    const tunis = (
        pieces: Partial<Record<Fever, number>>,
        {
            scale = 0.75,
            picture = PICTURE,
            ...changes
        }: { scale?: number; picture?: string | null } & Partial<Match> = {},
    ) =>
        cityOf(
            markup(
                { scale, picture },
                { pieces: { tunis: pieces }, ...changes },
            ),
            'tunis',
        );
    /** The objects of the sheet that it shows, by layer. A shadow has the name of its object. */
    const artOf = (html: string) =>
        [...html.matchAll(/<svg data-art="([^"]+)" viewBox="([^"]+)"/g)].map(
            ([, name, cell]) => [name, cell],
        );
    const cell = (name: string) => objects[name].cell.join(' ');
    const shadow = (name: string) => objects[name].shadow.cell.join(' ');

    it('shows up to three pieces one by one, in three bodies, each with its shadow', () => {
        const html = tunis({ moss: 2 });

        expect(artOf(html)).toEqual([
            ['moss-0', shadow('moss-0')],
            ['moss-1', shadow('moss-1')],
            ['moss-0', cell('moss-0')],
            ['moss-1', cell('moss-1')],
        ]);
        expect(html).toContain(`<image href="${PICTURE}"`);
        expect(textOf(html)).toBe('');
    });

    it.each([
        ['one by one', { moss: 3 }, 0.75],
        ['with a number', { moss: 3 }, 0.3],
    ])(
        'has shadows, objects and numbers where the layout puts them, as large as it says, %s',
        (_, pieces, scale) => {
            const table = saved('start', { pieces: { tunis: pieces } });
            const { x, y } = table.map.cities.find(({ id }) => id === 'tunis')!;
            const { grounds, objects: things } = cityPictures(table, scale).get(
                'tunis',
            )!;
            const art =
                (part: 'object' | 'shadow') =>
                (thing: (typeof things)[number]) => {
                    const { covers } =
                        part === 'object'
                            ? objects[thing.name]
                            : objects[thing.name].shadow;
                    const [left, top, right, bottom] = covers.map(
                        (side) => side * thing.size,
                    );

                    return {
                        name: thing.name,
                        x: expect.closeTo(x * scale + thing.x + left),
                        y: expect.closeTo(y * scale + thing.y + top),
                        width: expect.closeTo(right - left),
                        height: expect.closeTo(bottom - top),
                    };
                };

            expect(placesIn(tunis(pieces, { scale }))).toEqual([
                ...grounds.map(art('shadow')),
                ...grounds.map(art('object')),
                ...things.map(art('shadow')),
                ...things.map(art('object')),
                ...things.flatMap(({ number }) =>
                    number
                        ? {
                              name: 'text',
                              x: expect.closeTo(x * scale + number.x),
                              y: expect.closeTo(y * scale + number.y),
                              width: number.size,
                              height: number.size,
                          }
                        : [],
                ),
            ]);
        },
    );

    it.each([
        ['in the whole map on a phone', { moss: 2 }, 0.3, '2'],
        ['with more than it has room for', { ember: 3, moss: 1 }, 0.75, '31'],
    ])(
        'shows one object with a number for each fever %s',
        (_, pieces, scale, numbers) => {
            const html = tunis(pieces, { scale });

            expect(count(html, /data-piece=/g)).toBe(
                Object.keys(pieces).length,
            );
            expect(textOf(html)).toBe(numbers);
        },
    );

    it('has broken ground under three pieces of a fever, at both scales', () => {
        for (const scale of [0.3, 0.75]) {
            expect(artOf(tunis({ moss: 3 }, { scale })).slice(0, 2)).toEqual([
                ['moss-ground', shadow('moss-ground')],
                ['moss-ground', cell('moss-ground')],
            ]);
            expect(tunis({ moss: 2 }, { scale })).not.toContain('moss-ground');
        }
    });

    it('shows a cured fever and its ground as objects of their own', () => {
        const names = artOf(
            tunis({ moss: 3 }, { cured: ['glass', 'moss'] }),
        ).map(([name]) => name);

        expect(new Set(names)).toEqual(
            new Set([
                'moss-cured-ground',
                'moss-cured-0',
                'moss-cured-1',
                'moss-cured-2',
            ]),
        );
    });

    it('shows its pawns, the own one in front, and its station', () => {
        const html = markup({ scale: 0.3, picture: PICTURE });

        expect(
            [...cityOf(html, 'goteborg').matchAll(/data-pawn="(\d)"/g)].map(
                ([, seat]) => seat,
            ),
        ).toEqual(['2', '1', '0']);
        expect(count(cityOf(html, 'goteborg'), /data-station/g)).toBe(1);
        expect(cityOf(html, 'riga')).not.toMatch(/data-pawn|data-station/);
    });

    it.each([PICTURE, null])(
        'has the symbol of its role on a pawn with room for it, over the pawn: %s',
        (picture) => {
            const { seats } = saved('start').match;
            const pawns = (scale: number) =>
                cityOf(
                    markup(
                        { scale, picture },
                        {
                            pieces: {},
                            seats: seats.map((seat, index) => ({
                                ...seat,
                                cityId: index === 1 ? 'riga' : 'porto',
                            })),
                        },
                    ),
                    'riga',
                );

            expect(pawns(0.79)).toMatch(
                /<g data-pawn="1"><svg.*?<\/svg><g><circle[^>]*><\/circle><svg[^>]* data-role="scientist"/,
            );
            expect(pawns(0.3)).toContain('data-pawn="1"');
            expect(pawns(0.3)).not.toContain('data-role');
        },
    );

    it('is a disc with the colour and the symbol of the fever that its region has in this match', () => {
        const { fevers } = saved('start').match;
        const discs = (changes: Partial<Match> = {}) =>
            Object.fromEntries(
                layersOf(markup({}, changes))
                    .filter(({ name }) => name.endsWith('discs'))
                    .flatMap(({ cities }) => cities)
                    .map(([id, inside]) => [
                        id,
                        [
                            /fill="url\(#disc-(\w+)\)"/.exec(inside)![1],
                            /data-fever="(\w+)"/.exec(inside)![1],
                        ],
                    ]),
            );
        const expected = (drawn: Match['fevers']) =>
            Object.fromEntries(
                saved('start').map.cities.map(({ id, region }) => [
                    id,
                    [drawn[region], drawn[region]],
                ]),
            );
        const other = {
            ...fevers,
            americas: fevers.europe,
            europe: fevers.americas,
        };

        expect(discs()).toEqual(expected(fevers));
        expect(discs({ fevers: other })).toEqual(expected(other));
        expect(discs({ pieces: { tunis: { moss: 3 } } })).toEqual(
            expected(fevers),
        );
    });

    it('has a disc in system colours for more contrast and forced colours, with its symbol', () => {
        const disc = discOf('tunis');

        expect(count(disc, /contrast-more:fill-\[Canvas(Text)?\]/g)).toBe(3);
        expect(count(disc, /forced-colors:fill-\[Canvas(Text)?\]/g)).toBe(3);
        expect(disc).toMatch(
            /data-fever="\w+" class="[^"]*forced-colors:text-\[CanvasText\]/,
        );
    });

    it('has a disc of 26 units that is never smaller than 12 px', () => {
        const widthAt = (scale: number) =>
            2 *
            Number(
                /<circle r="([^"]+)" fill="url\(#disc/.exec(
                    discOf('tunis', scale),
                )![1],
            );

        // The dark edge lies over the outermost part.
        expect(widthAt(1)).toBeCloseTo(26, -1);
        expect(widthAt(0.2)).toBeGreaterThan(11);
        expect(widthAt(0.2)).toBeLessThan(12.1);
    });

    it('has a dark edge round its objects, and flat symbols have their own', () => {
        const edged = (picture: string | null) =>
            /<g data-layer="objects"><g data-city="[^"]+"[^>]*>/.exec(
                markup({ picture }),
            )![0];

        expect(edged(PICTURE)).toContain('filter="url(#object-edge)"');
        expect(edged(null)).not.toContain('filter');
        expect(count(markup(), /<filter id="object-edge"/g)).toBe(1);
    });

    it('has its disc over every shadow, but under its own fever pieces', () => {
        const html = markup({}, { pieces: { tunis: { ember: 1 } } });
        const layerOf = (id: string) =>
            layersOf(html)
                .filter(
                    ({ name, cities }) =>
                        name.endsWith('discs') &&
                        cities.some(([city]) => city === id),
                )
                .map(({ name }) => name);

        expect(layerOf('tunis')).toEqual(['discs']);
        expect(layerOf('goteborg')).toEqual(['clear-discs']);
    });

    it('is as large for the lamp whatever is in it', () => {
        const lampOf = (pieces: Partial<Record<Fever, number>>) =>
            /<rect data-lamp="city-tunis"[^>]*>/.exec(
                markup({}, { pieces: { tunis: pieces } }),
            )![0];

        expect(lampOf({})).toBe(lampOf({ ember: 3, moss: 2 }));
        expect(lampOf({})).toContain('width="66"');
    });

    describe('without the picture', () => {
        const flat = (
            pieces: Partial<Record<Fever, number>>,
            changes: Partial<Match> & { scale?: number } = {},
        ) => tunis(pieces, { picture: null, ...changes });
        /** The middle of each thing that has a place of its own. */
        const middlesOf = (html: string) =>
            [
                ...html.matchAll(
                    /data-(?:piece|pawn|station)="[^"]*"><svg([^>]*)>/g,
                ),
            ].map(([, attributes]) => {
                const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(
                    (name) =>
                        Number(
                            new RegExp(` ${name}="([^"]+)"`).exec(
                                attributes,
                            )![1],
                        ),
                );

                return [x + width / 2, y + height / 2];
            });

        it('has a flat symbol for each object, in the same places and with the same numbers', () => {
            const [stations, seats] = [
                ['tunis'],
                saved('start').match.seats.map((seat) => ({
                    ...seat,
                    cityId: 'tunis',
                })),
            ];

            for (const scale of [0.3, 0.75]) {
                for (const pieces of [{ moss: 1 }, { ember: 3, moss: 2 }]) {
                    const html = flat(pieces, { scale, stations, seats });
                    const art = tunis(pieces, { scale, stations, seats });

                    expect(html).not.toContain('<image');
                    expect(textOf(html)).toBe(textOf(art));

                    // The cell of an object has about a pixel of clear room round it.
                    middlesOf(html).forEach(([x, y], index) => {
                        const [artX, artY] = middlesOf(art)[index];

                        expect(Math.hypot(x - artX, y - artY)).toBeLessThan(1);
                    });
                    expect(middlesOf(html)).toHaveLength(middlesOf(art).length);
                }
            }
        });

        it('has each symbol as large as fits in the place of its object', () => {
            const position = { stations: ['tunis'] };
            const table = saved('start', {
                pieces: { tunis: { ember: 1, moss: 1 } },
                ...position,
            });
            const sizes = cityPictures(table, 0.75)
                .get('tunis')!
                .objects.map(({ body: { left, right, top, bottom } }) =>
                    Math.min(right - left, bottom - top),
                );

            expect(
                placesIn(flat({ ember: 1, moss: 1 }, position)).map(
                    ({ width, height }) => [width, height],
                ),
            ).toEqual(sizes.map((size) => [size, size]));
        });

        it('tells each fever by a shape of its own', () => {
            const shapes = (['ember', 'glass', 'moss', 'static'] as const).map(
                (fever) => / d="([^"]+)"/.exec(flat({ [fever]: 2 }))![1],
            );

            expect(new Set(shapes).size).toBe(4);
        });

        it('has a ground under three pieces', () => {
            expect(flat({ moss: 3 })).toContain('data-full="moss"');
            expect(flat({ moss: 2 })).not.toContain('data-full');
        });
    });
});

describe('the order', () => {
    const ORDER = [
        'discs',
        'ground-shadows',
        'grounds',
        'rings',
        'shadows',
        'clear-discs',
        'objects',
        'numbers',
    ];

    it('has the objects of all cities over every shadow, ground and ring, from the back to the front', () => {
        const html = markup({ scale: 0.3, picture: '/objects.avif' });
        const layers = layersOf(html);
        const { cities } = saved('start').map;
        const heights = layers[6].cities.map(
            ([id]) => cities.find((city) => city.id === id)!.y,
        );

        // The second set is for a picked city, and empty.
        expect(layers.map(({ name }) => name)).toEqual([
            ...ORDER,
            ...ORDER,
            'names',
        ]);
        expect(heights.length).toBeGreaterThan(5);
        expect(heights).toEqual(heights.toSorted((a, b) => a - b));
        expect(html.lastIndexOf('data-link')).toBeLessThan(
            html.indexOf('data-layer'),
        );
    });

    it('has the shade over all but the picked city, the one that the pawn leaves, the way and the names', () => {
        const html = markup({
            scale: 0.3,
            picture: '/objects.avif',
            picked: { cityId: 'rotterdam', from: 'goteborg' },
        });
        const [under, over] = html.split(/<rect[^>]*fill-shade-down[^>]*>/);
        const idsIn = (part: string) =>
            new Set(
                layersOf(part)
                    .filter(({ name }) => name !== 'names')
                    .flatMap(({ cities }) => cities.map(([id]) => id)),
            );

        expect(idsIn(over)).toEqual(new Set(['goteborg', 'rotterdam']));
        expect(idsIn(under).size).toBe(46);
        expect(over).toContain('data-way');
        expect(namesOf(over)).toHaveLength(2);
        expect(namesOf(under)).toEqual([]);
    });
});

describe('the marks for where you can go', () => {
    const marksOf = (html: string) =>
        layersOf(html)
            .flatMap(({ cities }) => cities)
            .flatMap(([id, inside]) => {
                const [, mark] = /data-mark="(\w+)"/.exec(inside) ?? [];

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
            /data-mark="\w+".*?<\/g>/.exec(cityOf(html, id))![0];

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
                    picture: null,
                }),
            );
        const lineOf = (kind: 'card' | 'protected') =>
            /data-mark="\w+".*?<\/g>/.exec(cityOf(draw(kind), 'helsinki'))![0];

        expect(marksOf(draw('protected'))).toEqual([['helsinki', 'protected']]);
        expect(lineOf('protected')).toContain('stroke-linecap="round"');
        expect(lineOf('card')).not.toContain('stroke-linecap');
    });

    it('have a dashed line round the one that the guide waits for', () => {
        const { match, map, rules } = saved('start');
        const html = renderToStaticMarkup(
            createElement(MapDrawing, {
                table: { match, map, rules },
                scale: 0.6,
                marks: new Map([['rotterdam', 'guide' as const]]),
                picked: null,
                isShaded: false,
                picture: null,
            }),
        );
        const [ring, , dark, dashed] = [
            .../data-mark="guide".*?<\/g>/
                .exec(cityOf(html, 'rotterdam'))![0]
                .matchAll(/<ellipse[^>]*>/g),
        ].map(([ellipse]) => ellipse);
        const widthOf = (ellipse: string) =>
            Number(/rx="([\d.]+)"/.exec(ellipse)![1]);

        expect(marksOf(html)).toEqual([['rotterdam', 'guide']]);
        expect(dashed).toContain('stroke-dasharray');
        expect(dark).not.toContain('stroke-dasharray');
        expect(widthOf(dashed)).toBeGreaterThan(widthOf(ring));
    });

    it('give way to the one of the picked city', () => {
        const html = markup({
            picked: { cityId: 'helsinki', from: 'goteborg' },
        });

        expect(marksOf(html)).toEqual([['helsinki', 'picked']]);
        // Gold, and whole.
        expect(cityOf(html, 'helsinki')).toContain('stroke-(--color-picked)');
        expect(cityOf(html, 'helsinki')).not.toContain('stroke-dasharray');
    });
});

describe('what travels', () => {
    const PICTURE = '/objects.avif';
    const [WHOLE, CLOSE] = [0.3, 0.75];
    const { map } = saved('start');
    const { objects } = map.sheet;

    const flight = event('pawn_moved', {
        seat: 1,
        from: 'goteborg',
        to: 'helsinki',
        kind: 'direct-flight',
        link: null,
        card: null,
    });

    /** The layer of it, with a trip of the second seat from Göteborg to Helsinki. */
    function layer({
        kind = 'direct-flight',
        link = null,
        scale = CLOSE,
        picture = PICTURE,
    }: Partial<Pick<EventData['pawn_moved'], 'kind' | 'link'>> & {
        scale?: number;
        picture?: string | null;
    } = {}) {
        const moved = event('pawn_moved', {
            ...flight.data,
            kind,
            link,
        } as EventData['pawn_moved']);
        const html = markup(
            { scale, picture, trips: tripsOf([moved], map, scale) },
            {
                seats: saved('start').match.seats.map((seat) => ({
                    ...seat,
                    cityId: 'helsinki',
                })),
            },
        );

        return html.slice(
            html.indexOf('<g data-layer="travellers"'),
            html.indexOf('<g data-layer="names"'),
        );
    }

    /** The pictures of the sheet in a part of it, with their place. */
    const artIn = (html: string, attribute: string) =>
        placesIn(html.slice(html.indexOf(`<g ${attribute}="0"`))).filter(
            ({ name }) => name !== 'svg',
        );

    it('lies over the cities and under the names, and nobody hears or presses it', () => {
        const names = layersOf(
            markup({
                picked: { cityId: 'rotterdam', from: 'goteborg' },
                trips: tripsOf([flight], map, CLOSE),
            }),
        ).map(({ name }) => name);

        expect(names.slice(-2)).toEqual(['travellers', 'names']);
        expect(names.filter((name) => name === 'travellers')).toHaveLength(1);
        expect(layer()).toMatch(
            /^<g data-layer="travellers" aria-hidden="true" class="pointer-events-none">/,
        );
    });

    it('is its shadow, then the vehicle with its dark edge, and then the shape of its seat', () => {
        const html = layer({ kind: 'airlift' });
        const parts = [
            'data-trip-shadow="0"',
            'data-trip="0"',
            'filter="url(#object-edge)"',
            'data-art="helicopter-0"',
            'var(--color-player-1)',
        ].map((part) => html.lastIndexOf(part));

        expect(parts).not.toContain(-1);
        expect(parts).toEqual(parts.toSorted((a, b) => a - b));
        expect(artIn(html, 'data-trip-shadow')[0]).toMatchObject({
            name: 'helicopter-0',
            x: objects['helicopter-0'].shadow.covers[0],
            y: objects['helicopter-0'].shadow.covers[1],
        });
    });

    it('can only be seen by its movement', () => {
        const html = layer();

        for (const attribute of [
            'data-trip',
            'data-trip-shadow',
            'data-heading',
        ]) {
            const all = [
                ...html.matchAll(new RegExp(`<g ${attribute}="[^>]*>`, 'g')),
            ];

            expect(all.length).toBeGreaterThan(0);
            expect(all.every(([tag]) => tag.includes('opacity="0"'))).toBe(
                true,
            );
        }
    });

    it.each([
        ['close', CLOSE, 1, 11],
        ['whole', WHOLE, 0.7, 8],
    ])(
        'has a vehicle of its own size in the %s map, with a smaller badge in its middle',
        (_, scale, size, badge) => {
            const html = layer({ kind: 'airlift', scale });
            const [left, , right] = objects['helicopter-0'].covers;
            const [art] = artIn(html, 'data-trip');
            const [, x, y, width] =
                /<svg viewBox="0 0 24 24"[^>]* x="(\S+)" y="(\S+)" width="(\S+)"/.exec(
                    html,
                )!;

            expect(art).toMatchObject({
                x: expect.closeTo(left * size),
                width: expect.closeTo((right - left) * size),
            });
            expect([x, y, width].map(Number)).toEqual([
                -badge / 2,
                -badge / 2,
                badge,
            ]);
        },
    );

    it.each([
        ['plane', 'direct-flight', null],
        ['boat', 'drive-or-ferry', 'sea'],
        ['helicopter', 'to-pawn', null],
    ] as const)(
        'is a flat %s with the same badge while there is no picture',
        (vehicle, kind, link) => {
            const html = layer({ kind, link, picture: null });

            expect(html).not.toContain('<image');
            expect(html).not.toContain('filter=');
            expect(html).toContain(`data-flat="${vehicle}"`);
            expect(html).toContain('var(--color-player-1)');
            expect(
                new Set(
                    ['plane', 'boat', 'helicopter'].filter((name) =>
                        html.includes(`data-flat="${name}"`),
                    ),
                ),
            ).toEqual(new Set([vehicle]));
        },
    );

    it('is the pawn itself over land, as it stands at its goal', () => {
        const html = layer({ kind: 'drive-or-ferry', link: 'land' });
        const pawn = cityPictures(
            saved('start', {
                seats: saved('start').match.seats.map((seat) => ({
                    ...seat,
                    cityId: 'helsinki',
                })),
            }),
            CLOSE,
        )
            .get('helsinki')!
            .objects.find(({ name }) => name === 'pawn-1')!;

        expect(html).not.toContain('data-heading');
        expect(artIn(html, 'data-trip')[0]).toMatchObject({
            name: 'pawn-1',
            x: expect.closeTo(pawn.x + pawn.size * objects['pawn-1'].covers[0]),
            y: expect.closeTo(pawn.y + pawn.size * objects['pawn-1'].covers[1]),
        });
    });

    it('is nothing when nobody travels', () => {
        expect(markup()).not.toContain('data-trip');
    });

    it('leaves the mark of its seat on the shadow of each pawn', () => {
        const html = markup({ picture: PICTURE });

        expect(
            [...html.matchAll(/data-shadow="(pawn[^"]*)"/g)]
                .map(([, mark]) => mark)
                .toSorted(),
        ).toEqual(saved('start').match.seats.map((_, seat) => `pawn-${seat}`));
    });
});

describe('the numbers of the outbreaks', () => {
    /** Each badge: its city and number, its text, its colour, and its box on the map. */
    function badgesIn(html: string) {
        const layer = html.split('data-layer="numbers-of-outbreaks"')[1] ?? '';

        return [
            ...layer.matchAll(
                /translate\((\S+) (\S+)\)"><g data-outbreak="([^"]+)"><rect[^>]* width="([^"]+)" height="([^"]+)"[^>]*class="([^"]*)"[^>]*><\/rect><text[^>]*>([^<]*)</g,
            ),
        ].map(([, x, y, name, width, height, colour, text]) => ({
            name,
            text,
            colour: /--color-(loss|marker-outbreaks)\)/.exec(colour)![1],
            left: Number(x) - Number(width) / 2,
            right: Number(x) + Number(width) / 2,
            top: Number(y) - Number(height) / 2,
            bottom: Number(y) + Number(height) / 2,
        }));
    }

    it('lie on the cities that broke out, over all else and hidden from screen readers', () => {
        const html = markup({
            numbers: new Map([
                ['krakow', [1]],
                ['prague', [2]],
            ]),
        });

        expect(badgesIn(html)).toMatchObject([
            { name: 'krakow-1', text: '1', colour: 'marker-outbreaks' },
            { name: 'prague-2', text: '2', colour: 'marker-outbreaks' },
        ]);
        expect(layersOf(html).at(-1)!.name).toBe('numbers-of-outbreaks');
        expect(html).toMatch(
            /data-layer="numbers-of-outbreaks" aria-hidden="true" font-size="12"/,
        );
    });

    it('are both there for a city that broke out twice, in a wider badge over the first', () => {
        const [first, both] = badgesIn(
            markup({ numbers: new Map([['riga', [1, 4]]]) }),
        );

        expect(first).toMatchObject({ text: '1' });
        expect(both).toMatchObject({ name: 'riga-4', text: '1, 4' });
        expect(both.left).toBeLessThan(first.left);
        expect([both.right, both.top, both.bottom]).toEqual([
            first.right,
            first.top,
            first.bottom,
        ]);
    });

    it('have the colour of a loss for the 8th alone', () => {
        expect(
            badgesIn(
                markup({
                    numbers: new Map([
                        ['riga', [7]],
                        ['tunis', [8]],
                    ]),
                }),
            ).map(({ name, colour }) => [name, colour]),
        ).toEqual([
            ['riga-7', 'marker-outbreaks'],
            ['tunis-8', 'loss'],
        ]);
    });

    it('are none without an outbreak', () => {
        expect(markup()).not.toContain('numbers-of-outbreaks');
    });

    it.each([0.3, 0.33, 0.45, 0.6, 0.75, 1])(
        'cover no number of the pieces, and are never cut off, at %f',
        (scale) => {
            const { map } = saved('start');
            const pieces = { ember: 3, glass: 3, moss: 3, static: 3 };
            const all = Object.fromEntries(
                map.cities.map(({ id }) => [id, pieces]),
            );
            const pictures = cityPictures(
                saved('start', { pieces: all }),
                scale,
            );
            const badges = badgesIn(
                markup(
                    {
                        scale,
                        numbers: new Map(
                            map.cities.map(({ id }) => [id, [1, 4]]),
                        ),
                    },
                    { pieces: all },
                ),
            );

            for (const { name, right, bottom, left, top } of badges) {
                const city = map.cities.find(
                    ({ id }) => id === name.replace(/-\d$/, ''),
                )!;
                const covered = pictures
                    .get(city.id)!
                    .objects.flatMap(({ number }) => number ?? [])
                    .filter(({ x, y, size }) => {
                        const middle = {
                            x: city.x * scale + x,
                            y: city.y * scale + y,
                        };

                        return (
                            middle.x - 0.28 * size < right &&
                            middle.x + 0.28 * size > left &&
                            middle.y - 0.36 * size < bottom &&
                            middle.y + 0.36 * size > top
                        );
                    });

                expect(covered, name).toEqual([]);
                expect(top).toBeGreaterThanOrEqual(0);
                expect(left).toBeGreaterThanOrEqual(-75 * scale);
            }
        },
    );

    /** The names that show, as the browser draws them. */
    const namesIn = (html: string) =>
        [
            ...html.matchAll(
                /<text data-(?:name|edge)="([^"]+)" x="([^"]+)" y="([^"]+)"[^>]*text-anchor="(\w+)"(?:[^>]*translateX\(([^%]+)%\))?[^>]*>([^<]*)</g,
            ),
        ].map(([, id, x, y, anchor, push = 0, text]) => {
            const width = nameWidth(text);
            const before = { start: 0, middle: 0.5, end: 1 }[anchor]!;
            const left = Number(x) + width * (Number(push) / 100 - before);

            return {
                id,
                left,
                right: left + width,
                top: Number(y) - NAME_LINE / 2 + ABOVE_LETTERS,
                bottom: Number(y) + NAME_LINE / 2,
            };
        });

    /** The same names without drawing the map, which takes too long for each of thousands of cases. */
    function namesOn(
        map: ReturnType<typeof saved>['map'],
        pictures: Map<string, CityPicture>,
        named: ReturnType<typeof saved>['map']['cities'],
        scale: number,
        part: BoardPart,
    ) {
        const cityNames = named.map((city) => {
            const width = nameWidth(cityName(city));
            const { left, top } = namePlace(
                city.label,
                pictures.get(city.id)!.box,
                { width, height: NAME_LINE },
            );

            return {
                id: city.id,
                left: city.x * scale + left,
                right: city.x * scale + left + width,
                top: city.y * scale + top + ABOVE_LETTERS,
                bottom: city.y * scale + top + NAME_LINE,
            };
        });
        const edgeNames = showsNames(scale)
            ? edgeNamePlaces(map, scale, part).map(
                  ({ cityId, side, x, middle }) => {
                      const name = cityName(
                          map.cities.find(({ id }) => id === cityId)!,
                      );
                      const width = nameWidth(
                          side === 'left' ? `‹ ${name}` : `${name} ›`,
                      );

                      return {
                          id: cityId,
                          left: side === 'left' ? x : x - width,
                          right: side === 'left' ? x + width : x,
                          top: middle - NAME_LINE / 2 + ABOVE_LETTERS,
                          bottom: middle + NAME_LINE / 2,
                      };
                  },
              )
            : [];

        return [...cityNames, ...edgeNames];
    }

    /** Names or badges with their boxes to a thousandth of a pixel, to compare what is drawn with what is not. */
    const rounded = (all: (Box & { id?: string; name?: string })[]) =>
        all.map(({ id, name, left, right, top, bottom }) => [
            id ?? name,
            ...[left, right, top, bottom].map((side) => side.toFixed(3)),
        ]);

    const meets = (one: Box, other: Box) =>
        one.left < other.right &&
        one.right > other.left &&
        one.top < other.bottom &&
        one.bottom > other.top;
    const cityIdOf = ({ name }: { name: string }) => name.replace(/-\d$/, '');
    const middleOf = ({ left, right, top, bottom }: Box) => ({
        x: (left + right) / 2,
        y: (top + bottom) / 2,
    });
    const gap = (one: Box, other: Box) =>
        Math.hypot(
            Math.max(0, one.left - other.right, other.left - one.right),
            Math.max(0, one.top - other.bottom, other.top - one.bottom),
        );

    /** What is wrong with the places of these numbers. */
    function faultsOf(
        numbers: Map<string, number[]>,
        {
            scale,
            part,
            picked = null,
        }: Pick<
            NonNullable<Parameters<typeof markup>[0]>,
            'scale' | 'part' | 'picked'
        > & { scale: number; part: BoardPart },
        changes: Partial<Match>,
        /** Draws the map too, to see that what is checked here is what it draws. */
        isDrawn: boolean,
        /** Looks for a place without faults that is nearer to the upper left of the city, too. */
        isNearest = false,
    ): string[] {
        const { match, map } = saved('start', changes);
        const pictures = cityPictures({ match, map }, scale);
        const cities = map.cities.map(({ id, x, y }) => {
            const { objects } = pictures.get(id)!;
            const at = (box: Box): Box => ({
                left: x * scale + box.left,
                right: x * scale + box.right,
                top: y * scale + box.top,
                bottom: y * scale + box.bottom,
            });
            const disc = Math.max(13 * scale, 6);

            return {
                id,
                middle: { x: x * scale, y: y * scale },
                things: [
                    { left: -disc, right: disc, top: -disc, bottom: disc },
                    ...objects.map(({ body }) => body),
                ].map(at),
                counts: objects.flatMap(({ number }) =>
                    number ? [at(numberBox(number))] : [],
                ),
            };
        });
        const named = showsNames(scale)
            ? map.cities
            : map.cities.filter(
                  ({ id }) => id === picked?.cityId || id === picked?.from,
              );
        const names = namesOn(map, pictures, named, scale, part);
        const widest = badgePlaces(numbers, map, pictures, named, scale, part);
        // As OutbreakNumbers draws them: 18 px round the first number, and 12 more to its left for each more.
        const badges = [...numbers].flatMap(([cityId, all]) => {
            const place = widest.get(cityId)!;

            return all.map((number, at) => ({
                ...place,
                name: `${cityId}-${number}`,
                left: place.right - 18 - 12 * at,
            }));
        });
        const order = [...numbers.keys()];

        if (isDrawn) {
            const html = markup({ scale, part, picked, numbers }, changes);

            expect(rounded(badgesIn(html))).toEqual(rounded(badges));
            expect(rounded(namesIn(html))).toEqual(rounded(names));
            // Every name that is drawn is one that was read.
            expect(namesIn(html)).toHaveLength(
                count(html, /data-(name|edge)="/g),
            );
        }

        /** What is wrong with a badge in this place. `first` is the part with the first number of its city. */
        const wrongWith = (
            badge: Box,
            first: Box,
            cityId: string,
        ): string[] => {
            const own = cities.find(({ id }) => id === cityId)!;
            const away = ({ things }: typeof own) =>
                Math.min(...things.map((thing) => gap(badge, thing)));
            const ownAway = away(own);

            return [
                ...(own.things.some((thing) => meets(first, thing))
                    ? []
                    : ['is beside its city']),
                ...cities
                    .filter(
                        (other) =>
                            other.id !== cityId && away(other) <= ownAway,
                    )
                    .map(({ id }) => `is as near to ${id}`),
                ...cities
                    .filter(
                        ({ id, middle }) =>
                            id !== cityId &&
                            distance(middleOf(first), middle) <=
                                distance(middleOf(first), own.middle),
                    )
                    .map(({ id }) => `is nearer to the middle of ${id}`),
                ...names
                    .filter((name) => meets(badge, name))
                    .map(({ id }) => `covers the name ${id}`),
                ...cities
                    .filter(({ counts }) =>
                        counts.some((number) => meets(badge, number)),
                    )
                    .map(({ id }) => `covers a number of pieces in ${id}`),
                // Who breaks out first gets its place first.
                ...badges
                    .filter(
                        (other) =>
                            order.indexOf(cityIdOf(other)) <
                                order.indexOf(cityId) && meets(badge, other),
                    )
                    .map(({ name }) => `covers ${name}`),
                ...(badge.left < part.left * scale ||
                badge.right > (part.left + part.width) * scale ||
                badge.top < 0 ||
                badge.bottom > part.height * scale
                    ? ['is cut off']
                    : []),
            ];
        };

        return [...numbers].flatMap(([cityId, all]) => {
            const own = badges.filter((badge) => cityIdOf(badge) === cityId);
            const [first, whole] = [own[0], widest.get(cityId)!];
            const wrong = wrongWith(whole, first, cityId);

            expect(first.right - first.left).toBeCloseTo(18);
            expect(whole.right - whole.left).toBeCloseTo(
                18 + 12 * (all.length - 1),
            );
            expect(whole.bottom - whole.top).toBeCloseTo(18);

            if (wrong.length === 0 && !isNearest) {
                return [];
            }

            // All places a pixel apart where the first number touches the city.
            const { things } = cities.find(({ id }) => id === cityId)!;
            const steps = (from: number, to: number) =>
                Array.from(
                    { length: Math.ceil(to - from) },
                    (_, at) => from + at,
                );
            const corner = {
                x: Math.min(...things.map(({ left }) => left)),
                y: Math.min(...things.map(({ top }) => top)),
            };
            const isFree = (left: number, top: number) => {
                const at = { top, bottom: top + 18, right: left + 18 };

                return (
                    wrongWith(
                        { ...at, left: at.right - 18 - 12 * (all.length - 1) },
                        { ...at, left },
                        cityId,
                    ).length === 0
                );
            };
            /** How far the middle of the first number is from the upper left of the city. */
            const away = (left: number, top: number) =>
                distance({ x: left + 9, y: top + 9 }, corner);
            const places = steps(
                corner.x - 18,
                Math.max(...things.map(({ right }) => right)),
            ).flatMap((left) =>
                steps(
                    corner.y - 18,
                    Math.max(...things.map(({ bottom }) => bottom)),
                ).map((top) => [left, top] as const),
            );

            if (wrong.length === 0) {
                const own = away(first.left, first.top);
                /** On more than the edge of something in the city, whose corners are mostly empty. */
                const isOnCity = (left: number, top: number) =>
                    things.some((thing) => {
                        const across = 0.28 * (thing.right - thing.left);
                        const down = 0.28 * (thing.bottom - thing.top);

                        return meets(
                            { left, top, right: left + 18, bottom: top + 18 },
                            {
                                left: thing.left + across,
                                right: thing.right - across,
                                top: thing.top + down,
                                bottom: thing.bottom - down,
                            },
                        );
                    });

                return places.some(
                    (place) =>
                        away(...place) < own - 2 &&
                        isOnCity(...place) &&
                        isFree(...place),
                )
                    ? [`${cityId} has a nearer place`]
                    : [];
            }

            const isPossible = places.some((place) => isFree(...place));

            return [
                isPossible
                    ? `${cityId} ${wrong.join(', ')}`
                    : `${cityId} has no place`,
                // It is never lost, whatever it has to cover.
                ...wrong.filter((fault) => /beside|cut off/.test(fault)),
            ];
        });
    }

    const WINDOWS: [string, number, BoardPart][] = [
        ['a phone 320 px wide', 0.267, MIDDLE],
        ['a phone 375 px wide', 0.3125, MIDDLE],
        ['a close map on a phone', 0.75, MIDDLE],
        ['a low tablet', 0.42, MIDDLE],
        ['a tablet', 0.553, MIDDLE],
        ['a tablet with the board', 0.569, BOARD],
        ['a desktop of 1366 px', 0.644, BOARD],
        ['a desktop of 1440 px', 0.791, BOARD],
        ['a close map on a desktop', 1, BOARD],
    ];

    /**
     * Where a badge of 18 px has no place without any fault, since the nearest cities are only 30 to 35 px apart. There it
     * covers as little as it can.
     */
    const NO_PLACE: Record<string, Record<string, string[]>> = {
        'a phone 320 px wide': {
            'one outbreak': ['bucharest', 'helsinki', 'krakow', 'prague'],
            'two outbreaks': [
                'accra',
                'addis-ababa',
                'alexandria',
                'anchorage',
                'athens',
                'auckland',
                'brisbane',
                'bucharest',
                'busan',
                'casablanca',
                'goteborg',
                'halifax',
                'hanoi',
                'havana',
                'helsinki',
                'kathmandu',
                'krakow',
                'manaus',
                'marseille',
                'panama-city',
                'porto',
                'prague',
                'reykjavik',
                'rotterdam',
                'salvador',
                'sapporo',
                'singapore',
                'tashkent',
            ],
            'every piece that a city can have': [
                'addis-ababa',
                'alexandria',
                'anchorage',
                'athens',
                'brisbane',
                'bucharest',
                'busan',
                'casablanca',
                'chittagong',
                'colombo',
                'goteborg',
                'halifax',
                'hanoi',
                'havana',
                'helsinki',
                'kathmandu',
                'krakow',
                'manaus',
                'marseille',
                'muscat',
                'nairobi',
                'panama-city',
                'porto',
                'prague',
                'reykjavik',
                'rotterdam',
                'sapporo',
                'tashkent',
                'tunis',
            ],
            'no piece left': ['bucharest', 'houston', 'marseille'],
            'real matches': [
                'accra',
                'athens',
                'brisbane',
                'chittagong',
                'colombo',
                'dakar',
                'goteborg',
                'havana',
                'krakow',
                'manaus',
                'marseille',
                'muscat',
                'nairobi',
                'panama-city',
                'prague',
                'rotterdam',
                'salvador',
                'singapore',
                'tunis',
            ],
        },
        'a phone 375 px wide': {
            'two outbreaks': [
                'alexandria',
                'anchorage',
                'athens',
                'bucharest',
                'halifax',
                'havana',
                'krakow',
                'manaus',
                'marseille',
                'panama-city',
                'prague',
                'rotterdam',
            ],
            'every piece that a city can have': [
                'alexandria',
                'anchorage',
                'athens',
                'bucharest',
                'goteborg',
                'halifax',
                'hanoi',
                'havana',
                'krakow',
                'manaus',
                'marseille',
                'muscat',
                'panama-city',
                'prague',
                'reykjavik',
                'rotterdam',
                'tunis',
            ],
            'real matches': ['colombo', 'muscat', 'nairobi', 'singapore'],
        },
    };

    describe.each(WINDOWS)('on %s', (window, scale, part) => {
        const { map } = saved('start');
        const linkedTo = (id: string) =>
            map.links.flatMap(({ from, to }) =>
                from === id ? [to] : to === id ? [from] : [],
            );
        /** A city that broke out, twice or once, and the full ones beside it after it. */
        const chainFrom = (id: string, own: number[]) =>
            new Map([
                [id, own],
                ...linkedTo(id)
                    .slice(0, 4)
                    .map((other, index): [string, number[]] => [
                        other,
                        [index + 5],
                    ]),
            ]);
        /** These fevers in the city, and a full one in each that is linked to it. That is as full as a match can get there. */
        const around = (id: string, fevers: Partial<Record<Fever, number>>) =>
            Object.fromEntries([
                ...linkedTo(id).map((other) => [other, { ember: 3 }]),
                [id, fevers],
            ]);

        const expectOnly = (faults: string[], noPlace: string[] = []) =>
            expect([...new Set(faults)].toSorted()).toEqual(
                noPlace.map((id) => `${id} has no place`),
            );

        it.each<[string, number[], Partial<Record<Fever, number>>]>([
            ['one outbreak', [1], { ember: 3 }],
            ['two outbreaks', [1, 4], { glass: 3 }],
            [
                'every piece that a city can have',
                [1],
                { ember: 3, glass: 3, moss: 3, static: 3 },
            ],
            ['no piece left', [1], {}],
        ])(
            'lies on its own city and covers no name and no number: %s',
            (state, own, fevers) => {
                expectOnly(
                    map.cities.flatMap(({ id }, index) =>
                        faultsOf(
                            chainFrom(id, own),
                            {
                                scale,
                                part,
                                // On a phone only these two have names.
                                picked: { cityId: id, from: linkedTo(id)[0] },
                            },
                            { pieces: around(id, fevers), stations: [] },
                            index === 0,
                        ),
                    ),
                    NO_PLACE[window]?.[state],
                );
            },
        );

        it('lies in the nearest place that has no fault', () => {
            expect(
                map.cities.flatMap(({ id }) =>
                    faultsOf(
                        new Map([[id, [1]]]),
                        { scale, part },
                        { pieces: around(id, { ember: 3 }), stations: [] },
                        false,
                        true,
                    ).filter((fault) => fault.endsWith('nearer place')),
                ),
            ).toEqual([]);
        });

        it('does so in real matches, in Swedish', () => {
            setLocaleFrom({
                locale: 'sv',
                translations: {
                    locale: 'sv',
                    texts: JSON.parse(readFileSync('lang/sv.json', 'utf8')),
                },
            });

            expectOnly(
                map.cities.flatMap(({ id, region }, index) => {
                    const { seats, pieces, ...position } =
                        POSITIONS[index % POSITIONS.length];
                    const { match } = saved('start');
                    const numbers = chainFrom(id, [1, 4]);

                    return faultsOf(
                        numbers,
                        { scale, part, picked: { cityId: id, from: null } },
                        {
                            ...position,
                            pieces: {
                                ...pieces,
                                ...Object.fromEntries(
                                    [...numbers.keys()].map((cityId) => [
                                        cityId,
                                        {
                                            ...pieces[cityId],
                                            [match.fevers[region]]: 3,
                                        },
                                    ]),
                                ),
                            },
                            seats: match.seats.map((seat, at) => ({
                                ...seat,
                                // The first stands in the city itself.
                                cityId: [id, ...seats][at] ?? id,
                            })),
                        },
                        index === 0,
                    );
                }),
                NO_PLACE[window]?.['real matches'],
            );
        });
    });
});
