import { createElement, isValidElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { BoardChange } from '../lib/chain';
import { draw, leave } from '../fakes.test-helper';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { BoardPlaces, playChange } from './board-places';

/** The places on the page. Only the test of what starts there has them. */
const places = vi.hoisted(() => ({ current: null as Element | null }));

// Layout effects run there only, in draw().
vi.mock('react', async (importOriginal) => {
    const { hooks } = await import('../fakes.test-helper');

    return {
        ...(await importOriginal<typeof import('react')>()),
        useLayoutEffect: (
            ...effect: Parameters<typeof hooks.useLayoutEffect>
        ) => places.current && hooks.useLayoutEffect(...effect),
    };
});
vi.mock('./use-arrow-keys', () => ({ useArrowKeys: () => ({ ref: places }) }));

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

afterEach(() => vi.restoreAllMocks());

const POSITION: Partial<Match> = {
    outbreaks: 3,
    infectionStep: 4,
    infectionRate: 3,
    playerDeckCount: 24,
    playerDiscard: ['riga', 'porto'],
    infectionDeckCount: 37,
    infectionDiscard: ['prague'],
    pieces: { riga: { moss: 3 } },
};

function markup(
    changes: Partial<Match> = {},
    isInUse = true,
    picture: string | null = null,
    {
        shown,
        change = null,
    }: { shown?: Match; change?: BoardChange | null } = {},
): string {
    const table = saved('start', { ...POSITION, ...changes });

    return renderToStaticMarkup(
        createElement(BoardPlaces, {
            table,
            shown: shown ?? table.match,
            change,
            scale: 0.8,
            picture,
            isInUse,
            onOpen: () => {},
        }),
    );
}

const names = (html: string) =>
    [...html.matchAll(/<button[^>]* aria-label="([^"]+)"/g)].map(
        ([, name]) => name,
    );

/** What a player reads in the button with this name. */
const textIn = (html: string, name: string) =>
    [...html.matchAll(/<button.*?<\/button>/g)]
        .map(([button]) => button)
        .find((button) => button.includes(`aria-label="${name}`))!
        .replaceAll(/<[^>]*>/g, ' ')
        .replaceAll(/\s+/g, ' ')
        .trim();

/** The button of the player cards, as markup. */
const playerCards = (html: string) =>
    /<button[^>]*aria-label="Player cards.*?<\/button>/.exec(html)![0];

