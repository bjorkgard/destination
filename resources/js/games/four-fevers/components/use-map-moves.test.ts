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
import type { BoardChange } from '../lib/chain';
import { BOARD, MIDDLE } from '../lib/map-view';
import type { BoardPart } from '../lib/map-view';
import { badgePlaces } from '../lib/outbreak-badges';
import { event, saved } from '../lib/saved.test-helper';
import type { EventData, Fever, Match, MatchEvent, Table } from '../types';
import type { News } from '../use-match';
import type { Playing } from './use-map-moves';
import { WorldMap } from './world-map';
import type { PickedCity } from './world-map';

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../fakes.test-helper')).hooks,
}));
// As it is, but it tells how often it runs.
vi.mock('../lib/outbreak-badges', async (importOriginal) => {
    const badges =
        await importOriginal<typeof import('../lib/outbreak-badges')>();

    return { ...badges, badgePlaces: vi.fn(badges.badgePlaces) };
});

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
let part: BoardPart;
let picked: PickedCity | null;
let board: Drawn;
let mapRef: RefObject<unknown> | null;
/** What the places round the map get. Undefined where they do not lie on the board. */
let places: { shown: Match; change: BoardChange | null } | undefined;
let drawnHtml: string;
let started: Started[];
let isReduced: boolean;
let pictures: (() => void)[];
/** How many times "Show again" was pressed, and what the map has told the page that it plays. */
let replays: number;
let told: Playing[];
/** What the page listens to, by the name of the event. */
let listeners: Record<string, Set<(event?: object) => void>>;
/** The part of the board that shows, in board units from its left edge. */
let shown: { left: number; top: number; width: number; height: number };

beforeEach(() => {
    vi.useFakeTimers();
    news = null;
    scale = CLOSE;
    part = BOARD;
    picked = null;
    drawnHtml = '';
    mapRef = null;
    started = [];
    isReduced = false;
    pictures = [];
    replays = 0;
    told = [];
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
            replays,
            onPlay: (playing) => told.push(playing),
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
                part,
                isScrollable: true,
            } as unknown as Parameters<typeof WorldMap>[0]['view'],
            marks: new Map(),
            picked,
            isShaded: false,
            onPress: () => {},
            onOpen: () => {},
        });
        const map = find(page, (props) => 'data-map' in props);

        places = find(page, (props) => 'shown' in props)?.props as
            | typeof places
            | undefined;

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

