import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, LegalAction, VehicleType } from '@/types/game';
import { PLACES } from '../../lib/board-places';
import type { TableLayout } from '../../lib/table-layout';
import { Piles, tabStopOf } from './piles';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const ROW: VehicleType[] = ['5', 'taxi', '1', 'ferry', 'bike'];

const FIRST_CARD: LegalAction[] = [
    ...ROW.map((_, index) => ({ kind: 'draw_face_up' as const, index })),
    { kind: 'draw_blind' },
    { kind: 'draw_trips' },
];

/** Every open card but the taxi, and the deck. */
const SECOND_CARD = FIRST_CARD.filter(
    (action) =>
        action.kind !== 'draw_trips' &&
        !(action.kind === 'draw_face_up' && action.index === 1),
);

function game(
    legalActions: LegalAction[],
    view: Partial<GameData['view']> = {},
): GameData {
    return {
        isRoom: true,
        results: null,
        legalActions,
        view: {
            phase: 'choose_action',
            faceUp: ROW,
            deckCount: 47,
            discardCount: 6,
            tripDeckCount: 24,
            ...view,
        },
    } as unknown as GameData;
}

function markup(
    position: GameData,
    {
        pending = null,
        layout = 'tablet',
        isDrawingTrips = false,
        isShaded = false,
        scale,
        isPicture,
    }: {
        pending?: number | null;
        layout?: TableLayout;
        isDrawingTrips?: boolean;
        isShaded?: boolean;
        scale?: number;
        isPicture?: boolean;
    } = {},
): string {
    return renderToStaticMarkup(
        createElement(Piles, {
            game: position,
            moves: { pending, send: () => {} },
            layout,
            isDrawingTrips,
            isShaded,
            scale,
            isPicture,
            onPickTrips: () => {},
            onOpenRoutes: () => {},
        }),
    );
}

/** The name of every pile and open card, in their order, with the action a press sends. */
function piles(html: string): [name: string, action: string | undefined][] {
    return [...html.matchAll(/<button[^>]*>/g)].map(([button]) => [
        /aria-label="([^"]*)"/.exec(button)?.[1] ?? '',
        /data-action="(\d+)"/.exec(button)?.[1],
    ]);
}

describe('on your turn', () => {
    it('gives every pile the action that a press sends', () => {
        expect(piles(markup(game(FIRST_CARD)))).toEqual([
            ['Draw from deck. 47 cards left. Can be played', '5'],
            ['Draw trips. 24 trips. Uses your whole turn. Can be played', '6'],
            ['Line 5. Can be played', '0'],
            ['Taxi. Whole turn. Can be played', '1'],
            ['Line 1. Can be played', '2'],
            ['Ferry. Can be played', '3'],
            ['Bike. Can be played', '4'],
        ]);
    });

    it('says why the trips and the taxi cannot be the second card', () => {
        const all = piles(
            markup(game(SECOND_CARD, { phase: 'choose_second_card' })),
        );

        expect(all[1]).toEqual([
            'Draw trips. 24 trips. Not after a card',
            undefined,
        ]);
        expect(all[3]).toEqual([
            'Taxi. 1st card only. Not after a card',
            undefined,
        ]);
        expect(all[4]).toEqual(['Line 1. Can be played', '1']);
    });

    it('keeps the card that is being sent raised, and lets nothing else be pressed', () => {
        const html = markup(game(FIRST_CARD), { pending: 2 });

        expect(piles(html)[4]).toEqual([
            'Line 1. Selected. Sending your move…',
            '2',
        ]);
        expect(html.match(/<button/g)).toHaveLength(7);
        expect(html.match(/aria-disabled="true"/g)).toHaveLength(7);
    });
});

it('has no action on any pile, but the reason, on the turn of another', () => {
    const all = piles(markup(game([])));

    expect(all).toHaveLength(7);

    for (const [name, action] of all) {
        expect(name).toMatch(/\. Not your turn$/);
        expect(action).toBeUndefined();
    }
});

describe('a deck without cards', () => {
    it('stays and says so when used cards can be shuffled in', () => {
        expect(piles(markup(game(FIRST_CARD, { deckCount: 0 })))[0]).toEqual([
            'Draw from deck. Shuffles 6 used cards. Can be played',
            '5',
        ]);
    });

    // Added by gstack-ship coverage audit.
    // Value: protects=the deck back prints the used cards, with the shuffle sign, when the deck is empty; fails_when=the back
    // shows deckCount (0) or loses the sign; why_new=only the card's name was checked; seam=none; no_claim=not how it looks
    it('prints how many used cards are shuffled in on its back', () => {
        const html = markup(game(FIRST_CARD, { deckCount: 0 }));

        expect(html).toMatch(
            /lucide-shuffle[^>]*>(?:<(?!\/svg)[^>]*>)*<\/svg>6</,
        );
    });

    it('is a dashed place when there are none', () => {
        const html = markup(
            game(FIRST_CARD.slice(0, 5), {
                deckCount: 0,
                discardCount: 0,
                tripDeckCount: 0,
            }),
        );

        expect(piles(html)).toHaveLength(5);
        expect(html).toMatch(/border-dashed[^>]*>No cards left</);
        expect(html).toMatch(/border-dashed[^>]*>No trips left</);
    });
});

