import { isValidElement } from 'react';
import type { ReactElement, RefObject } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { draw, leave } from '../fakes.test-helper';
import { cityPictures } from '../lib/city-picture';
import { BOARD } from '../lib/map-view';
import { event, saved } from '../lib/saved.test-helper';
import type { EventData, Fever, Match, MatchEvent, Table } from '../types';
import type { News } from '../use-match';
import { WorldMap } from './world-map';

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../fakes.test-helper')).hooks,
}));

const TOKENS: Record<string, string> = {
    // As the build writes them.
    '--time-move': '.32s',
    '--time-settle': '.42s',
    '--time-moment': '1.2s',
    '--ease-settle': 'ease-out',
};

const [WHOLE, CLOSE] = [0.3, 0.75];

/** Between two pictures of the browser, in milliseconds. */
const FRAME = 16;

type Pieces = Match['pieces'];

/** What was started on an element of the map. */
type Started = {
    element: Drawn;
    keyframes: unknown;
    options: {
        duration: number;
        delay?: number;
        fill?: string;
        easing?: string;
    };
    finish: () => void;
};

/** An element of the map, read from its markup. */
type Drawn = {
    tag: string;
    attributes: Record<string, string>;
    parent: Drawn | null;
    inside: Drawn[];
    text: string;
};

let table: Table;
let news: News | null;
let scale: number;
let board: Drawn;
let mapRef: RefObject<unknown> | null;
let drawnHtml: string;
let started: Started[];
let isReduced: boolean;
let pictures: (() => void)[];
/** What the page listens to, by the name of the event. */
let listeners: Record<string, Set<(event?: object) => void>>;
/** The part of the board that shows, in board units from its left edge. */
let shown: { left: number; top: number; width: number; height: number };

beforeEach(() => {
    vi.useFakeTimers();
    news = null;
    scale = CLOSE;
    drawnHtml = '';
    mapRef = null;
    started = [];
    isReduced = false;
    pictures = [];
    listeners = {
        pointerdown: new Set(),
        keydown: new Set(),
        click: new Set(),
    };
    shown = { left: 0, top: 0, width: BOARD.width, height: BOARD.height };
    vi.stubGlobal('document', {
        hidden: false,
        addEventListener: (type: string, listener: () => void) =>
            listeners[type].add(listener),
        removeEventListener: (type: string, listener: () => void) =>
            listeners[type].delete(listener),
    });
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) =>
        setTimeout(callback, FRAME),
    );
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
    vi.stubGlobal('getComputedStyle', () => ({
        getPropertyValue: (name: string) => TOKENS[name],
    }));
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)' && isReduced,
        addEventListener: () => {},
        removeEventListener: () => {},
    }));
    vi.stubGlobal(
        'Image',
        class {
            decode = () =>
                new Promise<void>((resolve) => pictures.push(resolve));
        },
    );
});