describe('a chain of outbreaks', () => {
    const FULL = { ember: 3 };
    const THREE = { halifax: FULL, havana: FULL, houston: FULL };

    const outbreak = (
        number: number,
        cityId: string,
        hits: string[],
        waiting: string[] = [],
        isProtected: string[] = [],
    ) =>
        event('outbreak', {
            cityId,
            fever: 'ember',
            number,
            infected: hits,
            waiting,
            protected: isProtected,
        });

    /** Halifax hits two full cities, which break out after it. */
    const three = [
        infected('halifax', 'ember', 0),
        outbreak(
            1,
            'halifax',
            ['denver', 'dublin', 'reykjavik'],
            ['havana', 'houston'],
            ['vancouver'],
        ),
        outbreak(2, 'havana', ['panama-city']),
        outbreak(3, 'houston', ['denver', 'panama-city']),
    ];

    /** These events after one another, as the server counts them. */
    function play(
        before: Pieces,
        events: MatchEvent[],
        changes: Partial<Match> = {},
        from: Partial<Match> = {},
    ) {
        const pieces = structuredClone(before);
        const counts = {
            outbreaks: 0,
            infectionDiscard: [] as string[],
            infectionDeckCount: 20,
        };
        const add = (cityId: string, fever: Fever, more: number) => {
            const city = (pieces[cityId] ??= {});

            city[fever] = (city[fever] ?? 0) + more;
        };

        open(before, { ...counts, ...from });

        for (const { type, data } of events) {
            if (type === 'city_infected') {
                add(data.cityId, data.fever, data.pieces);
                counts.infectionDiscard = [
                    ...counts.infectionDiscard,
                    data.cityId,
                ];
                counts.infectionDeckCount--;
            } else if (type === 'fever_treated') {
                add(data.cityId, data.fever, -data.pieces);
            } else if (type === 'outbreak') {
                data.infected.forEach((id) => add(id, data.fever, 1));
                counts.outbreaks = data.number;
            }
        }

        answer(pieces, events, { ...counts, ...changes });
    }

    /** The numbers on the cities. Under a wider one lies the one before. */
    const numbers = () =>
        allIn(board)
            .filter((one) => 'data-outbreak' in one.attributes)
            .map((one) => one.attributes['data-outbreak']);
    const travellers = () =>
        allIn(board).filter((one) => 'data-spread' in one.attributes);
    const count = (cityId: string) =>
        allIn(board).filter(
            (one) =>
                'data-piece' in one.attributes && zeroOf(one).cityId === cityId,
        ).length;
    const startedOn = (name: string) =>
        started
            .filter(({ element }) => name in element.attributes)
            .map(({ element, options: { delay = 0, duration } }) => [
                element.attributes[name],
                Math.round(delay),
                Math.round(delay + duration),
            ]);
    const isListening = () =>
        Object.values(listeners).some((each) => each.size > 0);

    /** A little at a time, since each part of a chain only begins when the one before has been drawn. */
    function pass(milliseconds: number) {
        started = [];

        for (let left = milliseconds; left > 0; left -= 60) {
            vi.advanceTimersByTime(Math.min(60, left));
            render();
        }
    }

    function expectOver(all: string[]) {
        expect(travellers()).toEqual([]);
        expect(leaving()).toEqual([]);
        expect(numbers()).toEqual(all);
        expect(isListening()).toBe(false);
        expect(told.at(-1)).toBeNull();
    }

    it('begins with its number, and one piece goes along each link', () => {
        play(THREE, three);

        expect(numbers()).toEqual(['halifax-1']);
        expect(startedOn('data-outbreak')).toEqual([['halifax-1', 0, 420]]);
        expect(startedOn('data-spread')).toEqual(
            [
                'denver',
                'dublin',
                'reykjavik',
                'havana',
                'houston',
                'vancouver',
            ].map((id) => [id, 60, 420]),
        );
        expect(count('denver')).toBe(0);
        expect(told.at(-1)).toBe('news');
    });

    it('lands all pieces of an outbreak together, and the full cities get their numbers', () => {
        play(THREE, three);
        pass(419);
        expect(count('denver')).toBe(0);

        pass(1);
        expect(
            drops().map(({ what, start, end }) => [what, start, end]),
        ).toEqual(
            expect.arrayContaining([
                ['denver ember', 0, 420],
                ['dublin ember', 0, 420],
                ['reykjavik ember', 0, 420],
            ]),
        );
        expect(drops()).toHaveLength(3);
        expect(startedOn('data-outbreak')).toEqual(
            expect.arrayContaining([
                ['havana-2', 0, 420],
                ['houston-3', 0, 420],
            ]),
        );
        expect(travellers()).toEqual([]);
    });

    it('goes on city by city in order, 900 ms for each, and then the end stands with all numbers', () => {
        play(THREE, three);

        const seen = [];

        for (const time of [420, 480, 420, 480, 420]) {
            pass(time);
            seen.push([count('denver'), count('panama-city')]);
        }

        expect(seen).toEqual([
            [1, 0],
            [1, 0],
            [1, 1],
            [1, 1],
            [2, 2],
        ]);
        pass(479);
        expect(told.at(-1)).toBe('news');
        pass(1);
        expectOver(['halifax-1', 'havana-2', 'houston-3']);
    });

    it('hides what it moves with nothing but the movement', () => {
        play(THREE, three);
        pass(420);

        for (const { element } of started) {
            expect(element.attributes).not.toHaveProperty('opacity');
            expect(element.attributes).not.toHaveProperty('style');
            expect(element.attributes).not.toHaveProperty('class');
        }
    });

    it('leaves a travelling piece unseen without its movement, unheard and not to press', () => {
        play(THREE, three);

        const [piece] = travellers();

        expect(piece.attributes.opacity).toBe('0');
        expect(piece.parent!.attributes).toMatchObject({
            'data-layer': 'travellers',
            'aria-hidden': 'true',
            class: 'pointer-events-none',
        });
    });

    it('sends the object of its fever, and the flat one without the picture', async () => {
        play(THREE, three);

        const shapes = (name: string) =>
            allIn(travellers()[0]).map((one) => one.attributes[name]);

        expect(shapes('data-fever')).toContain('ember');
        await loadPictures();
        expect(shapes('data-art')).toContainEqual(
            expect.stringMatching(/^ember-\d$/),
        );
    });

    describe('a piece that lands', () => {
        /** The object in an element as it is drawn, with this movement on it: its picture, and its box on the map. */
        function seenAs(element: Drawn, { translate, scale = 1 }: Keyframe) {
            const art = [element, ...allIn(element)].find(
                (one) => 'data-art' in one.attributes,
            )!;
            const { 'data-art': name, x, y, width, height } = art.attributes;
            const [right, down] = String(translate).split(' ').map(parseFloat);
            const share = Number(scale);
            let [left, top] = [
                right + share * Number(x),
                down + share * Number(y),
            ];

            for (let at: Drawn | null = art; at !== null; at = at.parent) {
                const [, across = 0, along = 0] =
                    /translate\((\S+) (\S+)\)/.exec(
                        at.attributes.transform ?? '',
                    ) ?? [];
                // What is inside the element that moves is as much larger.
                const isInside = allIn(element).includes(at);

                left += (isInside ? share : 1) * Number(across);
                top += (isInside ? share : 1) * Number(along);
            }

            return {
                name,
                left,
                top,
                width: share * Number(width),
                height: share * Number(height),
            };
        }

        const elementIn = (...selector: string[]) =>
            allIn(board).find((one) => matches(one, selector))!;
        const movementOf = (...selector: string[]) =>
            started.findLast(({ element }) => matches(element, selector))!;

        it.each<[string, number, Pieces, string]>([
            ['that stands alone', CLOSE, { halifax: FULL }, 'denver'],
            [
                'beside another one',
                CLOSE,
                { halifax: FULL, denver: { ember: 1 } },
                'denver',
            ],
            [
                'of another body than the first',
                CLOSE,
                { halifax: FULL, denver: { ember: 1, glass: 1 } },
                'denver',
            ],
            [
                'in a city that goes over to a number',
                CLOSE,
                { halifax: FULL, denver: { ember: 2, glass: 1 } },
                'denver',
            ],
            ['with a number', WHOLE, { halifax: FULL }, 'denver'],
            [
                'with a number that rises',
                WHOLE,
                { halifax: FULL, denver: { ember: 1 } },
                'denver',
            ],
            ['over the edge of the map', CLOSE, { anchorage: FULL }, 'sapporo'],
        ])(
            'goes on from where its way ended, in view all the time: one %s',
            async (_, at, before, goal) => {
                const [from] = Object.keys(before);

                scale = at;
                open(before);
                await loadPictures();
                play(before, [
                    infected(from, 'ember', 0),
                    outbreak(1, from, [goal]),
                ]);

                const ways = ['data-spread', 'data-spread-shadow'].map(
                    (name) => {
                        const { keyframes, options } = movementOf(
                            `[${name}="${goal}"]`,
                        );
                        const last = (keyframes as Keyframe[]).at(-1)!;

                        // It is seen until the next picture takes its place, also when that is a little late.
                        expect(options.fill).toBe('forwards');
                        expect(last.opacity).toBe(1);

                        return seenAs(elementIn(`[${name}="${goal}"]`), last);
                    },
                );

                pass(420);

                const landings = ['data-piece', 'data-shadow'].map((name) => {
                    const { element, keyframes, options } = movementOf(
                        `[data-city="${goal}"]`,
                        `[${name}="ember"]`,
                    );
                    const [first] = keyframes as Keyframe[];

                    expect(first).not.toHaveProperty('opacity');
                    expect(options).toMatchObject({
                        duration: 420,
                        easing: 'ease-out',
                    });

                    return seenAs(element, first);
                });

                expect(landings).toEqual(
                    ways.map(({ name, ...box }) => ({
                        name,
                        ...Object.fromEntries(
                            Object.entries(box).map(([side, length]) => [
                                side,
                                expect.closeTo(length, 3),
                            ]),
                        ),
                    })),
                );
            },
        );

        it('rises on its way to come down the last 18 px, and its shadow stays on the map', async () => {
            open(THREE);
            await loadPictures();
            play(THREE, three);

            const { cities } = table.map;
            const [from, to] = ['halifax', 'denver'].map(
                (id) => cities.find((city) => city.id === id)!.y * CLOSE,
            );
            const heights = ['data-spread', 'data-spread-shadow'].map((name) =>
                (movementOf(`[${name}="denver"]`).keyframes as Keyframe[]).map(
                    ({ translate }) =>
                        parseFloat(String(translate).split(' ')[1]),
                ),
            );

            expect(heights.map((all) => [all[0], all.at(-1)])).toEqual([
                [expect.closeTo(from), expect.closeTo(to - 18)],
                [expect.closeTo(from), expect.closeTo(to)],
            ]);
        });
    });

    it.each(['pointerdown', 'keydown', 'click'])(
        'ends at once on a %s, in any part of it',
        (type) => {
            for (const time of [120, 480, 1020]) {
                play(THREE, three);
                pass(time);
                listeners[type].forEach((listener) => listener());
                render();

                expectOver(['halifax-1', 'havana-2', 'houston-3']);
                expect([count('denver'), count('panama-city')]).toEqual([2, 2]);
                // Nothing is left that could go on.
                expect(vi.getTimerCount()).toBe(0);
                leave();
                news = null;
            }
        },
    );

    it('ends for the next position, whose own movement plays', () => {
        play(THREE, three);
        pass(500);

        const { outbreaks, pieces } = table.match;

        started = [];
        answer(
            { ...pieces, riga: { glass: 1 } },
            [infected('riga', 'glass', 1)],
            { outbreaks },
        );

        expect(travellers()).toEqual([]);
        expect(numbers()).toEqual([]);
        expect(drops().map(({ what }) => what)).toEqual(['riga glass']);
    });

    it('ends for a zoom, and starts again at the new scale when the position brings that', () => {
        play(THREE, three);
        zoom(WHOLE);
        expect(numbers()).toEqual(['halifax-1']);

        pass(1000);
        expect(numbers()).toHaveLength(3);
        zoom(CLOSE);
        expectOver(['halifax-1', 'havana-2', 'houston-3']);
    });

    it.each<[string, () => void]>([
        [
            'with reduced motion',
            () => {
                isReduced = true;
            },
        ],
        ['in a hidden tab', () => vi.stubGlobal('document', { hidden: true })],
    ])('is just there %s, with the numbers', (_, change) => {
        change();
        play(THREE, three);

        expectStill();
        expect(numbers()).toEqual(['halifax-1', 'havana-2', 'houston-3']);
        expect(count('denver')).toBe(2);
    });

    it('has neither movement nor numbers for a position that was asked for', () => {
        open(THREE);
        recover({ ...THREE, denver: { ember: 1 } });

        expectStill();
        expect(numbers()).toEqual([]);
    });

    it('comes after the trips and after the pieces that changed before it', () => {
        const at = (cityId: string): Partial<Match> => ({
            seats: saved('start').match.seats.map((seat, index) => ({
                ...seat,
                cityId: index === 0 ? cityId : 'perth',
            })),
        });

        play(
            { halifax: { ember: 1 } },
            [
                event('pawn_moved', {
                    seat: 0,
                    from: 'tunis',
                    to: 'riga',
                    card: null,
                    kind: 'direct-flight',
                    link: null,
                }),
                infected('halifax', 'ember', 2, true),
                outbreak(1, 'halifax', ['denver']),
            ],
            at('riga'),
            at('tunis'),
        );
        expect(count('halifax')).toBe(1);
        expect(numbers()).toEqual([]);

        pass(700);
        expect(count('halifax')).toBe(3);
        expect(drops().map(({ start }) => start)).toEqual([0, 60]);
        expect(numbers()).toEqual([]);

        pass(480);
        expect(numbers()).toEqual(['halifax-1']);
        expect(travellers()).toHaveLength(1);
    });

    it('changes what happened between two chains when the next one starts', () => {
        play({ halifax: FULL, anchorage: FULL, riga: { glass: 1 } }, [
            infected('halifax', 'ember', 0),
            outbreak(1, 'halifax', ['denver']),
            treated('riga', 'glass', 1),
            infected('tunis', 'moss', 1),
            infected('anchorage', 'ember', 0),
            outbreak(2, 'anchorage', ['sapporo']),
        ]);
        pass(899);
        expect([count('riga'), count('tunis')]).toEqual([1, 0]);

        pass(1);
        expect(dissolving()).toMatchObject([{ what: 'riga glass' }]);
        expect(drops()).toMatchObject([
            { what: 'tunis moss', start: 0, end: 420 },
        ]);
        expect(numbers()).toEqual(['anchorage-2', 'halifax-1']);
    });

    it('moves what came after the last outbreak when that is over', () => {
        play({ halifax: FULL }, [
            infected('halifax', 'ember', 0),
            outbreak(1, 'halifax', ['denver']),
            infected('tunis', 'moss', 1),
        ]);
        pass(420);
        expect(count('tunis')).toBe(0);

        pass(480);
        expect(drops().map(({ what }) => what)).toEqual(['tunis moss']);
        expect(told.at(-1)).toBe('news');
        pass(420);
        expectOver(['halifax-1']);
    });

    /** Eight outbreaks, each to five cities. The 8th spreads nothing. */
    const HUBS = [
        'halifax',
        'havana',
        'houston',
        'anchorage',
        'prague',
        'tunis',
        'hanoi',
        'perth',
    ];
    const eight = HUBS.flatMap((id, index) => {
        const { links } = saved('start').map;
        const beside = links
            .filter(({ from, to }) => from === id || to === id)
            .map(({ from, to }) => (from === id ? to : from))
            .filter((other) => !HUBS.includes(other))
            .slice(0, 5);

        return [
            infected(id, 'ember', 0),
            outbreak(index + 1, id, index === 7 ? [] : beside),
        ];
    });
    const EIGHT = Object.fromEntries(HUBS.map((id) => [id, FULL]));

    it('has landed every piece before the next step with eight outbreaks, each to five cities', () => {
        // Counts beyond 3 are only in this test, so that no city is full.
        scale = WHOLE;
        play(EIGHT, eight);

        const step = 4500 / 8;

        for (let index = 0; index < 8; index++) {
            const [spreads, lands] = [420, 480].map(
                (time) => (time / 900) * step,
            );
            const ends = () =>
                started.map(
                    ({ options: { delay = 0, duration } }) => delay + duration,
                );

            expect(numbers()).toHaveLength(index + 1);
            expect(Math.max(...ends())).toBeLessThanOrEqual(spreads + 0.01);
            pass(spreads);
            expect(Math.max(0, ...ends())).toBeLessThan(lands);
            pass(lands);
        }

        pass(1);
        expectOver(numbers());
        expect(numbers()).toHaveLength(8);
    });

    it('lands a pawn as fast as all else in a shorter step', () => {
        const [from, to] = ['tunis', 'riga'];
        const at = (cityId: string): Partial<Match> => ({
            seats: saved('start').match.seats.map((seat, index) => ({
                ...seat,
                cityId: index === 0 ? cityId : 'perth',
            })),
        });

        play(
            EIGHT,
            [
                event('pawn_moved', {
                    seat: 0,
                    from,
                    to,
                    card: null,
                    kind: 'direct-flight',
                    link: null,
                }),
                ...eight,
            ],
            at(to),
            at(from),
        );
        started = [];
        vi.advanceTimersByTime(700);
        render();

        const step = 4500 / 8;

        expect(startedOn('data-pawn')).toEqual([
            ['0', 0, Math.round((420 / 900) * step)],
        ]);
    });

    describe('on a phone 375 px wide', () => {
        const { links } = saved('start').map;
        const linkedTo = (id: string) =>
            links.flatMap(({ from, to }) =>
                from === id ? [to] : to === id ? [from] : [],
            );

        beforeEach(() => {
            scale = 0.3125;
            part = MIDDLE;
        });

        /** Where the first number of each city has its middle, in every picture of the chain. */
        function placesSeen() {
            const seen = new Map<string, Set<string>>();

            for (let time = 0; time < 5000; time += 300) {
                allIn(board)
                    .filter((one) => 'data-outbreak' in one.attributes)
                    .forEach((one) => {
                        const [cityId] =
                            one.attributes['data-outbreak'].split(/-(?=\d+$)/);
                        const [, x, y] = /translate\((\S+) (\S+)\)/.exec(
                            one.parent!.attributes.transform,
                        )!;
                        const width = Number(one.inside[0].attributes.width);
                        const place = `${(Number(x) + width / 2).toFixed(2)} ${y}`;

                        seen.set(
                            cityId,
                            (seen.get(cityId) ?? new Set()).add(place),
                        );
                    });
                pass(300);
            }

            return [...seen].map(([cityId, { size }]) => [cityId, size]);
        }

        it('moves no number in a chain of one card', () => {
            // All that is linked to Göteborg is full, and breaks out after it.
            const waiting = linkedTo('goteborg').toSorted();
            const before = Object.fromEntries(
                ['goteborg', ...waiting].map((id) => [
                    id,
                    { glass: 2, ...FULL },
                ]),
            );

            play(before, [
                infected('goteborg', 'ember', 0),
                outbreak(1, 'goteborg', [], waiting),
                ...waiting.map((id, index) =>
                    outbreak(
                        index + 2,
                        id,
                        linkedTo(id).filter((other) => !(other in before)),
                    ),
                ),
            ]);

            expect(placesSeen()).toEqual(
                ['goteborg', ...waiting].toSorted().map((id) => [id, 1]),
            );
        });

        it.each(['bucharest', 'krakow', 'anchorage'])(
            'moves no number when %s breaks out twice',
            (id) => {
                const [other] = linkedTo(id);

                play({ [id]: FULL, [other]: FULL }, [
                    infected(id, 'ember', 0),
                    outbreak(1, id, [], [other]),
                    outbreak(2, other, []),
                    infected(other, 'ember', 0),
                    outbreak(3, other, [], [id]),
                    outbreak(4, id, []),
                ]);

                expect(placesSeen()).toEqual(
                    [id, other].toSorted().map((city) => [city, 1]),
                );
            },
        );

        it('works out the places once, until the scale or the picked city changes', () => {
            const times = () => vi.mocked(badgePlaces).mock.calls.length;

            vi.mocked(badgePlaces).mockClear();
            play(THREE, three);
            pass(5000);
            expect(times()).toBe(1);

            picked = { cityId: 'halifax', from: null };
            render();
            render();
            expect(times()).toBe(2);

            zoom(CLOSE);
            render();
            expect(times()).toBe(3);
        });
    });

    it('drops all pieces together when the events do not add up, and has the numbers', () => {
        play(THREE, three, { infectionDeckCount: 3 });

        expect(travellers()).toEqual([]);
        expect(drops().length).toBeGreaterThan(3);
        expect(numbers()).toEqual(['halifax-1', 'havana-2', 'houston-3']);
    });

    it('keeps the number of an earlier card in view while the next one lands over it', () => {
        play({ anchorage: FULL, vancouver: FULL }, [
            infected('anchorage', 'ember', 0),
            outbreak(1, 'anchorage', [], ['vancouver']),
            outbreak(2, 'vancouver', []),
            infected('vancouver', 'ember', 0),
            outbreak(3, 'vancouver', [], ['anchorage']),
            outbreak(4, 'anchorage', []),
        ]);
        pass(1799);
        pass(1);

        expect(startedOn('data-outbreak')).toEqual([['vancouver-3', 0, 420]]);
        pass(420);
        expect(startedOn('data-outbreak')).toEqual([['anchorage-4', 0, 420]]);
        expect(numbers()).toEqual([
            'anchorage-1',
            'anchorage-4',
            'vancouver-2',
            'vancouver-3',
        ]);
    });

    describe('"Show again"', () => {
        function playAgain() {
            replays++;
            started = [];
            render();
        }

        it('plays from the first outbreak, without what came before it', () => {
            play({ halifax: { ember: 1 } }, [
                infected('halifax', 'ember', 2, true),
                outbreak(1, 'halifax', ['denver']),
            ]);
            pass(3000);
            playAgain();

            expect(told.at(-1)).toBe('again');
            expect(count('halifax')).toBe(3);
            expect(count('denver')).toBe(0);
            expect(startedOn('data-outbreak')).toEqual([['halifax-1', 0, 420]]);
            expect(drops()).toEqual([]);

            pass(900);
            expectOver(['halifax-1']);
            expect(count('denver')).toBe(1);
        });

        it('starts afresh when it is pressed again', () => {
            play(THREE, three);
            pass(3000);
            playAgain();
            pass(1000);
            playAgain();

            expect(numbers()).toEqual(['halifax-1']);
            pass(2700);
            expectOver(['halifax-1', 'havana-2', 'houston-3']);
        });

        it('ends when the next position comes, as when a bot in a room acts', () => {
            play(THREE, three);
            pass(3000);
            playAgain();
            pass(500);

            const { pieces, outbreaks } = table.match;

            started = [];
            answer(pieces, [], { outbreaks });

            expectOver([]);
            expect(started).toEqual([]);
        });

        it('does not play once more for a later position or zoom', () => {
            play(THREE, three);
            pass(3000);
            playAgain();
            pass(3000);
            started = [];
            zoom(WHOLE);

            expectStill();
            expect(told.at(-1)).toBeNull();
        });

        it('does not start afresh for a zoom that comes right after it', () => {
            play(THREE, three);
            pass(3000);
            playAgain();
            zoom(WHOLE);

            expectOver(['halifax-1', 'havana-2', 'houston-3']);
        });

        it('does nothing with reduced motion', () => {
            play(THREE, three);
            pass(3000);
            isReduced = true;
            playAgain();

            expectStill();
        });
    });
});