it('keeps a dashed place for each open card that is missing', () => {
    const html = markup(
        game([{ kind: 'draw_blind' }], { faceUp: ['5', '1', '1'] }),
    );

    expect(piles(html)).toHaveLength(5);
    expect(html.match(/border-dashed/g)).toHaveLength(2);
});

it.each([
    ['choose_action', 'Draw cards'],
    ['choose_second_card', 'Draw one more card'],
] as const)('is named by what it asks in %s', (phase, name) => {
    expect(markup(game(FIRST_CARD, { phase }))).toMatch(
        new RegExp(`<h2[^>]*>${name}<`),
    );
});

it('is one stop for Tab', () => {
    expect(
        markup(game(FIRST_CARD)).match(/<button[^>]*tabindex="0"/g),
    ).toHaveLength(1);
    expect(
        markup(game(FIRST_CARD)).match(/<button[^>]*tabindex="-1"/g),
    ).toHaveLength(6);
});

describe('the stop for Tab', () => {
    const OPEN_CARDS = FIRST_CARD.slice(0, 5);

    /** The names of the piles and cards that Tab reaches. */
    const stops = (html: string) =>
        [...html.matchAll(/<button[^>]*tabindex="0"[^>]*>/g)].map(
            ([button]) => /aria-label="([^"]*)"/.exec(button)![1],
        );

    it('is an open card when both decks are empty', () => {
        const html = markup(
            game(OPEN_CARDS, {
                deckCount: 0,
                discardCount: 0,
                tripDeckCount: 0,
            }),
        );

        expect(stops(html)).toEqual(['Line 5. Can be played']);
    });

    it('is a card that can be taken, and not the trips before it', () => {
        const html = markup(
            game(SECOND_CARD.slice(0, 4), {
                phase: 'choose_second_card',
                deckCount: 0,
                discardCount: 0,
            }),
        );

        expect(stops(html)).toEqual(['Line 5. Can be played']);
    });

    const piles = [
        { name: 'cards', isAllowed: true },
        { name: 'trips', isAllowed: false },
        { name: '0', isAllowed: true },
        { name: '1', isAllowed: false },
    ];

    it.each([
        ['stays on the card that had the focus', '0', '0'],
        ['leaves one that cannot be taken', '1', 'cards'],
        ['leaves one that is gone', '4', 'cards'],
        ['starts at the first one', null, 'cards'],
    ])('%s', (_, focused, stop) => {
        expect(tabStopOf(piles, focused)).toBe(stop);
    });

    it('stays where the focus was while nothing can be taken', () => {
        const closed = piles.map((pile) => ({ ...pile, isAllowed: false }));

        expect(tabStopOf(closed, '1')).toBe('1');
        expect(tabStopOf(closed, '4')).toBe('cards');
        expect(tabStopOf([], '1')).toBeUndefined();
    });
});

it('has the button for the routes only where the board has none', () => {
    for (const layout of ['column', 'wide'] as const) {
        expect(markup(game(FIRST_CARD), { layout })).toContain('>Routes<');
    }

    for (const layout of ['wide-low', 'tablet', 'side', 'phone'] as const) {
        expect(markup(game(FIRST_CARD), { layout })).not.toContain('Routes');
    }

    // The page puts it in the column, or on the board.
    expect(
        markup(game(FIRST_CARD), { layout: 'board', scale: 1 }),
    ).not.toContain('Routes');
});

it('has the compact cards beside the cards on the board, and those with a picture in the other column', () => {
    /** The small cards of 44 px are square. */
    const squares = (layout: TableLayout) =>
        markup(game(FIRST_CARD), { layout }).match(/aspect-square/g)?.length;

    expect(squares('board')).toBe(squares('side'));
    expect(squares('column')).toBeUndefined();
});