describe('the places on the board', () => {
    it('are buttons with the names of the row of numbers', () => {
        expect(names(markup())).toEqual([
            'Outbreaks: 3 of 8',
            'Infection rate: 3',
            'Ember: 24 left of 24, not cured',
            'Glass: 24 left of 24, not cured',
            'Moss: 21 left of 24, not cured',
            'Static: 24 left of 24, not cured',
            'Player cards: 24 left, 2 used',
            'Infection cards: 37 left, 1 used',
        ]);
    });

    it('open the sheet that the number opens', () => {
        const opened: string[] = [];
        const page = createElement(BoardPlaces, {
            table: saved('start', POSITION),
            shown: saved('start', POSITION).match,
            change: null,
            scale: 0.8,
            picture: null,
            isInUse: true,
            onOpen: (sheet) => opened.push(sheet),
        });

        for (const press of pressesIn(page)) {
            press();
        }

        expect(opened).toEqual([
            'tracks',
            'tracks',
            'fevers',
            'fevers',
            'fevers',
            'fevers',
            'player-cards',
            'infection-cards',
        ]);
    });

    it('are only pictures while the row of numbers lies over the board', () => {
        expect(markup({}, true)).not.toContain('inert');
        expect(markup({}, false)).toMatch(/^<section[^>]* inert=""/);
        // The lamp finds the row instead.
        expect(markup({}, true)).toContain('data-lamp="player-cards"');
        expect(markup({}, false)).not.toContain('data-lamp');
    });

    it('show the number of cards and the last used ones', () => {
        const html = markup();

        expect(textIn(html, 'Player cards')).toBe(
            'Player cards 24 Used 2 Porto',
        );
        expect(textIn(html, 'Infection cards')).toBe(
            'Infection 37 Used 1 Prague',
        );
    });

    it('show an event and an epidemic by their kind', () => {
        const top = (card: string) =>
            textIn(markup({ playerDiscard: [card] }), 'Player cards');

        expect(top('forecast')).toMatch(/Used 1 Event$/);
        expect(top('epidemic')).toMatch(/Used 1 Epidemic$/);
    });

    it('have the painted map on a used city card, and the drawing on a used event', () => {
        const pictures = (changes: Partial<Match>) =>
            [...markup(changes).matchAll(/data-picture="([^"]+)"/g)].map(
                ([, name]) => name,
            );

        expect(pictures({})).toEqual(['porto', 'prague']);
        expect(pictures({ playerDiscard: ['forecast'] })).toEqual([
            'forecast',
            'prague',
        ]);
        expect(pictures({ playerDiscard: ['epidemic'] })).toEqual(['prague']);
        // Only the infection card is green, with a dark edge.
        expect(markup().match(/data-tint/g)).toHaveLength(1);
        expect(markup({ infectionDiscard: [] })).not.toContain('data-tint');
        expect(
            [
                ...markup().matchAll(
                    /class="[^"]* (bg-key|bg-card-stock)"><span.*?data-picture="([^"]+)"/g,
                ),
            ].map(([, stock, card]) => [card, stock]),
        ).toEqual([
            ['porto', 'bg-card-stock'],
            ['prague', 'bg-key'],
        ]);
    });

    it('have the large mark on a used event, under a drawing that lets it through until it is there', () => {
        const used = (card: string) =>
            playerCards(markup({ playerDiscard: [card] }));

        expect(used('forecast')).toMatch(
            /class="[^"]*size-\[1\.6em\] max-h-3\/4".*<span[^>]*data-picture="forecast"[^>]*\bbg-transparent\b/,
        );
        expect(used('epidemic')).toContain('size-[1.6em]');
        expect(used('porto')).not.toContain('size-[1.6em]');
    });

    it('have empty frames when no card is used', () => {
        const html = markup({ playerDiscard: [], infectionDiscard: [] });

        expect(textIn(html, 'Player cards')).toBe('Player cards 24 Used 0');
    });

    it('have every step of the two tracks, and a marker on the one now', () => {
        const html = markup();

        expect(textIn(html, 'Outbreaks')).toBe(
            'Outbreaks 0 1 2 3 4 5 6 7 8 Lost 3',
        );
        expect(textIn(html, 'Infection rate')).toBe(
            '2 2 2 3 3 4 4 Infection rate 3',
        );
        expect(html.match(/data-marker/g)).toHaveLength(2);
    });

    it('tell a cured fever by a mark, and an eradicated one by another', () => {
        const html = markup({ cured: ['glass', 'moss'] });

        expect(names(html)).toContain('Moss: 21 left of 24, cured');
        expect(textIn(html, 'Moss')).toBe('21');
        expect(textIn(html, 'Glass: eradicated')).toBe('✕');
        expect(html.match(/data-cured/g)).toHaveLength(1);
    });

    it('ring a fever with one piece left', () => {
        const almost = Object.fromEntries(
            Array.from({ length: 7 }, (_, index) => [
                `city-${index}`,
                { moss: 3 },
            ]),
        );

        expect(markup({ pieces: almost })).not.toContain('data-few');
        expect(
            markup({ pieces: { ...almost, riga: { moss: 2 } } }).match(
                /data-few/g,
            ),
        ).toHaveLength(1);
    });
});