describe('a cure', () => {
    const PIECES: Pieces = {
        riga: { glass: 2 },
        tunis: { glass: 1, moss: 1 },
        perth: { glass: 3 },
    };
    const found = (fever: Fever = 'glass', seat = 0) =>
        event('cure_found', { seat, fever, cards: [] });
    const won = event('match_won', { seat: 0, fever: 'glass' });
    const at = (cityId: string): Partial<Match> => ({
        seats: saved('start').match.seats.map((seat, index) => ({
            ...seat,
            cityId: index === 0 ? cityId : 'auckland',
        })),
    });
    const CURED: Partial<Match> = { cured: ['glass'], ...at('tunis') };

    /** The old looks that go clear, in order: the city and the fever, and from when to when. */
    const paling = (name = 'data-paling') =>
        started
            .filter(({ element }) => name in element.attributes)
            .map(({ element, options: { delay = 0, duration } }) => ({
                what: `${zeroOf(element).cityId} ${element.attributes[name]}`,
                start: Math.round(delay),
                end: Math.round(delay + duration),
            }))
            .toSorted((a, b) => a.start - b.start);
    const overlays = () =>
        allIn(board).filter((one) => 'data-paling' in one.attributes);
    const isListening = () =>
        Object.values(listeners).some((each) => each.size > 0);

    function pass(milliseconds: number) {
        vi.advanceTimersByTime(milliseconds);
        render();
    }

    it('turns the pieces pale from the city where it was found and outwards, within 1200 ms', () => {
        open(PIECES, at('tunis'));
        answer(PIECES, [found()], CURED);

        const all = paling();

        expect([...new Set(all.map(({ what }) => what))]).toEqual([
            'tunis glass',
            'riga glass',
            'perth glass',
        ]);
        // Every piece of a city at once.
        expect(all).toHaveLength(6);
        expect(all[0].start).toBe(0);
        expect(new Set(all.map(({ start }) => start)).size).toBe(3);
        expect(all.at(-1)!.end).toBe(1200);
        expect(paling('data-paling-ground').map(({ what }) => what)).toEqual([
            'perth glass',
        ]);

        expect(told.at(-1)).toBe('news');
        pass(all.at(-1)!.end);
        expect(told.at(-1)).toBeNull();
        expect(overlays()).toEqual([]);
    });

    it('has the old look over the new one, seen only by its movement', async () => {
        open(PIECES, at('tunis'));
        await loadPictures();
        answer(PIECES, [found()], CURED);

        const [first] = overlays();
        const looks = (element: Drawn) =>
            allIn(element).flatMap((one) => one.attributes['data-art'] ?? []);

        expect(looks(first)[0]).toMatch(/^glass-\d$/);
        // Under it in the same group.
        expect(looks(first.parent!)[0]).toMatch(/^glass-cured-\d$/);
        expect(first.attributes).toMatchObject({
            opacity: '0',
            'aria-hidden': 'true',
            class: 'pointer-events-none',
        });

        const [{ keyframes, options }] = started.filter(
            ({ element }) => 'data-paling' in element.attributes,
        );

        expect(keyframes).toEqual({ opacity: [1, 0] });
        // Until its turn has come.
        expect(options.fill).toBe('backwards');
    });

    it('starts where the pawn stands after its trips, and ends within the same 1200 ms', () => {
        open(PIECES, at('tunis'));
        answer(
            PIECES,
            [
                event('pawn_moved', {
                    seat: 0,
                    from: 'tunis',
                    to: 'perth',
                    card: null,
                    kind: 'direct-flight',
                    link: null,
                }),
                found(),
            ],
            { ...CURED, ...at('perth') },
        );
        expect(overlays()).toEqual([]);

        pass(700);
        expect(paling()[0]).toMatchObject({ what: 'perth glass', start: 0 });
        expect(paling().at(-1)!.end).toBe(500);
    });

    it('takes all of its 1200 ms also when its pieces lie close, whatever lies far away', () => {
        const near = {
            tunis: { glass: 1 },
            marseille: { glass: 1 },
            porto: { glass: 1 },
            auckland: { moss: 1 },
        };

        open(near, at('tunis'));
        answer(near, [found()], CURED);

        expect(paling().map(({ what, end }) => [what, end])).toEqual([
            ['tunis glass', 320],
            ['marseille glass', expect.any(Number)],
            ['porto glass', 1200],
        ]);
    });

    it.each<[string, Pieces, BoardPart]>([
        ['where it was found', { tunis: { glass: 2 } }, BOARD],
        ['in one other city', { riga: { glass: 2 } }, BOARD],
        ['nowhere', {}, BOARD],
        ['nowhere, and the places beside the board', {}, MIDDLE],
    ])('that wins has its 1200 ms with pieces %s', (_, pieces, partOfBoard) => {
        part = partOfBoard;
        open(pieces, at('tunis'));
        answer(pieces, [found(), won], { ...CURED, status: 'finished' });

        pass(1199);
        expect(told.at(-1)).toBe('news');
        expect(isListening()).toBe(true);
        pass(1);
        expect(told.at(-1)).toBeNull();
    });

    it('leaves a new piece of its fever to its own movement', () => {
        open({ tunis: { glass: 1 } }, at('tunis'));
        answer(
            { tunis: { glass: 2 } },
            [found(), infected('tunis', 'glass', 1)],
            CURED,
        );

        expect(drops()).toHaveLength(1);
        expect(paling()).toHaveLength(1);
        expect(drops()[0].x).not.toBeCloseTo(
            whereabouts(
                started.find(
                    ({ element }) => 'data-paling' in element.attributes,
                )!.element,
            ).x,
        );
    });

    it('sweeps for each one of two', () => {
        open(PIECES, at('tunis'));
        answer(PIECES, [found(), found('moss', 1)], {
            ...CURED,
            cured: ['glass', 'moss'],
        });

        // Seat 1 stands in Auckland, far from Tunis.
        expect(
            paling().find(({ what }) => what === 'tunis moss')!.start,
        ).toBeGreaterThan(300);
    });

    it.each<[string, () => void]>([
        ['with reduced motion', () => (isReduced = true)],
        ['in a hidden tab', () => vi.stubGlobal('document', { hidden: true })],
    ])('is just there %s', (_, change) => {
        open(PIECES, at('tunis'));
        change();
        answer(PIECES, [found()], CURED);

        expect(overlays()).toEqual([]);
        expectStill();
        expect(told.at(-1)).toBeNull();
    });

    it('is just there when it was taken back and found in the same answer, or when no piece is left', () => {
        open(PIECES, at('tunis'));
        answer(
            PIECES,
            [found(), event('action_taken_back', { seat: 0 }), found()],
            CURED,
        );
        expect(overlays()).toEqual([]);

        leave();
        news = null;
        open({ riga: { moss: 1 } }, at('tunis'));
        answer({ riga: { moss: 1 } }, [found()], CURED);
        expect(overlays()).toEqual([]);
    });

    it('ends at once on a press', () => {
        open(PIECES, at('tunis'));
        answer(PIECES, [found()], CURED);

        const going = started.filter(
            ({ element }) => 'data-paling' in element.attributes,
        );

        listeners.pointerdown.forEach((listener) => listener());
        render();

        expect(
            going.every(
                ({ finish }) => vi.mocked(finish).mock.calls.length > 0,
            ),
        ).toBe(true);
        expect(overlays()).toEqual([]);
        expect(told.at(-1)).toBeNull();
        expect(isListening()).toBe(false);
    });

    describe('in an answer with an outbreak', () => {
        const outbreak = event('outbreak', {
            cityId: 'perth',
            fever: 'glass',
            number: 1,
            infected: ['brisbane'],
            waiting: [],
            protected: [],
        });
        const AFTER = { ...PIECES, brisbane: { glass: 1 } };
        const before = {
            outbreaks: 0,
            infectionDiscard: [],
            infectionDeckCount: 9,
            ...at('tunis'),
        };
        const after = {
            ...CURED,
            outbreaks: 1,
            infectionDiscard: ['perth'],
            infectionDeckCount: 8,
        };

        it.each([
            ['before it', [found(), infected('perth', 'glass', 0), outbreak]],
            ['after it', [infected('perth', 'glass', 0), outbreak, found()]],
        ])('is just there: %s', (_, events) => {
            open(PIECES, before);
            answer(AFTER, events, after);

            for (let time = 0; time < 2400; time += 300) {
                expect(overlays()).toEqual([]);
                pass(300);
            }

            expect(told.at(-1)).toBeNull();
        });

        it('sweeps after the chain when it wins, and has 1200 ms for that', () => {
            open(PIECES, before);
            answer(
                AFTER,
                [infected('perth', 'glass', 0), outbreak, found(), won],
                { ...after, status: 'finished' },
            );
            expect(overlays()).toEqual([]);

            pass(420);
            pass(479);
            expect(overlays()).toEqual([]);

            started = [];
            pass(1);
            expect(paling().map(({ what }) => what)).toContain(
                'brisbane glass',
            );
            expect(paling().at(-1)!.end).toBe(1200);
            expect(isListening()).toBe(true);

            expect(told.at(-1)).toBe('news');
            pass(1200);
            expect(told.at(-1)).toBeNull();
        });
    });
});