describe('with the lamp down', () => {
    /** Whether each pile lies in the shade. */
    const shades = (html: string) =>
        html
            .split('<button')
            .slice(1)
            .map(
                (button) =>
                    !/bg-shade-down[^"]*opacity-0/.test(
                        button.split('</button>')[0],
                    ),
            );

    it('shades every pile when a route is picked', () => {
        expect(shades(markup(game(FIRST_CARD)))).toEqual(Array(7).fill(false));
        expect(shades(markup(game(FIRST_CARD), { isShaded: true }))).toEqual(
            Array(7).fill(true),
        );
    });

    it('keeps the picked trips deck raised and clear', () => {
        const html = markup(game(FIRST_CARD), {
            isShaded: true,
            isDrawingTrips: true,
        });

        expect(shades(html)).toEqual([true, false, ...Array(5).fill(true)]);
        expect(piles(html)[1][0]).toContain('Selected');
    });
});

it('names the decks and the places of the row, also while no card can be taken', () => {
    for (const actions of [FIRST_CARD, []]) {
        expect(
            [...markup(game(actions)).matchAll(/data-pile="([^"]*)"/g)].map(
                ([, name]) => name,
            ),
        ).toEqual(['cards', 'trips', '0', '1', '2', '3', '4']);
    }
});

describe('on the board', () => {
    const onBoard = (
        position: GameData,
        more: Parameters<typeof markup>[1] = {},
    ) => markup(position, { layout: 'board', scale: 1, ...more });

    /** How many edges each deck shows. */
    const edges = (html: string) =>
        html
            .split('data-pile="0"')[0]
            .split('<button')
            .slice(0, 2)
            // The edges come before the top card.
            .map((deck) => deck.match(/data-edge=""/g)?.length ?? 0);

    it('has the names and actions of every other layout', () => {
        for (const position of [
            game(FIRST_CARD),
            game(SECOND_CARD, { phase: 'choose_second_card' }),
            game(FIRST_CARD, { deckCount: 0 }),
            game([]),
        ]) {
            for (const layout of [
                'column',
                'wide',
                'wide-low',
                'tablet',
                'tablet-low',
                'side',
                'phone',
            ] as const) {
                // Without "Routes".
                expect(piles(markup(position, { layout })).slice(0, 7)).toEqual(
                    piles(onBoard(position)),
                );
            }
        }
    });

    it('lies in the printed places, which move and grow with the board', () => {
        expect(Object.keys(PLACES)).toHaveLength(3);

        for (const scale of [0.75, 1.5]) {
            const html = onBoard(game(FIRST_CARD), { scale });

            for (const { x, y, width, height } of Object.values(PLACES)) {
                expect(html).toContain(
                    `left:${x * scale}px;top:${y * scale}px;width:${width * scale}px;height:${height * scale}px`,
                );
            }
        }

        for (const layout of ['column', 'wide', 'tablet', 'phone'] as const) {
            expect(markup(game(FIRST_CARD), { layout })).not.toMatch(
                /left:\d+px;top:\d+px;width/,
            );
        }
    });

    it('has open cards of at least 64 px', () => {
        const widths = (scale: number) =>
            [
                ...onBoard(game(FIRST_CARD), { scale }).matchAll(
                    /<button[^>]*data-pile="\d"[^>]*style="width:([\d.]+)px/g,
                ),
            ].map(([, width]) => Number(width));

        expect(widths(0.75)).toEqual(Array(5).fill(64));
        expect(widths(1)).toEqual(Array(5).fill(85));
    });

    it('has open cards that do not grow with the text of the browser', () => {
        const css = readFileSync(
            new URL('../../../../../css/app.css', import.meta.url),
            'utf8',
        );

        for (const isPicture of [false, true]) {
            const cards = onBoard(game(FIRST_CARD), { isPicture })
                .split(/(?=<(?:button|div)[^>]*aria-label=)/)
                .filter((card) => card.includes('style="width:85px"'));

            expect(cards).toHaveLength(5);

            for (const card of cards) {
                // Every size of text on it, and the unit of all other sizes.
                const sizes = new Set(
                    [...card.matchAll(/\btext-(heading|small|label|count)\b/g)]
                        .map(([, name]) => `text-${name}`)
                        .concat('spacing'),
                );

                for (const name of sizes) {
                    const rem = new RegExp(`--${name}: ([\\d.]+)rem`).exec(css);

                    expect(card).toContain(
                        `[--${name}:${Number(rem?.[1] ?? 0.25) * 16}px]`,
                    );
                }
            }
        }

        for (const layout of ['column', 'wide', 'tablet', 'phone'] as const) {
            expect(markup(game(FIRST_CARD), { layout })).not.toContain(
                '[--text-',
            );
        }
    });

    it('prints the name and number of each deck once, beside it and not on its back', () => {
        const html = onBoard(game(FIRST_CARD));

        expect(html).toMatch(/>Cards<\/span><span[^>]*>47</);
        expect(html).toMatch(/>Trips<\/span><span[^>]*>24</);
        expect(html.match(/>47</g)).toHaveLength(1);
        expect(html).not.toContain('data-count');
    });

    it('shows how thick each deck is', () => {
        expect(
            edges(
                onBoard(game(FIRST_CARD, { deckCount: 78, tripDeckCount: 28 })),
            ),
        ).toEqual([5, 5]);
        expect(
            edges(
                onBoard(game(FIRST_CARD, { deckCount: 3, tripDeckCount: 1 })),
            ),
        ).toEqual([1, 1]);
    });

    it('says in its place that a deck is empty, and that used cards are shuffled in', () => {
        const empty = onBoard(
            game(FIRST_CARD.slice(0, 5), {
                deckCount: 0,
                discardCount: 0,
                tripDeckCount: 0,
            }),
        );
        const used = onBoard(game(FIRST_CARD, { deckCount: 0 }));

        expect(piles(empty)).toHaveLength(5);
        expect(empty).toContain('>No cards left<');
        expect(empty).toContain('>No trips left<');
        expect(empty).not.toContain('data-edge=""');
        expect(used).toMatch(/>Cards<\/span><span[^>]*>6</);
        expect(used).toContain('lucide-shuffle');
    });

    it('keeps the printed place of an open card that is missing', () => {
        const places = (faceUp: VehicleType[]) =>
            onBoard(game(FIRST_CARD, { faceUp })).match(
                /width:98px;height:127px/g,
            );

        expect(places(ROW)).toHaveLength(5);
        expect(places(['5', '1'])).toHaveLength(5);
    });

    it('lets a drag on the bare land between the cards reach the board', () => {
        expect(onBoard(game(FIRST_CARD))).toMatch(
            /<section id="piles"[^>]*class="[^"]*pointer-events-none/,
        );
    });
});