afterEach(() => {
    leave();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

/** The markup as elements that can be found, and that keep what is started on them. */
function parse(html: string): Drawn {
    const root: Drawn = {
        tag: 'svg',
        attributes: {},
        parent: null,
        inside: [],
        text: '',
    };
    let at = root;

    for (const [, end, tag, attributes, text] of html.matchAll(
        /<(\/?)(\w+)([^>]*)>([^<]*)/g,
    )) {
        if (end) {
            at = at.parent!;
        } else {
            const element: Drawn = {
                tag,
                attributes: Object.fromEntries(
                    [...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].map(
                        ([, name, value]) => [name, value],
                    ),
                ),
                parent: at,
                inside: [],
                text,
            };

            at.inside.push(element);
            at = element;
        }
    }

    for (const element of [root, ...allIn(root)]) {
        Object.assign(element, {
            querySelectorAll: (selector: string) =>
                allIn(element).filter((one) =>
                    matches(one, selector.split(' ')),
                ),
            getAttribute: (name: string) => element.attributes[name] ?? null,
            getAnimations: () => [],
            getBoundingClientRect: () => ({ x: 0, y: 0 }),
            animate: (
                keyframes: unknown,
                options: Started['options'],
            ): Started => {
                const animation = {
                    element,
                    keyframes,
                    options,
                    finish: vi.fn(),
                };

                started.push(animation);

                return animation;
            },
        });
    }

    return root;
}

const allIn = (element: Drawn): Drawn[] =>
    element.inside.flatMap((one) => [one, ...allIn(one)]);

/** For selectors of tags and attributes, apart or with ">" between them. */
function matches(element: Drawn, selector: string[]): boolean {
    const rest = [...selector];
    const own = rest.pop()!;
    const [, name, value] = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(own) ?? [];
    const isIt =
        name === undefined
            ? element.tag === own
            : name in element.attributes &&
              (value === undefined || element.attributes[name] === value);

    if (!isIt || rest.length === 0) {
        return isIt;
    }

    const parents = [];

    for (let at = element.parent; at !== null; at = at.parent) {
        parents.push(at);
    }

    return rest.at(-1) === '>'
        ? parents.length > 0 && matches(parents[0], rest.slice(0, -1))
        : parents.some((parent) => matches(parent, rest));
}

function find(
    at: unknown,
    isIt: (props: Record<string, unknown>) => boolean,
): ReactElement<Record<string, unknown>> | undefined {
    if (Array.isArray(at)) {
        return at
            .map((one) => find(one, isIt))
            .find((found) => found !== undefined);
    }

    if (!isValidElement<Record<string, unknown>>(at)) {
        return undefined;
    }

    return isIt(at.props) ? at : find(at.props.children, isIt);
}

/** Draws the map as React does: the elements are there before the layout effects run. */
function render() {
    draw(() => {
        const page = WorldMap({
            table,
            news,
            view: {
                scroller: {
                    current: {
                        getBoundingClientRect: () => ({
                            left: shown.left * scale,
                            top: shown.top * scale,
                            right: (shown.left + shown.width) * scale,
                            bottom: (shown.top + shown.height) * scale,
                        }),
                    },
                },
                scale,
                space: { above: 0, below: 0 },
                part: BOARD,
                isScrollable: true,
            } as unknown as Parameters<typeof WorldMap>[0]['view'],
            marks: new Map(),
            picked: null,
            isShaded: false,
            onPress: () => {},
            onOpen: () => {},
        });
        const map = find(page, (props) => 'data-map' in props);

        // Without a size there is no map, and React empties its ref.
        if (map === undefined) {
            if (mapRef !== null) {
                mapRef.current = null;
            }

            return;
        }

        const html = renderToStaticMarkup(map.props.children as ReactElement);

        // The same elements while nothing changes, as in the browser.
        if (html !== drawnHtml) {
            drawnHtml = html;
            board = parse(html);
        }

        mapRef = map.props.ref as RefObject<unknown>;
        mapRef.current = board;
    });
}

function open(pieces: Pieces, changes: Partial<Match> = {}) {
    table = saved('start', { pieces, version: 5, ...changes });
    render();
}

/** The next position, as the answer to a move. */
function answer(
    pieces: Pieces,
    events: MatchEvent[] = [],
    changes: Partial<Match> = {},
) {
    const { match: before } = table;

    table = saved('start', { pieces, version: before.version + 1, ...changes });
    news = { before, events };
    render();
}

function zoom(to: number) {
    scale = to;
    render();
}

/** The next position, when it was asked for. */
function recover(pieces: Pieces) {
    table = saved('start', { pieces, version: table.match.version + 1 });
    news = null;
    render();
}

const treated = (cityId: string, fever: Fever, pieces: number) =>
    event('fever_treated', { seat: 0, cityId, fever, pieces });
const infected = (
    cityId: string,
    fever: Fever,
    pieces: number,
    epidemic = false,
) =>
    event('city_infected', {
        cityId,
        fever,
        pieces,
        epidemic,
        isProtected: false,
    });

async function loadPictures() {
    pictures.forEach((load) => load());
    await vi.advanceTimersByTimeAsync(0);
    render();
}

/** The pieces cut from the sheet, without their shadows and the ground. */
const artOf = (element: Drawn) =>
    allIn(element)
        .filter((one) => matches(one, ['[data-layer="objects"]', 'image']))
        .map(({ parent }) => parent!.attributes['data-art'])
        .filter((name) => !/^(pawn|station)/.test(name));

/** Where the pieces of a fever stand in Tunis with these in it, as `whereabouts` tells it. */
const placesOf = (pieces: Partial<Record<Fever, number>>, fever: Fever) =>
    cityPictures(saved('start', { pieces: { tunis: pieces } }), scale)
        .get('tunis')!
        .objects.filter(({ kind }) => kind === fever)
        .map(({ body: { left, right, top, bottom } }) => ({
            what: `tunis ${fever}`,
            x: expect.closeTo((left + right) / 2),
            y: expect.closeTo((top + bottom) / 2),
        }));

/** The city, the fever and the place in the city of what moves, from the elements around it. */
function whereabouts(element: Drawn) {
    const symbol = allIn(element).find((one) => 'data-fever' in one.attributes);
    const [left, top] = symbol
        ? (['x', 'y'] as const).map(
              (name) =>
                  Number(symbol.attributes[name]) +
                  Number(symbol.attributes.width) / 2,
          )
        : [0, 0];
    const { cityId, x, y } = zeroOf(symbol ?? element);

    return {
        what: `${cityId} ${symbol?.attributes['data-fever']}`,
        x: x + left,
        y: y + top,
    };
}

/** The city of an element, and where its 0 0 is from the middle of that city. What grows or shrinks does so around it. */
function zeroOf(element: Drawn) {
    let [x, y] = [0, 0];
    let at = element;

    while (!('data-city' in at.attributes)) {
        const [, right, down] =
            /translate\((\S+) (\S+)\)/.exec(at.attributes.transform ?? '') ??
            [];

        x += Number(right ?? 0);
        y += Number(down ?? 0);
        at = at.parent!;
    }

    return { cityId: at.attributes['data-city'], x, y };
}

/** The shadow in an element: whose it is, the point that it grows or shrinks around, and the corner of its picture. */
function shadowIn(element: Drawn) {
    const art = allIn(element).find((one) => 'data-art' in one.attributes)!;
    const [around, zero] = [zeroOf(element), zeroOf(art)];

    return {
        name: art.attributes['data-art'],
        cell: art.attributes.viewBox,
        x: around.x,
        y: around.y,
        left: zero.x + Number(art.attributes.x),
        top: zero.y + Number(art.attributes.y),
    };
}

/** The shadows in Tunis with these in it, as `shadowIn` tells it. */
function shadowsOf(
    pieces: Partial<Record<Fever, number>>,
    of: 'objects' | 'grounds' = 'objects',
) {
    const position = saved('start', { pieces: { tunis: pieces } });

    return cityPictures(position, scale)
        .get('tunis')!
        [of].map(({ name, x, y, size }) => {
            const { cell, covers } = position.map.sheet.objects[name].shadow;

            return {
                name,
                cell: cell.join(' '),
                x: expect.closeTo(x),
                y: expect.closeTo(y),
                left: expect.closeTo(x + size * covers[0]),
                top: expect.closeTo(y + size * covers[1]),
            };
        });
}

/** What was started on the parts of new objects that have this attribute. */
const fallen = (part: 'data-piece' | 'data-shadow' | 'data-number') =>
    started.filter(({ element }) => part in element.attributes);

/** What dissolves in this layer. */
const leavingIn = (layer: string) =>
    leaving().filter(({ element }) =>
        matches(element, [`[data-layer="${layer}"]`, '[data-leaving]']),
    );

/** The objects that drop: where, and when each starts and has landed. */
const drops = () =>
    fallen('data-piece').map(
        ({ element, keyframes, options: { delay = 0, duration } }) => ({
            ...whereabouts(element),
            keyframes,
            start: Math.round(delay),
            end: Math.round(delay + duration),
        }),
    );

/** Everything on the map that is going away, in the order that it lies in. */
const leaving = () =>
    allIn(board)
        .filter((element) => 'data-leaving' in element.attributes)
        .map((element) => ({
            element,
            movement: started.findLast((one) => one.element === element),
        }));

const dissolving = () =>
    leaving()
        .filter(
            ({ element }) => element.attributes['data-leaving'] === 'shrinks',
        )
        .map(({ element }) => whereabouts(element));

/** The broken ground that goes clear under what dissolves. */
const fading = () =>
    leaving()
        .filter(({ element }) => element.attributes['data-leaving'] === 'fades')
        .map(({ element, movement }) => ({
            ...whereaboutsOfGround(element),
            opacity: (movement!.keyframes as { opacity: number[] }).opacity,
        }));

function whereaboutsOfGround(element: Drawn) {
    let at = element;

    while (!('data-city' in at.attributes)) {
        at = at.parent!;
    }

    return {
        cityId: at.attributes['data-city'],
        colour: element.inside[0].attributes.stroke,
    };
}

/** Only its movement shows it, and nobody hears or presses it. */
function expectUnreachable({
    element,
    movement,
}: ReturnType<typeof leaving>[number]) {
    const around = [];

    for (let at = element.parent; at !== null; at = at.parent) {
        around.push(at.attributes);
    }

    expect(movement).toBeDefined();
    expect(element.attributes.opacity).toBe('0');
    expect(around).toContainEqual(
        expect.objectContaining({
            'aria-hidden': 'true',
            class: 'pointer-events-none',
        }),
    );
}

function expectStill() {
    expect(started).toEqual([]);
    expect(leaving()).toEqual([]);
}

describe('new pieces', () => {
    it('drop one by one: a single one at once, from above and unseen until then', () => {
        open({ tunis: { moss: 1 } });
        answer({ tunis: { moss: 2 } }, [infected('tunis', 'moss', 1)]);

        expect(drops()).toEqual([
            {
                ...placesOf({ moss: 2 }, 'moss')[0],
                keyframes: [{ translate: '0 -18px', opacity: 0, offset: 0 }],
                start: 0,
                end: 420,
            },
        ]);
        expect(leaving()).toEqual([]);
    });

    it('are three from an epidemic, 60 ms apart, and wait unseen for their turn', () => {
        open({});
        answer({ perth: { static: 3 } }, [
            infected('perth', 'static', 3, true),
        ]);

        expect(drops().map(({ what, start }) => [what, start])).toEqual([
            ['perth static', 0],
            ['perth static', 60],
            ['perth static', 120],
        ]);
        expect(new Set(drops().map(({ x, y }) => `${x} ${y}`)).size).toBe(3);
        expect(fallen('data-piece').map(({ options }) => options.fill)).toEqual(
            [undefined, 'backwards', 'backwards'],
        );
    });

    it('in many cities have all landed within one moment, also after others have dissolved', () => {
        const { cities } = saved('start').map;
        const twelve = cities.slice(1, 13).map(({ id }) => id);
        const placed = Object.fromEntries(
            twelve.map((id) => [id, { glass: 2 }]),
        );

        open({ [cities[0].id]: { ember: 1 } });
        answer(placed, [treated(cities[0].id, 'ember', 1)]);

        const starts = drops().map(({ start }) => start);

        expect(starts).toHaveLength(24);
        expect(starts[0]).toBe(320);
        expect(starts).toEqual(starts.toSorted((a, b) => a - b));
        expect(new Set(starts).size).toBe(24);
        expect(drops().at(-1)!.end).toBeLessThanOrEqual(1200);
        expect(dissolving()).toHaveLength(1);
    });
});

describe('pieces that left', () => {
    it('dissolve in the place and the look that they had, and the others stay', async () => {
        open({ tunis: { moss: 2 } });
        await loadPictures();
        answer({ tunis: { moss: 1 } }, [treated('tunis', 'moss', 1)], {
            cured: ['moss'],
        });

        // The one that stays has turned pale.
        expect(artOf(board)).toEqual(['moss-cured-0', 'moss-0']);
        expect(drops()).toEqual([]);
        expect(leaving().at(-1)!.movement).toMatchObject({
            keyframes: { opacity: [1, 0], scale: [1, 0.3] },
            options: { duration: 320 },
        });
    });

    it('dissolve where they stood', () => {
        open({ tunis: { moss: 2 } });
        answer({ tunis: { moss: 1 } }, [treated('tunis', 'moss', 1)]);

        expect(dissolving()).toEqual(placesOf({ moss: 2 }, 'moss').slice(0, 1));
    });

    it('cannot be seen without their movement, heard or pressed', () => {
        open({ tunis: { moss: 3 } });
        answer({}, [treated('tunis', 'moss', 3)]);

        // The ground and three pieces.
        expect(leaving()).toHaveLength(4);

        leaving().forEach(expectUnreachable);
    });

    it('are all that the Medic cleared, also when the event is the only one that tells it', () => {
        open({ tunis: { moss: 3 } });
        answer({ tunis: { moss: 1 } }, [
            event('medic_cleared', {
                seat: 0,
                cityId: 'tunis',
                fever: 'moss',
                pieces: 3,
            }),
            infected('tunis', 'moss', 1),
        ]);

        expect(dissolving()).toHaveLength(3);
        expect(drops().map(({ start }) => start)).toEqual([320]);
    });

    it('dissolve before the new one drops, when one was treated and one placed in the same answer', () => {
        open({ tunis: { moss: 2 } });
        answer({ tunis: { moss: 2 } }, [
            treated('tunis', 'moss', 1),
            infected('tunis', 'moss', 1),
        ]);

        expect(dissolving()).toHaveLength(1);
        expect(drops()).toMatchObject([
            { what: 'tunis moss', start: 320, end: 740 },
        ]);
    });

    it('are only those of the treated city, when others have the same fever', () => {
        open({ tunis: { moss: 2 }, athens: { moss: 2 } });
        answer({ tunis: { moss: 1 }, athens: { moss: 2 } }, [
            treated('tunis', 'moss', 1),
        ]);

        expect(dissolving()).toMatchObject([{ what: 'tunis moss' }]);
        expect(drops()).toEqual([]);
    });

    it('do not show when they were placed and taken in the same answer, and nothing waits for them', () => {
        const both = [
            infected('tunis', 'moss', 1),
            treated('tunis', 'moss', 1),
        ];

        open({ tunis: { glass: 1 } });
        answer({ tunis: { glass: 1 } }, both);
        expectStill();

        answer({ tunis: { glass: 1 }, riga: { ember: 1 } }, [
            ...both,
            infected('riga', 'ember', 1),
        ]);
        expect(drops()).toMatchObject([{ what: 'riga ember', start: 0 }]);
        expect(leaving()).toEqual([]);
    });

    it('dissolve also when no event tells why', () => {
        open({ tunis: { moss: 2 } });
        answer({});

        expect(dissolving()).toHaveLength(2);
    });
});

describe('a fever that is cleared', () => {
    const [ember, moss] = [
        'var(--color-fever-ember)',
        'var(--color-fever-moss)',
    ];

    it.each([
        ['close', CLOSE, 3],
        ['whole', WHOLE, 1],
    ])(
        'has its broken ground go clear while the pieces dissolve, in the %s map',
        (_, size, count) => {
            scale = size;
            open({ tunis: { moss: 3 } });
            answer({}, [treated('tunis', 'moss', 3)]);
            vi.advanceTimersByTime(319);
            render();

            expect(dissolving()).toHaveLength(count);
            expect(fading()).toEqual([
                { cityId: 'tunis', colour: moss, opacity: [1, 0] },
            ]);

            vi.advanceTimersByTime(200);
            render();
            expect(leaving()).toEqual([]);
        },
    );

    it.each([
        ['close', CLOSE],
        ['whole', WHOLE],
    ])(
        'dissolves beside the one that stays, which can be seen, in the %s map',
        (_, size) => {
            const before = { ember: 3, static: 2 };

            scale = size;
            open({ tunis: before });
            answer({ tunis: { static: 2, moss: 2 } }, [
                treated('tunis', 'ember', 3),
                infected('tunis', 'moss', 2),
            ]);

            expect(dissolving()).toEqual(placesOf(before, 'ember'));
            expect(fading()).toEqual([
                { cityId: 'tunis', colour: ember, opacity: [1, 0] },
            ]);
            expect(drops().map(({ what }) => what)).toEqual(['tunis moss']);

            const order = allIn(board).flatMap(
                ({ attributes }) =>
                    attributes['data-leaving'] ??
                    attributes['data-piece'] ??
                    [],
            );

            expect(order).toEqual(['fades', 'moss', 'static', 'shrinks']);
        },
    );

    it('leaves the ground of another fever out of it, also when that ground goes in the same answer', () => {
        open({ tunis: { moss: 3, glass: 1, ember: 2 } });
        answer({ tunis: { moss: 2, ember: 2 } }, [
            treated('tunis', 'moss', 1),
            treated('tunis', 'glass', 1),
        ]);

        expect(dissolving().map(({ what }) => what)).toEqual(['tunis glass']);
        expect(fading()).toEqual([]);
    });

    it('keeps the ground that has three pieces again after the same answer', () => {
        open({ tunis: { moss: 3 } });
        answer({ tunis: { moss: 3 } }, [
            treated('tunis', 'moss', 1),
            infected('tunis', 'moss', 1),
        ]);

        expect(dissolving()).toHaveLength(1);
        expect(fading()).toEqual([]);
    });
});

describe('the symbol in the whole map', () => {
    beforeEach(() => {
        scale = WHOLE;
    });

    it('drops once when its number rises, however many pieces are new', () => {
        open({ tunis: { moss: 1 } });
        answer({ tunis: { moss: 3 } }, [infected('tunis', 'moss', 2)]);

        expect(drops()).toMatchObject([{ what: 'tunis moss', start: 0 }]);
    });

    it.each([
        ['falls but not to 0', { moss: 3 }, { moss: 1 }, 2],
        [
            'is the same after a treatment and a new one',
            { moss: 1 },
            { moss: 1 },
            1,
        ],
    ])('does not move when its number %s', (_, before, now, pieces) => {
        open({ tunis: before });
        answer({ tunis: now }, [treated('tunis', 'moss', pieces)]);

        expectStill();
    });
});

describe('nothing moves', () => {
    const more = { tunis: { moss: 3 }, riga: { glass: 1 } };

    it.each([
        ['from single pieces to numbers', { moss: 3 }, { moss: 3, glass: 1 }],
        ['from numbers to single pieces', { moss: 3, glass: 1 }, { moss: 3 }],
    ])('in a city that goes over %s', (_, before, now) => {
        open({ tunis: before });
        answer({ tunis: now }, [
            infected('tunis', 'glass', 1),
            treated('tunis', 'glass', 1),
        ]);

        expectStill();
    });

    it('at the first drawing, also when the map has no size before it', () => {
        scale = 0;
        open({}, { version: 4 });
        answer(more, [infected('riga', 'glass', 1)]);
        scale = CLOSE;
        render();

        expectStill();
    });

    it('for an action that was taken back, and after it moves again', () => {
        open({ tunis: { moss: 1 } });
        answer({ tunis: { moss: 2 } }, [
            event('action_taken_back', { seat: 0 }),
        ]);
        expectStill();

        answer({ tunis: { moss: 1 } }, [treated('tunis', 'moss', 1)]);
        expect(dissolving()).toHaveLength(1);
    });

    it('in a hidden tab', () => {
        open({ tunis: { moss: 1 }, riga: { glass: 2 } });
        vi.stubGlobal('document', { hidden: true });
        answer(more, [treated('riga', 'glass', 1)]);

        expectStill();
    });

    it('with reduced motion', () => {
        isReduced = true;
        open({ tunis: { moss: 1 }, riga: { glass: 2 } });
        answer(more, [treated('riga', 'glass', 1)]);

        expectStill();
    });

    it('on a zoom, not even what the last position moved', () => {
        open({ riga: { glass: 2 } });
        answer(more, [treated('riga', 'glass', 1)]);
        vi.advanceTimersByTime(2000);
        render();
        started = [];
        scale = WHOLE;
        render();

        expectStill();
    });

    it('when a tab that was hidden as the position came shows again and zooms', () => {
        open({ riga: { glass: 2 } });
        vi.stubGlobal('document', { hidden: true });
        answer(more, [treated('riga', 'glass', 1)]);
        vi.stubGlobal('document', { hidden: false });
        zoom(WHOLE);
        zoom(CLOSE);

        expectStill();
    });

    it('for an answer to a position that was never on the map', () => {
        open({ tunis: { moss: 1 } });
        table = saved('start', { pieces: { tunis: { moss: 1 } }, version: 7 });
        answer(more, [infected('riga', 'glass', 1)]);

        expectStill();
    });

    it('when the map had no size as the position came', () => {
        open({ riga: { glass: 2 } });
        zoom(0);
        answer(more, [treated('riga', 'glass', 1)]);
        zoom(CLOSE);

        expectStill();
    });

    it('when the picture of the pieces arrives', async () => {
        open({ riga: { glass: 2 } });
        answer(more, [treated('riga', 'glass', 1)]);

        const before = started.length;

        await loadPictures();

        // Four that lie there, and the one that is still dissolving.
        expect(artOf(board)).toHaveLength(5);
        expect(started).toHaveLength(before);
        expect(
            started.every(({ finish }) => !vi.mocked(finish).mock.calls.length),
        ).toBe(true);
    });

    it('for a position that was asked for, and the next answer moves again', () => {
        open({ tunis: { moss: 1 } });
        recover(more);
        expectStill();

        answer({ ...more, riga: { glass: 2 } }, [infected('riga', 'glass', 1)]);
        expect(drops().map(({ what }) => what)).toEqual(['riga glass']);
    });
});

describe('in the middle of a movement', () => {
    /** What ends of it, and what is still to come. */
    function start() {
        open({ tunis: { moss: 2 } });
        answer({ tunis: { moss: 1 }, riga: { glass: 2 } }, [
            treated('tunis', 'moss', 1),
        ]);
        vi.advanceTimersByTime(300);
        expect(drops()).toHaveLength(2);
        expect(dissolving()).toHaveLength(1);

        const falling = started.filter(
            ({ element }) => !('data-leaving' in element.attributes),
        );

        started = [];

        return () =>
            falling.every(
                ({ finish }) => vi.mocked(finish).mock.calls.length === 1,
            );
    }

    it('a new position ends it, and only what is new in that one moves', () => {
        const hasLanded = start();

        answer({ tunis: { moss: 1 }, riga: { glass: 3 } }, [
            infected('riga', 'glass', 1),
        ]);

        expect(hasLanded()).toBe(true);
        expect(leaving()).toEqual([]);
        expect(drops().map(({ what }) => what)).toEqual(['riga glass']);
    });

    it('what dissolves for a new position has all of its time', () => {
        start();
        answer({ riga: { glass: 2 } }, [treated('tunis', 'moss', 1)]);
        // When the first ones would have been taken away.
        vi.advanceTimersByTime(319);
        render();

        expect(dissolving()).toHaveLength(1);
    });

    it('a position that was asked for ends it, and nothing moves', () => {
        const hasLanded = start();

        recover({ tunis: { moss: 3 } });

        expect(hasLanded()).toBe(true);
        expectStill();
    });

    it('a zoom ends it', () => {
        const hasLanded = start();

        scale = WHOLE;
        render();

        expect(hasLanded()).toBe(true);
        expectStill();
    });
});

describe('a zoom that a new position brings', () => {
    /** When the zoom comes, after the answer to the move has been drawn at the old scale. */
    const moments: [string, () => void][] = [
        ['before the browser shows it', () => {}],
        // A slip that changes its size is measured after the callbacks of the first frame.
        ['right after its first frame', () => vi.advanceTimersByTime(FRAME)],
    ];

    /** What an answer moves when it and the zoom are drawn together. */
    function together(from: number, to: number, play: () => void) {
        scale = from;
        open({ tunis: { moss: 1 }, dakar: { moss: 3 } });
        scale = to;
        play();
    }

    /** All that moves now, without what ended before it was seen. */
    const moving = () => ({
        drops: drops(),
        dissolving: dissolving(),
        fading: fading(),
    });

    const treat = () =>
        answer({ dakar: { moss: 3 } }, [treated('tunis', 'moss', 1)]);
    const epidemic = () =>
        answer(
            { tunis: { moss: 1 }, dakar: { moss: 3 }, perth: { ember: 3 } },
            [infected('perth', 'ember', 3, true)],
        );

    it('comes first: a treated city dissolves in the whole map', () => {
        together(CLOSE, WHOLE, treat);

        expect(dissolving()).toEqual(placesOf({ moss: 1 }, 'moss'));
        expect(fading()).toEqual([]);
    });

    it('comes first: the three pieces of an epidemic drop in the close map', () => {
        together(WHOLE, CLOSE, epidemic);

        expect(drops().map(({ what, start }) => [what, start])).toEqual([
            ['perth ember', 0],
            ['perth ember', 60],
            ['perth ember', 120],
        ]);
    });

    it.each(
        moments.flatMap(([when, pass]) => [
            {
                what: 'a treatment',
                when,
                pass,
                play: treat,
                from: CLOSE,
                to: WHOLE,
            },
            {
                what: 'an epidemic',
                when,
                pass,
                play: epidemic,
                from: WHOLE,
                to: CLOSE,
            },
        ]),
    )(
        'plays all of $what anew when it comes $when',
        ({ pass, play, from, to }) => {
            together(from, to, play);

            const whole = moving();

            leave();
            news = null;
            drawnHtml = '';
            started = [];
            scale = from;
            open({ tunis: { moss: 1 }, dakar: { moss: 3 } });
            play();
            pass();
            render();

            const old = started.filter(
                ({ element }) => !('data-leaving' in element.attributes),
            );

            started = [];
            zoom(to);

            expect(started).not.toEqual([]);
            expect(moving()).toEqual(whole);
            expect(
                old.every(({ finish }) => vi.mocked(finish).mock.calls.length),
            ).toBe(true);
        },
    );

    it('changes what counts as a movement: a number that falls but not to 0 only changes', () => {
        open({ tunis: { moss: 3 } });
        answer({ tunis: { moss: 2 } }, [treated('tunis', 'moss', 1)]);
        expect(dissolving()).toHaveLength(1);

        started = [];
        zoom(WHOLE);

        expectStill();
    });

    it('ends the movement for good when the position has been seen', () => {
        open({ tunis: { moss: 1 } });
        answer({ riga: { glass: 1 } }, [treated('tunis', 'moss', 1)]);
        vi.advanceTimersByTime(3 * FRAME);
        render();
        expect(dissolving()).toHaveLength(1);

        started = [];
        zoom(WHOLE);
        expectStill();

        vi.advanceTimersByTime(60_000);
        zoom(CLOSE);
        expectStill();
    });

    it('plays the newest position when two come before the browser shows one', () => {
        open({ tunis: { moss: 1 } });
        answer({ tunis: { moss: 2 } }, [infected('tunis', 'moss', 1)]);
        started = [];
        answer({ tunis: { moss: 2 }, riga: { glass: 1 } }, [
            infected('riga', 'glass', 1),
        ]);

        expect(drops().map(({ what }) => what)).toEqual(['riga glass']);
    });

    it('leaves the next answer its movement when a position that was asked for came right after it', () => {
        open({ tunis: { moss: 1 } });
        answer({ tunis: { moss: 2 } }, [infected('tunis', 'moss', 1)]);
        vi.advanceTimersByTime(FRAME);
        recover({ tunis: { moss: 2 } });
        vi.advanceTimersByTime(FRAME);
        started = [];
        answer({ tunis: { moss: 2 }, riga: { glass: 1 } }, [
            infected('riga', 'glass', 1),
        ]);

        expect(drops().map(({ what }) => what)).toEqual(['riga glass']);
    });
});

describe('the shadows of the objects', () => {
    it('grow around the point where the new piece stands, unseen until its turn and as long as it falls', async () => {
        open({ tunis: { moss: 1 }, riga: { glass: 1 } });
        await loadPictures();
        answer({ tunis: { moss: 3 } }, [
            treated('riga', 'glass', 1),
            infected('tunis', 'moss', 2),
        ]);

        const shadows = fallen('data-shadow');

        expect(shadows.map(({ element }) => shadowIn(element))).toEqual(
            shadowsOf({ moss: 3 }).slice(0, 2),
        );
        expect(shadows.map(({ keyframes }) => keyframes)).toEqual([
            [{ scale: 0.3, opacity: 0, offset: 0 }],
            [{ scale: 0.3, opacity: 0, offset: 0 }],
        ]);
        expect(shadows.map(({ options }) => options)).toEqual(
            fallen('data-piece').map(({ options }) => options),
        );
        expect(shadows.map(({ options }) => options)).toMatchObject([
            { delay: 320, fill: 'backwards' },
            { delay: 380, fill: 'backwards' },
        ]);
    });

    it('go away with the piece that left, from the place and the look that they had', async () => {
        open({ tunis: { moss: 2 } });
        await loadPictures();
        answer({ tunis: { moss: 1 } }, [treated('tunis', 'moss', 1)], {
            cured: ['moss'],
        });

        const [shadow, ...others] = leavingIn('shadows');
        const [piece] = leavingIn('objects');

        expect(others).toEqual([]);
        expect(shadowIn(shadow.element)).toEqual(shadowsOf({ moss: 2 })[0]);
        expect(shadow.movement!.keyframes).toEqual(piece.movement!.keyframes);
        expect(shadow.movement!.options).toEqual(piece.movement!.options);
        expect(fallen('data-shadow')).toEqual([]);

        vi.advanceTimersByTime(420);
        render();
        expect(leaving()).toEqual([]);
    });

    it('fade with the broken ground that left', async () => {
        open({ tunis: { moss: 3 } });
        await loadPictures();
        answer({ tunis: { moss: 2 } }, [treated('tunis', 'moss', 1)]);

        const [shadow, ground] = ['ground-shadows', 'grounds'].map(
            (layer) => leavingIn(layer)[0],
        );

        expect(shadowIn(shadow.element)).toMatchObject({
            ...shadowsOf({ moss: 3 }, 'grounds')[0],
            // It only fades.
            x: 0,
            y: 0,
        });
        expect(shadow.movement).toMatchObject({
            keyframes: { opacity: [1, 0] },
            options: ground.movement!.options,
        });
    });

    it('lie over the ground and the shadow that fade, when new ground comes in the same answer', async () => {
        open({ tunis: { moss: 3 } });
        await loadPictures();
        answer({ tunis: { glass: 3 } }, [
            treated('tunis', 'moss', 3),
            infected('tunis', 'glass', 3),
        ]);

        const artIn = (layer: string) =>
            allIn(board)
                .filter((one) =>
                    matches(one, [`[data-layer="${layer}"]`, '[data-art]']),
                )
                .map(({ attributes }) => attributes['data-art']);

        expect(artIn('ground-shadows')).toEqual([
            'moss-ground',
            'glass-ground',
        ]);
        expect(artIn('grounds')).toEqual(['moss-ground', 'glass-ground']);
    });

    it('cannot be seen without their movement, heard or pressed when they leave', async () => {
        open({ tunis: { moss: 3 } });
        await loadPictures();
        answer({}, [treated('tunis', 'moss', 3)]);

        const shadows = [
            ...leavingIn('ground-shadows'),
            ...leavingIn('shadows'),
        ];

        expect(shadows).toHaveLength(4);
        shadows.forEach(expectUnreachable);
    });

    it('are none in the flat stand-in', () => {
        open({ tunis: { moss: 3 } });
        answer({ riga: { glass: 1 } }, [treated('tunis', 'moss', 3)]);

        expect(allIn(board).filter(({ tag }) => tag === 'image')).toEqual([]);
        expect(leavingIn('shadows')).toEqual([]);
        expect(leavingIn('ground-shadows')).toEqual([]);
    });

    it('grow on when the picture arrives while their pieces wait, and nothing starts', async () => {
        open({ tunis: { moss: 1 } });
        answer({ riga: { glass: 2 } }, [treated('tunis', 'moss', 1)]);

        const before = started.length;
        const growing = fallen('data-shadow').map(({ element }) =>
            zeroOf(element),
        );

        await loadPictures();

        expect(started).toHaveLength(before);
        expect(growing).toHaveLength(2);
        expect(
            allIn(board)
                .filter(
                    ({ attributes }) => attributes['data-shadow'] === 'glass',
                )
                .map((element) => [zeroOf(element), shadowIn(element).name]),
        ).toEqual([
            [growing[0], 'glass-0'],
            [growing[1], 'glass-1'],
        ]);
    });
});

describe('a number', () => {
    it.each([
        ['in the whole map', WHOLE, {}],
        ['in a full city of the close map', CLOSE, { ember: 2, static: 1 }],
    ])('drops with its object %s, and no other one does', (_, size, others) => {
        scale = size;
        open({ tunis: { glass: 1, ...others }, dakar: { moss: 2 } });
        answer({ tunis: { glass: 3, ...others }, dakar: { moss: 2 } }, [
            infected('tunis', 'glass', 2),
        ]);

        const [object, ...rest] = fallen('data-piece');
        const numbers = fallen('data-number');

        expect(rest).toEqual([]);
        expect(numbers.map(({ element }) => element.text)).toEqual(['3']);
        expect(zeroOf(numbers[0].element).cityId).toBe('tunis');
        expect(numbers[0].keyframes).toEqual(object.keyframes);
        expect(numbers[0].options).toEqual(object.options);
    });

    it('dissolves with its object, and the others stand still', () => {
        scale = WHOLE;
        open({ tunis: { glass: 2, moss: 1 } });
        answer({ tunis: { glass: 2 } }, [treated('tunis', 'moss', 1)]);

        expect(
            leaving().map(({ element }) =>
                allIn(element)
                    .map(({ text }) => text)
                    .join(''),
            ),
        ).toEqual(['1']);
        expect(fallen('data-number')).toEqual([]);
    });
});

describe('a city that goes over between single pieces and numbers', () => {
    const here = {
        seats: saved('start').match.seats.map((seat) => ({
            ...seat,
            cityId: 'tunis',
        })),
    };
    const station = { stations: ['tunis'] };
    /** Three pieces stand one by one also with one more thing in the city, but not with two. */
    const ways: [string, [Pieces[string], Partial<Match>][]][] = [
        [
            'a piece',
            [
                [{ moss: 3 }, {}],
                [{ moss: 3, glass: 1 }, {}],
            ],
        ],
        [
            'a pawn',
            [
                [{ moss: 3 }, station],
                [{ moss: 3 }, { ...station, ...here }],
            ],
        ],
        [
            'a station',
            [
                [{ moss: 3 }, here],
                [{ moss: 3 }, { ...station, ...here }],
            ],
        ],
    ];

    it.each(
        ways.flatMap(([what, [single, counted]]) => [
            { way: `to numbers for ${what}`, from: single, to: counted },
            {
                way: `to single pieces without ${what}`,
                from: counted,
                to: single,
            },
        ]),
    )('changes at once $way, while others move', async ({ from, to }) => {
        open({ tunis: from[0], riga: { ember: 1 } }, from[1]);
        await loadPictures();

        const numbers = () =>
            allIn(board).filter((one) => 'data-number' in one.attributes);
        const isCounted = numbers().length > 0;

        // Without its own rule the city would dissolve one and drop one.
        answer(
            { tunis: to[0], dakar: { static: 1 } },
            [
                treated('riga', 'ember', 1),
                treated('tunis', 'moss', 1),
                infected('tunis', 'moss', 1),
                infected('dakar', 'static', 1),
            ],
            to[1],
        );

        expect(numbers().length > 0).toBe(!isCounted);
        expect(
            started.map(({ element }) => [
                zeroOf(element).cityId,
                Object.keys(element.attributes)[0],
            ]),
        ).toEqual([
            ['dakar', 'data-piece'],
            ['dakar', 'data-shadow'],
            ['riga', 'data-leaving'],
            ['riga', 'data-leaving'],
        ]);
        expect(leaving()).toHaveLength(2);
    });
});

describe('a city without pieces', () => {
    /** With both of them three pieces are a number, and without pieces the city would count as single ones. */
    const full = {
        stations: ['tunis'],
        seats: saved('start').match.seats.map((seat) => ({
            ...seat,
            cityId: 'tunis',
        })),
    };

    it('is neither kind, so the pieces that land in it drop', () => {
        open({}, full);
        answer({ tunis: { moss: 3 } }, [infected('tunis', 'moss', 3)], full);

        expect(drops().map(({ what }) => what)).toEqual(['tunis moss']);
        expect(fallen('data-number')).toHaveLength(1);
    });

    it('is neither kind, so the pieces that left it dissolve', () => {
        open({ tunis: { moss: 3 } }, full);
        answer({}, [treated('tunis', 'moss', 3)], full);

        expect(dissolving().map(({ what }) => what)).toEqual(['tunis moss']);
    });
});

describe('shadows and numbers too', () => {
    const before = { tunis: { moss: 3 }, riga: { glass: 1 } };
    const after = { tunis: {}, riga: { glass: 2 } };
    const events = [treated('tunis', 'moss', 3), infected('riga', 'glass', 1)];

    describe.each([
        ['close', CLOSE],
        ['whole', WHOLE],
    ])('in the %s map', (_, size) => {
        beforeEach(async () => {
            scale = size;
            open(before);
            await loadPictures();
        });

        it.each<[string, () => void]>([
            [
                'with reduced motion',
                () => {
                    isReduced = true;
                    answer(after, events);
                },
            ],
            [
                'in a hidden tab',
                () => {
                    vi.stubGlobal('document', { hidden: true });
                    answer(after, events);
                },
            ],
            [
                'for an action that was taken back',
                () =>
                    answer(after, [
                        ...events,
                        event('action_taken_back', { seat: 0 }),
                    ]),
            ],
            ['for a position that was asked for', () => recover(after)],
        ])('stand still %s', (_rule, play) => {
            play();

            expectStill();
        });

        it.each<[string, () => void]>([
            ['a later zoom', () => zoom(size === CLOSE ? WHOLE : CLOSE)],
            ['a new position', () => recover(after)],
        ])('end at once with %s, and leave nothing behind', (_end, end) => {
            answer(after, events);
            vi.advanceTimersByTime(300);
            render();

            const falling = started.filter(
                ({ element }) => !('data-leaving' in element.attributes),
            );

            // The object and its shadow, and in the whole map its number.
            expect(falling).toHaveLength(size === CLOSE ? 2 : 3);
            expect(leavingIn('shadows')).toHaveLength(size === CLOSE ? 3 : 1);
            expect(leavingIn('ground-shadows')).toHaveLength(1);

            started = [];
            end();

            expect(
                falling.every(
                    ({ finish }) => vi.mocked(finish).mock.calls.length === 1,
                ),
            ).toBe(true);
            expectStill();
        });

        it('play anew at the scale of a zoom that the new position brings', () => {
            scale = size === CLOSE ? WHOLE : CLOSE;
            render();
            answer(after, events);
            started = [];
            zoom(size);

            expect(
                fallen('data-shadow').map(
                    ({ element }) => shadowIn(element).name,
                ),
            ).toEqual(['glass-0']);
            expect(fallen('data-number')).toHaveLength(size === CLOSE ? 0 : 1);
            expect(
                leavingIn('shadows').map(({ element }) => shadowIn(element)),
            ).toEqual(shadowsOf({ moss: 3 }));
        });
    });
});

describe('a pawn that travels', () => {
    type Way = Pick<EventData['pawn_moved'], 'kind' | 'link'>;

    const FLIGHT: Way = { kind: 'direct-flight', link: null };
    const LIFT: Way = { kind: 'airlift', link: null };
    const SEA: Way = { kind: 'drive-or-ferry', link: 'sea' };
    const LAND: Way = { kind: 'drive-or-ferry', link: 'land' };

    const moved = (from: string, to: string, way = FLIGHT, seat = 0) =>
        event('pawn_moved', { seat, from, to, card: null, ...way });

    /** The seats with their pawns in these cities, the first one first. The others stand in Perth. */
    const at = (...cities: string[]): Partial<Match> => ({
        seats: saved('start').match.seats.map((seat, index) => ({
            ...seat,
            cityId: cities[index] ?? 'perth',
        })),
    });

    /** Everything on the map with this attribute, and what was started on it. */
    const on = (name: string, value: string | number) =>
        started.filter(
            ({ element }) => element.attributes[name] === `${value}`,
        );
    const vehicles = () =>
        started.filter(({ element }) => 'data-trip' in element.attributes);
    const travellers = () =>
        allIn(board).filter(({ attributes }) => 'data-trip' in attributes);
    const times = () =>
        vehicles().map(({ options: { delay = 0, duration } }) => [
            Math.round(delay),
            Math.round(delay + duration),
        ]);
    const isDone = ({ finish }: Started) =>
        vi.mocked(finish).mock.calls.length > 0;
    const isListening = () =>
        Object.values(listeners).some((each) => each.size > 0);
    /** How many pieces a city shows. */
    const piecesIn = (cityId: string) =>
        allIn(board).filter(
            (element) =>
                'data-piece' in element.attributes &&
                zeroOf(element).cityId === cityId,
        ).length;

    function pass(milliseconds: number) {
        vi.advanceTimersByTime(milliseconds);
        render();
    }

    /** One pawn goes from Tunis to Riga, where a piece is treated. */
    function fly(way = FLIGHT) {
        open({ riga: { moss: 2 } }, at('tunis'));
        answer(
            { riga: { moss: 1 } },
            [moved('tunis', 'riga', way), treated('riga', 'moss', 1)],
            at('riga'),
        );
    }

    /** Nothing is left of a trip: the pawn stands there, and nobody listens. */
    function expectArrived() {
        expect(travellers()).toEqual([]);
        expect(isListening()).toBe(false);
        expect(
            started
                .filter(
                    ({ element: { attributes } }) =>
                        'data-trip' in attributes ||
                        'data-heading' in attributes ||
                        'data-pawn' in attributes,
                )
                .every(isDone),
        ).toBe(true);
    }

    it.each([
        ['a plane', FLIGHT],
        ['a helicopter', LIFT],
    ])('by %s is not seen at its goal for 700 ms, and then lands', (_, way) => {
        fly(way);

        expect(times()).toEqual([[0, 700]]);
        expect(vehicles()[0].keyframes).toMatchObject([
            ...Array(24).fill({ opacity: 1 }),
            // Riga, where it comes.
            { opacity: 1, offset: 1 },
        ]);

        const hidden = [...on('data-pawn', 0), ...on('data-shadow', 'pawn-0')];

        expect(hidden).toHaveLength(2);

        for (const { element, keyframes, options } of hidden) {
            expect(keyframes).toEqual({ opacity: [0, 0] });
            expect(options.duration).toBeGreaterThanOrEqual(700);
            // Only the movement hides it, so it shows when that ends, whatever ends it.
            expect(element.attributes).not.toHaveProperty('opacity');
            expect(element.attributes).not.toHaveProperty('class');
            expect(element.attributes).not.toHaveProperty('style');
        }

        pass(699);
        expect(hidden.some(isDone)).toBe(false);

        started = [];
        pass(1);
        expect(hidden.every(isDone)).toBe(true);
        expect(on('data-pawn', 0)).toMatchObject([
            {
                keyframes: [{ translate: '0 -18px', opacity: 0, offset: 0 }],
                options: { duration: 420 },
            },
        ]);
        expect(on('data-shadow', 'pawn-0')).toMatchObject([
            { keyframes: [{ scale: 0.3, opacity: 0, offset: 0 }] },
        ]);
        expect(travellers()).toEqual([]);
        expect(isListening()).toBe(false);
    });

    it('over land steps for 320 ms and is then just there', () => {
        fly(LAND);

        expect(times()).toEqual([[0, 320]]);
        expect(on('data-pawn', 0)).toMatchObject([
            { options: { duration: 320 } },
        ]);

        started = [];
        pass(320);
        expect(travellers()).toEqual([]);
        expect(on('data-pawn', 0)).toEqual([]);
        expect(dissolving()).toHaveLength(1);
    });

    it('goes along its way in pixels of the map, with its shadow under it', () => {
        fly();

        const { map } = table;
        const [tunis, riga] = ['tunis', 'riga'].map((id) =>
            map.cities.find((city) => city.id === id)!,
        );
        const [object, shadow] = ['data-trip', 'data-trip-shadow'].map((name) =>
            (on(name, 0)[0].keyframes as { translate: string }[]).map(
                ({ translate }) => translate.split(' ').map(parseFloat),
            ),
        );

        expect([object[0], shadow[0]]).toEqual([
            [tunis.x * CLOSE, tunis.y * CLOSE],
            [tunis.x * CLOSE, tunis.y * CLOSE],
        ]);
        expect(object.at(-1)).toEqual([riga.x * CLOSE, riga.y * CLOSE]);
        // In the middle the plane is high over its shadow.
        expect(shadow[12][1] - object[12][1]).toBeGreaterThan(30);
        expect(shadow[12][0]).toBe(object[12][0]);
    });

    it('shows one picture at a time, and turns it as the way turns', () => {
        open({}, at('vancouver'));
        answer({}, [moved('vancouver', 'panama-city', SEA)], at('panama-city'));

        const boat = allIn(travellers()[0]);
        const of = (property: string) =>
            started
                .filter(({ element }) => boat.includes(element))
                .map(({ keyframes }) => keyframes as Record<string, unknown>[])
                .filter(([first]) => property in first)
                .map((each) => each.map((one) => one[property]));
        const shows = of('opacity') as number[][];

        expect(shows.length).toBeGreaterThan(1);
        expect(of('rotate')).toHaveLength(shows.length);
        shows[0].forEach((_, index) =>
            expect(
                shows.map((each) => each[index]).filter((one) => one !== 0),
            ).toEqual([1]),
        );

        of('rotate').forEach((turns, picture) =>
            turns.forEach((turn, index) => {
                if (shows[picture][index] === 1) {
                    expect(
                        Math.abs(parseFloat(turn as string)),
                    ).toBeLessThanOrEqual(22.5);
                }
            }),
        );
    });

    it('shows its last two trips one after the other in the same time', () => {
        open({}, at('goteborg'));
        answer(
            {},
            [
                moved('goteborg', 'tunis'),
                moved('tunis', 'riga'),
                moved('riga', 'athens', LIFT),
            ],
            at('athens'),
        );

        expect(times()).toEqual([
            [0, 350],
            [350, 700],
        ]);
        expect(on('data-pawn', 0)[0].options.duration).toBeGreaterThanOrEqual(
            700,
        );
    });

    it('starts together with the others, and each is hidden as long as it travels', () => {
        open({}, at('goteborg', 'tunis', 'riga'));
        answer(
            {},
            [
                moved('goteborg', 'riga', LAND, 0),
                moved('tunis', 'athens', FLIGHT, 1),
            ],
            at('riga', 'athens', 'riga'),
        );

        expect(times()).toEqual([
            [0, 320],
            [0, 700],
        ]);
        expect(on('data-pawn', 0)[0].options.duration).toBe(320);
        // The one that stands there already stays in view.
        expect(on('data-pawn', 2)).toEqual([]);

        started = [];
        pass(700);
        expect(on('data-pawn', 0)).toEqual([]);
        expect(on('data-pawn', 1)).toHaveLength(1);
    });

    it('in a long answer of a solo match is there within 1200 ms, with all the pieces', () => {
        const before = { riga: { moss: 2 }, tunis: { glass: 3 } };
        const cities = saved('start')
            .map.cities.map(({ id }) => id)
            .filter((id) => !(id in before))
            .slice(0, 9);
        const now = Object.fromEntries(cities.map((id) => [id, { static: 1 }]));

        open(before, at('goteborg', 'tunis', 'perth', 'athens'));
        answer(
            now,
            [
                moved('goteborg', 'riga', FLIGHT, 0),
                treated('riga', 'moss', 2),
                moved('tunis', 'athens', SEA, 1),
                moved('athens', 'riga', FLIGHT, 1),
                moved('riga', 'tunis', FLIGHT, 1),
                treated('tunis', 'glass', 3),
                moved('perth', 'cebu', SEA, 2),
                moved('cebu', 'riga', FLIGHT, 2),
                moved('athens', 'riga', FLIGHT, 3),
                moved('riga', 'cebu', FLIGHT, 3),
                ...cities.map((id) => infected(id, 'static', 1)),
            ],
            at('riga', 'tunis', 'riga', 'cebu'),
        );

        // Two at most for each of the four.
        expect(vehicles()).toHaveLength(7);

        const arrived = Math.max(...times().map(([, end]) => end));

        expect(arrived).toBeGreaterThanOrEqual(320);
        expect(arrived).toBeLessThan(700);
        expect(piecesIn('riga')).toBe(2);

        started = [];
        pass(arrived);
        expect(drops()).toHaveLength(9);
        expect(arrived + drops().at(-1)!.end).toBeLessThanOrEqual(1200);
        expect(drops()[0].start).toBe(320);

        pass(1200 - arrived);
        expect(leaving()).toEqual([]);
        expect(
            Object.fromEntries(cities.map((id) => [id, piecesIn(id)])),
        ).toEqual(Object.fromEntries(cities.map((id) => [id, 1])));
        expect([piecesIn('riga'), piecesIn('tunis')]).toEqual([0, 0]);
    });

    it('takes less time when the pieces after it need more than 500 ms', () => {
        open({ riga: { moss: 1 } }, at('tunis'));
        answer(
            { perth: { static: 1 } },
            [
                moved('tunis', 'riga'),
                treated('riga', 'moss', 1),
                infected('perth', 'static', 1),
            ],
            at('riga'),
        );

        // One dissolves, and then one drops: 320 and 420 ms.
        expect(times()).toEqual([[0, 460]]);
    });

    it('comes before its city changes, and the pieces move when it is there', () => {
        fly();
        expect(piecesIn('riga')).toBe(2);
        expect(leaving()).toEqual([]);

        pass(699);
        expect(piecesIn('riga')).toBe(2);

        pass(1);
        expect(piecesIn('riga')).toBe(1);
        expect(dissolving()).toMatchObject([{ what: 'riga moss' }]);

        pass(420);
        expect(leaving()).toEqual([]);
        expect(piecesIn('riga')).toBe(1);
    });

    it('comes before a city with cured pieces goes over from numbers to single pieces', async () => {
        open(
            { riga: { moss: 3, glass: 1 } },
            { ...at('tunis'), cured: ['moss'] },
        );
        await loadPictures();
        answer(
            { riga: { glass: 1 } },
            [
                moved('tunis', 'riga'),
                event('medic_cleared', {
                    seat: 0,
                    cityId: 'riga',
                    fever: 'moss',
                    pieces: 3,
                }),
            ],
            { ...at('riga'), cured: ['moss'] },
        );

        const numbers = () =>
            allIn(board)
                .filter((one) => 'data-number' in one.attributes)
                .map(({ text }) => text);

        expect(numbers()).toEqual(['1', '3']);
        pass(699);
        expect(numbers()).toEqual(['1', '3']);
        pass(1);
        expect(numbers()).toEqual([]);
        expect(piecesIn('riga')).toBe(1);
    });

    it('keeps the look of the pieces until it is there, also when the fever was cured since', async () => {
        open({ riga: { moss: 1 } }, at('tunis'));
        await loadPictures();
        answer({ riga: { moss: 1 } }, [moved('tunis', 'riga')], {
            ...at('riga'),
            cured: ['moss'],
        });

        const pieces = () =>
            artOf(board).filter((name) => name.startsWith('moss'));

        expect(pieces()).toEqual(['moss-0']);
        pass(700);
        expect(pieces()).toEqual(['moss-cured-0']);
    });

    it.each(['pointerdown', 'keydown', 'click'])(
        'is there at once on a %s, with the pieces, and nobody listens any more',
        (type) => {
            fly();
            pass(300);
            expect(isListening()).toBe(true);

            const before = started.length;

            const press = {
                preventDefault: vi.fn(),
                stopPropagation: vi.fn(),
            };

            listeners[type].forEach((listener) => listener(press));
            render();

            expectArrived();
            // What was pressed still hears it.
            expect(press.preventDefault).not.toHaveBeenCalled();
            expect(press.stopPropagation).not.toHaveBeenCalled();
            expect(piecesIn('riga')).toBe(1);
            // Nothing is left to wait for.
            pass(1000);
            expect(started).toHaveLength(before);
            expect(leaving()).toEqual([]);
        },
    );

    it('is there at once for the next position, and the new trip starts where it stands', () => {
        fly();
        pass(300);

        const old = [...started];

        started = [];
        answer({ riga: { moss: 1 } }, [moved('riga', 'athens')], at('athens'));

        expect(old.every(isDone)).toBe(true);
        expect(times()).toEqual([[0, 700]]);
        expect(piecesIn('riga')).toBe(1);

        // The timer of the old one does not end it.
        pass(500);
        expect(travellers()).toHaveLength(1);
    });

    it('is there at once for a position that was asked for', () => {
        fly();
        pass(300);
        table = saved('start', {
            pieces: {},
            version: table.match.version + 1,
            ...at('riga'),
        });
        news = null;
        render();
        expectArrived();
        expect(piecesIn('riga')).toBe(0);
    });

    it('is there at once after a zoom', () => {
        fly();
        pass(300);
        zoom(WHOLE);
        expectArrived();
        pass(1000);
        expect(dissolving()).toEqual([]);
    });

    it('starts again at the new scale when the position brings a zoom', () => {
        fly();

        const old = [...started];

        started = [];
        zoom(WHOLE);

        expect(old.every(isDone)).toBe(true);
        expect(times()).toEqual([[0, 700]]);

        const [{ translate }] = vehicles()[0].keyframes as {
            translate: string;
        }[];
        const { x } = table.map.cities.find(({ id }) => id === 'tunis')!;

        expect(parseFloat(translate)).toBeCloseTo(x * WHOLE);
        pass(700);
        expect(on('data-pawn', 0)).toHaveLength(2);
    });

    it('does not start again when the pictures arrive on the way', async () => {
        fly();

        const before = started.length;

        await loadPictures();

        expect(started).toHaveLength(before);
        expect(
            allIn(travellers()[0]).some(({ attributes }) =>
                attributes['data-art']?.startsWith('plane-'),
            ),
        ).toBe(true);
    });

    it.each<[string, () => void]>([
        [
            'with reduced motion',
            () => {
                isReduced = true;
            },
        ],
        ['in a hidden tab', () => vi.stubGlobal('document', { hidden: true })],
    ])('is just there %s', (_, change) => {
        change();
        fly();

        expectStill();
        expect(travellers()).toEqual([]);
        expect(piecesIn('riga')).toBe(1);
    });

    it('is just there when the page opens, and without news', () => {
        news = {
            before: saved('start').match,
            events: [moved('tunis', 'riga')],
        };
        open({}, at('riga'));
        expectStill();

        news = null;
        table = saved('start', { ...at('athens'), version: 6 });
        render();
        expectStill();
        expect(travellers()).toEqual([]);
    });

    it('travels where it shows: from where it comes into the close map', () => {
        const { x } = saved('start').map.cities.find(
            ({ id }) => id === 'riga',
        )!;

        shown = { left: x - BOARD.left - 100, top: 0, width: 300, height: 900 };
        open({}, at('anchorage'));
        answer({}, [moved('anchorage', 'riga')], at('riga'));

        const [first] = vehicles()[0].keyframes as { translate: string }[];

        expect(times()).toEqual([[0, 700]]);
        // Half a plane outside the edge of the picture.
        expect(parseFloat(first.translate)).toBeCloseTo((x - 100) * CLOSE - 20);
    });

    it('is just there when none of its way shows, and nothing waits for it', () => {
        shown = { left: 900, top: 600, width: 300, height: 300 };
        open({ riga: { moss: 1 } }, at('tunis'));
        answer(
            {},
            [moved('tunis', 'riga'), treated('riga', 'moss', 1)],
            at('riga'),
        );

        expect(vehicles()).toEqual([]);
        expect(on('data-pawn', 0)).toEqual([]);
        expect(travellers()).toEqual([]);
        expect(isListening()).toBe(false);
        expect(dissolving()).toHaveLength(1);
    });
});