describe('the markers and vials', () => {
    const withPicture = (changes: Partial<Match> = {}) =>
        markup(changes, true, '/objects.avif');
    /** Each object without its shadow, which comes before it. */
    const objects = (html: string) => [
        ...new Set(
            [...html.matchAll(/data-art="([^"]+)"/g)].map(([, name]) => name),
        ),
    ];

    it('are objects of the sheet when its picture is there', () => {
        const html = withPicture();

        expect(objects(html)).toEqual([
            'marker-outbreaks',
            'marker-rate',
            'vial-ember',
            'vial-glass',
            'vial-moss',
            'vial-static',
        ]);
        // Each has its shadow.
        expect(html.match(/data-art=/g)).toHaveLength(12);
        expect(html.match(/url\(#object-edge\)/g)).toHaveLength(6);
    });

    it('show a full vial for a fever that is cured or eradicated', () => {
        expect(objects(withPicture({ cured: ['glass', 'moss'] }))).toEqual([
            'marker-outbreaks',
            'marker-rate',
            'vial-ember',
            'vial-glass-full',
            'vial-moss-full',
            'vial-static',
        ]);
    });

    it('are drawings without the picture, and in forced colours', () => {
        const drawn = (html: string) => html.match(/data-stand-in/g);

        expect(objects(markup())).toEqual([]);
        expect(drawn(markup())).toHaveLength(6);
        expect(markup()).not.toMatch(/class="[^"]*hidden[^"]*" data-stand-in/);

        const html = withPicture();

        expect(drawn(html)).toHaveLength(6);
        expect(
            html.match(/class="hidden forced-colors:inline" data-stand-in/g),
        ).toHaveLength(6);
        expect(html.match(/ class="forced-colors:hidden"/g)).toHaveLength(6);
    });

    it('have the same names and numbers, as text, with and without the picture', () => {
        const [flat, solid] = [markup(), withPicture()];

        expect(names(solid)).toEqual(names(flat));

        for (const name of ['Outbreaks', 'Infection rate', 'Moss', 'Ember']) {
            expect(textIn(solid, name)).toBe(textIn(flat, name));
        }

        expect(textIn(solid, 'Outbreaks')).toMatch(/ Lost 3$/);
    });

    it('dim the vial of an eradicated fever only, and not its symbol', () => {
        const html = withPicture({ cured: ['glass', 'moss'] });
        const dimmed = [...html.matchAll(/<button.*?<\/button>/g)]
            .map(([button]) => button)
            .filter((button) => button.includes('data-gone'));

        expect(dimmed).toHaveLength(1);
        expect(names(dimmed[0])).toEqual(['Glass: eradicated']);

        const alone = (html: string) =>
            html.match(/<g opacity="0.4" data-gone="">.*<\/g>/)?.[0];

        expect(alone(dimmed[0])).toContain('data-art="vial-glass-full"');
        expect(alone(dimmed[0])).not.toContain('style="color:');
        expect(dimmed[0]).toContain('style="color:');
    });

    it.each([0, 1, 2, 3, 4, 5, 6, 7, 8])(
        'have the marker on the place of %i outbreaks',
        (outbreaks) => {
            const html = withPicture({ outbreaks });
            const [, x, y] = html.match(
                new RegExp(
                    `<text x="([^"]+)" y="([^"]+)"[^>]*>${outbreaks}</text>`,
                ),
            )!;

            expect(html.split('data-marker=""')[1]).toMatch(
                `translate(${x} ${y})`,
            );
        },
    );
});

describe('while something plays on the map', () => {
    const at = (changes: Partial<Match> = {}) =>
        saved('start', { ...POSITION, ...changes }).match;
    const still = { isHit: false, returned: [] };
    /** The places when the map has come from one position to another. */
    const played = (
        before: Partial<Match>,
        now: Partial<Match> = {},
        cards: BoardChange['cards'] = still,
    ) =>
        markup(now, true, null, {
            change: { before: at(before), cards, share: 1 },
        });
    /** Where the marker of a track lies, in the place of that. */
    const markerIn = (html: string, name: string) =>
        /data-marker="".*?translate\((\S+) (\S+)\)/
            .exec(
                [...html.matchAll(/<button.*?<\/button>/g)]
                    .map(([button]) => button)
                    .find((button) => button.includes(`aria-label="${name}`))!,
            )!
            .slice(1)
            .map(Number);
    const count = (html: string, pattern: RegExp) =>
        [...html.matchAll(pattern)].length;

    it('the markers, the vials and the piles are those of the map, and the names those of the end', () => {
        const html = markup({ outbreaks: 5, cured: ['moss'] }, true, null, {
            shown: at({
                outbreaks: 4,
                infectionRate: 2,
                infectionStep: 1,
                infectionDiscard: [],
                infectionDeckCount: 38,
            }),
        });

        expect(names(html)).toEqual(
            names(markup({ outbreaks: 5, cured: ['moss'] })),
        );
        expect(textIn(html, 'Outbreaks')).toMatch(/Lost 4$/);
        expect(textIn(html, 'Infection rate')).toMatch(/rate 2$/);
        expect(textIn(html, 'Infection cards')).toBe('Infection 38 Used 0');
        expect(html).not.toContain('data-cured');
    });

    it.each<[string, Partial<Match>, Partial<Match>]>([
        ['Outbreaks', { outbreaks: 2 }, { outbreaks: 3 }],
        ['Infection rate', { infectionStep: 1 }, { infectionStep: 2 }],
    ])('the marker of "%s" comes from its last place', (name, before, now) => {
        const [from, to] = [before, now].map((changes) =>
            markerIn(markup(changes), name),
        );
        const html = played(before, now);
        const [, x, y] = /data-from="(\S+)px (\S+)px"/.exec(html)!;

        expect(markerIn(html, name)).toEqual(to);
        expect(Number(x)).toBeCloseTo(from[0] - to[0]);
        expect(Number(y)).toBeCloseTo(from[1] - to[1]);
        expect(count(html, /data-from/g)).toBe(1);
    });

    it('a full vial lands when its fever is cured, and the cross when it is eradicated', () => {
        const few = { pieces: { riga: { moss: 1 } } };
        const cured = { ...few, cured: ['moss' as const] };
        const gone = { ...cured, pieces: {} };
        const landing = (html: string) =>
            [...html.matchAll(/data-lands="(\w+)"/g)].map(([, what]) => what);

        expect(landing(played(few, cured))).toEqual(['vial']);
        expect(landing(played(cured, gone))).toEqual(['cross']);
        expect(landing(played({ pieces: {} }, gone))).toEqual([
            'vial',
            'cross',
        ]);
        expect(landing(played(cured, cured))).toEqual([]);
        expect(landing(markup(cured))).toEqual([]);
    });

    it('the card of an epidemic comes from the deck, over the one that was used before it', () => {
        const now = { infectionDiscard: ['prague', 'perth'] };
        const html = played({}, now, { isHit: true, returned: [] });
        const [, place] = /(Infection cards.*?)<\/button>/.exec(html)!;

        expect(
            [...place.matchAll(/data-picture="([^"]+)"/g)].map(([, id]) => id),
        ).toEqual(['prague', 'perth']);
        expect(place).toMatch(
            /data-hit="-\d+(\.\d+)?px 0"[^>]*>(?!.*prague).*perth/,
        );
        expect(html).not.toContain('data-returned');
        // With nothing that moves only the top one is drawn.
        expect(markup(now)).not.toContain('data-hit');
        expect(count(markup(now), /data-picture="(prague|perth)"/g)).toBe(1);
    });

    it('the used cards go back on the deck over what is turned after them', () => {
        const html = played(
            {},
            { infectionDiscard: ['cebu'] },
            {
                isHit: true,
                returned: ['prague', 'perth'],
            },
        );
        const [now, returned] = html.split('data-returned=');

        expect(now).toContain('data-picture="cebu"');
        expect(now).not.toContain('data-hit');
        expect(returned).toMatch(/^"-\d+(\.\d+)?px 0"/);
        expect(returned).toContain('data-hit');
        expect(returned).toContain('data-picture="perth"');
        // Only its movement shows it.
        expect(html).toMatch(
            /<span(?=[^>]*data-returned)(?=[^>]*aria-hidden="true")[^>]*class="[^"]*opacity-0/,
        );
    });

    describe('the movements', () => {
        const TOKENS: Record<string, string> = {
            '--time-move': '320ms',
            '--time-settle': '420ms',
            '--ease-settle': 'ease-out',
        };

        /** Places with these attributes, and what is started there: which, from when to when, and how it starts. */
        function placesWith(parts: Record<string, string>) {
            vi.stubGlobal('getComputedStyle', () => ({
                getPropertyValue: (name: string) => TOKENS[name],
            }));
            vi.stubGlobal('matchMedia', () => ({ matches: false }));

            const all: unknown[][] = [];
            const finish = vi.fn();
            const root = {
                querySelectorAll: (selector: string) =>
                    Object.entries(parts)
                        .filter(([name]) => selector === `[${name}]`)
                        .map(([name, value]) => ({
                            getAnimations: () => [],
                            getAttribute: () => value,
                            animate: (
                                keyframes: unknown,
                                {
                                    delay = 0,
                                    duration,
                                }: { delay?: number; duration: number },
                            ) => {
                                all.push([
                                    name,
                                    Math.round(delay),
                                    Math.round(delay + duration),
                                    keyframes,
                                ]);

                                return { finish };
                            },
                        })),
            } as unknown as Element;

            return { all, finish, root };
        }

        function start(
            parts: Record<string, string>,
            change: Partial<BoardChange>,
        ) {
            const { all, finish, root } = placesWith(parts);
            const ends = playChange(root, {
                before: at(),
                cards: still,
                share: 1,
                ...change,
            });

            vi.unstubAllGlobals();

            return { all, ends, finish };
        }

        it('start with each change, once, and end when that is over', () => {
            const { all, finish, root } = placesWith({ 'data-from': '9px 0' });
            const table = saved('start', POSITION);
            const show = (change: BoardChange | null) =>
                draw(() =>
                    BoardPlaces({
                        table,
                        shown: table.match,
                        change,
                        scale: 0.8,
                        picture: null,
                        isInUse: true,
                        onOpen: () => {},
                    }),
                );
            const first = { before: at(), cards: still, share: 1 };

            places.current = root;
            show(null);
            expect(all).toEqual([]);

            show(first);
            show(first);
            expect(all).toHaveLength(1);

            show({ ...first });
            expect(finish).toHaveBeenCalledTimes(1);
            expect(all).toHaveLength(2);

            show(null);
            expect(finish).toHaveBeenCalledTimes(2);
            expect(all).toHaveLength(2);

            places.current = null;
            leave();
            vi.unstubAllGlobals();
        });

        it('are a move for a marker and a landing for a vial and a cross, and can be ended', () => {
            const { all, ends, finish } = start(
                { 'data-from': '-50px 9px', 'data-lands': 'vial' },
                {},
            );

            expect(all).toEqual([
                ['data-from', 0, 320, [{ translate: '-50px 9px', offset: 0 }]],
                [
                    'data-lands',
                    0,
                    420,
                    [{ translate: '0 -18px', opacity: 0, offset: 0 }],
                ],
            ]);
            ends.forEach((end) => end());
            expect(finish).toHaveBeenCalledTimes(2);
        });

        it('shrink with a shorter step of a chain', () => {
            const { all } = start(
                { 'data-from': '-50px 9px', 'data-lands': 'vial' },
                { share: 0.5 },
            );

            expect(all.map(([, , end]) => end)).toEqual([160, 210]);
        });

        it('bring the card of an epidemic first, and then take the pile back in the same time as a landing', () => {
            const parts = {
                'data-hit': '-130px 0',
                'data-returned': '-130px 0',
            };
            const times = (cards: BoardChange['cards']) =>
                start(parts, { cards }).all.map(([name, from, to]) => [
                    name,
                    from,
                    to,
                ]);

            expect(times({ isHit: true, returned: ['perth'] })).toEqual([
                ['data-hit', 0, 210],
                ['data-returned', 210, 420],
                ['data-returned', 210, 420],
            ]);
            expect(
                start(
                    { 'data-returned': '-130px 0' },
                    { cards: { isHit: false, returned: ['perth'] } },
                ).all,
            ).toEqual([
                ['data-returned', 0, 320, { translate: ['0 0', '-130px 0'] }],
                ['data-returned', 0, 320, { opacity: [1, 1, 1, 0] }],
            ]);
        });
    });
});

/** What each button would do, in the order of the page. Runs the components with React itself, which keeps the hooks. */
function pressesIn(page: ReactElement): (() => void)[] {
    const presses: (() => void)[] = [];

    vi.spyOn(console, 'error').mockImplementation(() => {});

    const collect = (at: unknown) => {
        if (Array.isArray(at)) {
            at.forEach(collect);
        } else if (isValidElement<Record<string, unknown>>(at)) {
            if (typeof at.props.onClick === 'function') {
                presses.push(at.props.onClick as () => void);
            } else {
                collect(at.props.children);
            }
        }
    };
    const Reader = () => {
        collect(
            (page.type as (props: unknown) => unknown)(page.props) as unknown,
        );

        return null;
    };

    renderToStaticMarkup(createElement(Reader));

    return presses;
}