describe('pictures of the cards on the board', () => {
    const picture = (
        position: GameData,
        more: Parameters<typeof markup>[1] = {},
    ) =>
        markup(position, {
            layout: 'board',
            scale: 1,
            isPicture: true,
            ...more,
        });

    it('take no press and no focus, and nothing finds them', () => {
        for (const position of [
            game(FIRST_CARD),
            game([]),
            game(FIRST_CARD, { deckCount: 0, tripDeckCount: 0 }),
        ]) {
            const html = picture(position);

            expect(html).toMatch(/^<section [^>]*inert=""/);
            expect(html).not.toMatch(
                /<button|tabindex| id="|data-(pile|action|lamp)|aria-labelledby/,
            );
        }
    });

    it('look as the cards do, without the line of one that can be taken', () => {
        const position = game(FIRST_CARD);
        const inUse = markup(position, { layout: 'board', scale: 1 });
        const html = picture(position);

        for (const part of [
            /data-edge=""/g,
            /<img/g,
            /width:98px;height:127px/g,
        ]) {
            expect(html.match(part)).toEqual(inUse.match(part));
        }

        expect(html).toMatch(/>Cards<\/span><span[^>]*>47</);
        expect(inUse).toContain('border-enamel ');
        expect(html).not.toContain('border-enamel ');
    });

    it('lie in the shade with the board, also the deck that is picked beside it', () => {
        const html = picture(game(FIRST_CARD), {
            isShaded: true,
            isDrawingTrips: true,
        });
        const shades = html.match(/<span data-shade=""[^>]*>/g)!;

        expect(shades).toHaveLength(7);
        expect(shades.join()).not.toContain('opacity-0');
        expect(html).not.toContain('Selected');
    });
});

describe('the decks beside the board', () => {
    it.each([
        ['column', 5],
        ['wide', 5],
        ['wide-low', 0],
        ['tablet', 0],
        ['tablet-low', 0],
        ['side', 0],
        ['phone', 0],
    ] as const)('in %s show %i edges when they are full', (layout, count) => {
        const html = markup(
            game(FIRST_CARD, { deckCount: 78, tripDeckCount: 28 }),
            { layout },
        );

        expect(html.match(/data-edge=""/g)?.length ?? 0).toBe(2 * count);
        // The number is on the back.
        expect(html.match(/data-count/g)).toHaveLength(2);
        expect(html.match(/>78</g)).toHaveLength(1);
    });
});

it('has a blue back for the cards and a sepia one for the trips, in every layout', () => {
    for (const [layout, scale] of [
        ['board', 1],
        ['column', undefined],
        ['tablet', undefined],
        ['phone', undefined],
    ] as const) {
        const [cards, trips] = markup(game(FIRST_CARD), { layout, scale })
            .split('data-pile="0"')[0]
            .split('data-pile="trips"');

        expect(cards).toContain('bg-game-rail');
        // The space between the rails.
        expect(cards).toContain('stroke-game-rail');
        expect(cards).not.toMatch(/game-(sepia|navy)/);
        expect(trips).toContain('bg-game-sepia');
        expect(trips).not.toMatch(/game-(rail|navy)/);
    }
});