it('lets a press end the last movement of a match, which the result and the lamp wait for', () => {
    open({ tunis: { moss: 1 } });
    answer(
        { riga: { glass: 1 } },
        [treated('tunis', 'moss', 1), infected('riga', 'glass', 1)],
        { status: 'finished' },
    );
    expect(told.at(-1)).toBe('news');

    listeners.pointerdown.forEach((listener) => listener());
    expect(told.at(-1)).toBeNull();
});

describe('the places round the map', () => {
    const FULL = { ember: 3 };
    const outbreak = (number: number, cityId: string, waiting: string[] = []) =>
        event('outbreak', {
            cityId,
            fever: 'ember',
            number,
            infected: [],
            waiting,
            protected: [],
        });
    const rate = event('rate_increased', { step: 2, rate: 2 });
    const counts = (
        outbreaks: number,
        infectionDiscard: string[],
        infectionDeckCount: number,
        infectionStep = 1,
    ) => ({
        outbreaks,
        infectionDiscard,
        infectionDeckCount,
        infectionStep,
        infectionRate: 2,
    });
    const shownNow = () => {
        const { outbreaks, infectionDiscard, infectionStep } = places!.shown;

        return [outbreaks, infectionDiscard, infectionStep];
    };

    function pass(milliseconds: number) {
        vi.advanceTimersByTime(milliseconds);
        render();
    }

    /** An epidemic in a full city, whose outbreak comes before the reshuffle. */
    function playEpidemic() {
        open({ halifax: FULL, havana: FULL }, counts(1, ['riga'], 9));
        answer(
            { halifax: FULL, havana: FULL, cebu: { ember: 1 } },
            [
                rate,
                infected('halifax', 'ember', 0, true),
                outbreak(2, 'halifax', ['havana']),
                outbreak(3, 'havana'),
                event('infection_shuffled', { cards: 2 }),
                infected('cebu', 'ember', 1),
            ],
            counts(3, ['cebu'], 9, 2),
        );
    }

    it('go one step with each outbreak, and the piles after the last', () => {
        playEpidemic();
        expect(shownNow()).toEqual([2, ['riga', 'halifax'], 2]);
        expect(places!.change).toMatchObject({
            before: { outbreaks: 1, infectionStep: 1 },
            cards: { isHit: true, returned: [] },
        });

        const { change } = places!;

        // The same one, so that nothing starts again in the middle of an outbreak.
        pass(420);
        expect(places!.change).toBe(change);

        pass(480);
        expect(shownNow()).toEqual([3, ['riga', 'halifax'], 2]);
        expect(places!.change).toMatchObject({ before: { outbreaks: 2 } });

        pass(420);
        pass(480);
        expect(shownNow()).toEqual([3, ['cebu'], 2]);
        expect(places!.change).toMatchObject({
            before: { outbreaks: 3 },
            cards: { isHit: false, returned: ['riga', 'halifax'] },
        });

        pass(420);
        expect(places!.change).toBeNull();
        expect(told.at(-1)).toBeNull();
    });

    it('are at the end at once after a press', () => {
        playEpidemic();
        listeners.keydown.forEach((listener) => listener());
        render();

        expect(shownNow()).toEqual([3, ['cebu'], 2]);
        expect(places!.change).toBeNull();
    });

    it('start before the first outbreak again with "Show again"', () => {
        playEpidemic();
        pass(420);
        pass(480);
        pass(420);
        pass(480);
        pass(420);
        replays++;
        render();

        expect(places).toMatchObject({
            shown: { outbreaks: 2 },
            change: { before: { outbreaks: 1, infectionStep: 2 } },
        });
    });

    it('wait for the pawns that travel, and change with the pieces', () => {
        const at = (cityId: string): Partial<Match> => ({
            seats: saved('start').match.seats.map((seat) => ({
                ...seat,
                cityId,
            })),
        });

        open({}, { ...at('tunis'), ...counts(0, [], 9) });
        answer(
            { perth: FULL },
            [
                event('pawn_moved', {
                    seat: 0,
                    from: 'tunis',
                    to: 'riga',
                    card: null,
                    kind: 'direct-flight',
                    link: null,
                }),
                rate,
                infected('perth', 'ember', 3, true),
            ],
            { ...at('riga'), ...counts(0, ['perth'], 8, 2) },
        );
        expect(shownNow()).toEqual([0, [], 1]);
        expect(places!.change).toBeNull();

        pass(700);
        expect(shownNow()).toEqual([0, ['perth'], 2]);
        expect(places!.change).toMatchObject({
            before: { infectionStep: 1 },
            cards: { isHit: true },
            share: 1,
        });
    });

    it.each<[string, Partial<Match>, Partial<Match>, MatchEvent[]]>([
        ['the rate', { infectionStep: 1 }, { infectionStep: 2 }, [rate]],
        [
            'a cure of a fever without pieces',
            {},
            { cured: ['ember'] },
            [event('cure_found', { seat: 0, fever: 'ember', cards: [] })],
        ],
        [
            'a reshuffle',
            counts(0, ['riga'], 9),
            counts(0, [], 10),
            [event('infection_shuffled', { cards: 1 })],
        ],
    ])(
        'play %s alone for 420 ms, and not where they lie beside the board',
        (_, before, after, events) => {
            open({}, before);
            answer({}, events, after);
            expect(places!.change).not.toBeNull();
            expect(told.at(-1)).toBe('news');
            pass(420);
            expect(places!.change).toBeNull();
            expect(told.at(-1)).toBeNull();

            leave();
            news = null;
            part = MIDDLE;
            open({}, before);
            answer({}, events, after);
            expect(places).toBeUndefined();
            expect(told.at(-1)).toBeNull();
        },
    );

    it('do not play for a position that was loaded, or with reduced motion', () => {
        open({}, counts(3, ['riga'], 9));
        expect(places!.change).toBeNull();

        isReduced = true;
        answer({}, [rate], counts(3, ['riga'], 9, 2));
        expect(places!.change).toBeNull();
        expect(shownNow()).toEqual([3, ['riga'], 2]);
    });
});

it('tells the page that something plays until the last piece has landed, without an outbreak too', () => {
    open({ tunis: { moss: 1 } });
    expect(told.filter(Boolean)).toEqual([]);

    answer({ riga: { glass: 1 } }, [
        treated('tunis', 'moss', 1),
        infected('riga', 'glass', 1),
    ]);
    expect(told.at(-1)).toBe('news');

    vi.advanceTimersByTime(739);
    render();
    expect(told.at(-1)).toBe('news');
    vi.advanceTimersByTime(1);
    render();
    expect(told.at(-1)).toBeNull();
});
