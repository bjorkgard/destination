import { createElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Moves } from '@/components/game/controls';
import { tellCompletedTrips } from '@/games/destination-goteborg/components/game/trips-toast';
import type { LampAim } from '@/lib/lamp';
import type { GuideScript } from '@/lib/guide';
import type { GameData, GameMap, Rules } from '@/types/game';
import type { TableLayout } from '../../lib/table-layout';
import { GameTable } from './show';

type Slots = {
    lamp: LampAim | null;
    piles: ReactElement<{ moves: Moves }>;
    board: ReactElement<{
        cards?: (scale: number) => ReactNode;
        onWholeChange: (isWhole: boolean) => void;
    }>;
    offer: ReactElement<{
        selectedTripIds: string[];
        onToggle: (tripId: string) => void;
    }>;
    slip: ReactElement<{
        children: ReactElement<{ moves: Moves; isTight?: boolean }>;
    }>;
    hasTripRows: boolean;
    isSlipTight?: boolean;
};
type Answers = {
    onSuccess: (next: GameData) => void;
    onHttpException: (response: { status: number; data: string }) => void;
};

const { browser, effects, table, news, sent, focus, memory } = vi.hoisted(
    () => ({
        browser: { layout: 'phone' as TableLayout, hasTicketRoom: false },
        effects: {
            play: vi.fn(),
            drop: vi.fn(),
            end: vi.fn(),
            isLastRoundLit: false,
        },
        table: { slots: null as unknown },
        news: { onAnswer: null as unknown },
        sent: vi.fn(),
        focus: { findAgain: (_gone: Element): unknown => null },
        /** What the page remembers from one drawing to the next, in the order it asks. */
        memory: {
            isOn: false,
            isChanged: false,
            states: [] as unknown[],
            next: 0,
        },
    }),
);

// A static render forgets everything, so a test that lets something happen to the page keeps its states here.
vi.mock('react', async (importOriginal) => {
    const react = await importOriginal<typeof import('react')>();

    return {
        ...react,
        useState: (first: unknown) => {
            if (!memory.isOn) {
                return react.useState(first);
            }

            const { states } = memory;
            const at = memory.next++;

            if (!(at in states)) {
                states[at] = typeof first === 'function' ? first() : first;
            }

            return [
                states[at],
                (next: unknown) => {
                    const value =
                        typeof next === 'function' ? next(states[at]) : next;

                    memory.isChanged ||= !Object.is(value, states[at]);
                    states[at] = value;
                },
            ];
        },
    };
});

vi.mock('@/hooks/use-focus-fallback', () => ({
    openSheetHeading: () => null,
    useFocusFallback: (_: string, findAgain: typeof focus.findAgain) => {
        focus.findAgain = findAgain;

        return {};
    },
}));

vi.mock('@/games/destination-goteborg/components/game/trips-toast', () => ({
    tellCompletedTrips: vi.fn(),
}));

vi.mock(
    '@/games/destination-goteborg/components/game/use-table-effects',
    () => ({ useTableEffects: () => effects }),
);

vi.mock(
    '@/games/destination-goteborg/components/game/use-table-layout',
    async () => {
        const { NO_EDGE } =
            await import('@/games/destination-goteborg/lib/board-view');

        return {
            useTableLayout: () => browser.layout,
            useHasTicketRoom: () => browser.hasTicketRoom,
            useBoardEdge: () => NO_EDGE,
        };
    },
);

// A static render cannot press anything, so the test takes the handlers from what the page gives its parts.
vi.mock('@/games/destination-goteborg/components/game/table-grid', () => ({
    TableGrid: (slots: unknown) => {
        table.slots = slots;

        return null;
    },
}));

vi.mock('@/hooks/use-updates', () => ({
    useUpdates: ({ onAnswer }: { onAnswer: unknown }) => {
        news.onAnswer = onAnswer;

        return { isLost: false, isAsking: false, askNow: () => {} };
    },
}));

vi.mock('@inertiajs/react', async () => {
    const { useState } = await import('react');

    return {
        Head: () => null,
        Link: () => null,
        router: { on: () => () => {} },
        useRemember: useState,
        useHttp: () => ({
            transform: () => {},
            cancel: () => {},
            submit: (_route: unknown, answers: unknown) => {
                sent(answers);

                return Promise.resolve();
            },
        }),
        usePage: () => ({ url: '/', props: { auth: { user: null } } }),
    };
});

const map = {
    stations: [
        { id: 'a', name: 'Alfa' },
        { id: 'b', name: 'Beta' },
    ],
    routes: [],
    trips: [{ id: 't1', from: 'a', to: 'b', points: 10 }],
} as unknown as GameMap;

function game(
    more: Partial<GameData> = {},
    view: Partial<GameData['view']> = {},
): GameData {
    return {
        id: 'game',
        isRoom: true,
        channel: null,
        version: 1,
        deadline: null,
        serverTime: '2026-12-26T12:00:00Z',
        missedTurns: 0,
        legalActions: [{ kind: 'draw_blind' }],
        completedTripIds: [],
        events: [{ sequence: 1, type: 'passed', data: { seat: 1 } }],
        results: null,
        seats: ['You', 'Anna'].map((name) => ({ name, heldByBot: false })),
        ...more,
        view: {
            seat: 0,
            phase: 'choose_action',
            activeSeat: 0,
            turnsLeft: null,
            turnOrder: [0, 1],
            faceUp: [],
            cards: [],
            trips: ['t1'],
            offeredTrips: [],
            seats: [0, 1].map(() => ({ claims: [], tripCount: 1 })),
            ...view,
        },
    } as unknown as GameData;
}

const NEXT = game({
    version: 2,
    events: [
        { sequence: 2, type: 'blind_card_drawn', data: { seat: 0, type: '1' } },
    ] as GameData['events'],
});

/** Draws the page once, and gives what it handed to its parts. */
function open(guide?: GuideScript, position = game()) {
    renderToStaticMarkup(
        createElement(GameTable, {
            game: position,
            map,
            rules: {} as Rules,
            guide,
        }),
    );

    return {
        ...(table.slots as Slots),
        onAnswer: news.onAnswer as (next: GameData, isBack: boolean) => void,
    };
}

function press(): Answers {
    open().piles.props.moves.send(0);

    return sent.mock.lastCall![0] as Answers;
}

beforeEach(() => {
    vi.clearAllMocks();
    effects.play.mockReturnValue({ tripIds: [] });
    effects.isLastRoundLit = false;
    Object.assign(browser, { layout: 'phone', hasTicketRoom: false });
});

describe('the effects', () => {
    it('end when you send a move', () => {
        press();

        expect(effects.end).toHaveBeenCalledOnce();
        expect(effects.play).not.toHaveBeenCalled();
    });

    it('play what your move led to, and know which move it was', () => {
        press().onSuccess(NEXT);

        expect(effects.play.mock.calls).toEqual([[game(), NEXT, 0]]);
    });

    it('play what others did, which is nobody’s own move here', () => {
        open().onAnswer(NEXT, false);

        const [[before, after, action]] = effects.play.mock.calls;

        expect(effects.play).toHaveBeenCalledOnce();
        expect(before).toEqual(game());
        expect(after).toMatchObject({ version: 2 });
        expect(action).toBeUndefined();
    });

    it('play what had happened when your move came too late', () => {
        press().onHttpException({ status: 409, data: JSON.stringify(NEXT) });

        expect(effects.play.mock.calls).toEqual([[game(), NEXT, undefined]]);
    });

    it('light the table when the last round begins', () => {
        expect(open().lamp?.target).not.toBe('board');

        effects.isLastRoundLit = true;

        expect(open().lamp).toMatchObject({ target: 'board', pool: 'page' });
    });
});

describe('a completed trip', () => {
    it('is told in a toast', () => {
        effects.play.mockReturnValue({ tripIds: ['t1'] });
        open().onAnswer(NEXT, false);

        expect(tellCompletedTrips).toHaveBeenCalledOnce();
        expect(vi.mocked(tellCompletedTrips).mock.lastCall).toContainEqual([
            't1',
        ]);
    });

    it('is not told in the guide, whose own text says it', () => {
        effects.play.mockReturnValue({ tripIds: ['t1'] });
        open({
            start: game(),
            moves: { 1: { action: 0, positions: [NEXT] } },
        }).piles.props.moves.send(0);

        expect(effects.play).toHaveBeenCalledOnce();
        expect(tellCompletedTrips).not.toHaveBeenCalled();
    });

    it('is not told when there is none', () => {
        open().onAnswer(NEXT, false);

        expect(tellCompletedTrips).not.toHaveBeenCalled();
    });
});

const GUIDE: GuideScript = {
    start: game(),
    moves: { 1: { action: 0, positions: [NEXT] } },
};

const offering = (more: Partial<GameData> = {}) =>
    game(
        {
            legalActions: [{ kind: 'keep_trips', tripIds: ['t1'] }],
            ...more,
        },
        { phase: 'choose_trips', trips: [], offeredTrips: ['t1'] },
    );

describe('offered trips with the cards on the board', () => {
    const lieAs = (position: GameData, guide?: GuideScript) => {
        const { offer, hasTripRows } = open(guide, position);

        // Never both, and never neither.
        expect(Boolean(offer)).toBe(!hasTripRows);

        return hasTripRows ? 'rows' : 'tickets';
    };

    it.each([
        [true, 'tickets'],
        [false, 'rows'],
    ])('are tickets when there is room for them: %s', (hasTicketRoom, form) => {
        Object.assign(browser, { layout: 'board', hasTicketRoom });

        expect(lieAs(offering())).toBe(form);
    });

    it('are rows in the guide and with a message', () => {
        Object.assign(browser, { layout: 'board', hasTicketRoom: true });

        expect(lieAs(offering(), GUIDE)).toBe('rows');
        expect(lieAs(offering({ missedTurns: 1 }))).toBe('rows');
    });

    it.each<[TableLayout, boolean, boolean]>([
        ['wide', false, true],
        ['wide', true, false],
        ['column', false, false],
        ['board', false, false],
        ['wide-low', false, true],
        ['wide-low', true, false],
        ['phone', false, false],
    ])(
        'in %s with room for tickets: %s make the slip tight: %s',
        (layout, hasTicketRoom, isTight) => {
            Object.assign(browser, { layout, hasTicketRoom });

            // The message makes them rows in every window.
            const { slip, isSlipTight } = open(
                undefined,
                offering({ missedTurns: 1 }),
            );

            expect(Boolean(isSlipTight)).toBe(isTight);
            expect(Boolean(slip.props.children.props.isTight)).toBe(isTight);
        },
    );

    it('are tickets in the guide where the cards lie in the column', () => {
        Object.assign(browser, { layout: 'column', hasTicketRoom: true });

        expect(lieAs(offering(), GUIDE)).toBe('tickets');
    });
});

describe('the piles', () => {
    const LAYOUTS: TableLayout[] = [
        'board',
        'column',
        'wide',
        'wide-low',
        'tablet',
        'tablet-low',
        'side',
        'phone',
    ];
    const position = game(
        {},
        {
            faceUp: ['1', '2', 'taxi', 'ferry', 'bike'],
            deckCount: 40,
            discardCount: 0,
            tripDeckCount: 20,
        },
    );

    const offered = game(
        { legalActions: [{ kind: 'keep_trips', tripIds: ['t1'] }] },
        { ...position.view, phase: 'choose_trips', offeredTrips: ['t1'] },
    );

    const markup = (...parts: ReactNode[]) =>
        renderToStaticMarkup(createElement('div', null, ...parts));
    const matches = (html: string, pattern: RegExp) =>
        [...html.matchAll(pattern)].map(([, found]) => found);
    const namesIn = (html: string) =>
        matches(html, /<button[^>]*aria-label="([^"]*)"[^>]*data-pile=/g);

    /** The page with all that it remembers. What happens to it shows in the next drawing. */
    function play(shown = position, guide?: GuideScript) {
        memory.states = [];

        return () => {
            do {
                Object.assign(memory, {
                    isOn: true,
                    isChanged: false,
                    next: 0,
                });

                try {
                    open(guide, shown);
                } finally {
                    memory.isOn = false;
                }
            } while (memory.isChanged);

            const slots = table.slots as Slots;
            const { board, piles } = slots;

            return {
                ...slots,
                onBoard: markup(board.props.cards?.(0.75)),
                beside: markup(piles || null),
                routes: matches(
                    markup(board, piles || null),
                    /id="(open-routes)"/g,
                ).length,
            };
        };
    }

    it.each(
        LAYOUTS.flatMap((layout) =>
            [true, false].flatMap((isWhole) =>
                [false, true].map((isOffer) => ({ layout, isWhole, isOffer })),
            ),
        ),
    )(
        'have one set in use, or none while trips are offered: $layout, whole $isWhole, offered $isOffer',
        ({ layout, isWhole, isOffer }) => {
            browser.layout = layout;

            for (const guide of [undefined, GUIDE]) {
                const draw = play(isOffer ? offered : position, guide);

                draw().board.props.onWholeChange(isWhole);

                const { onBoard, beside, routes } = draw();
                const html = onBoard + beside;
                const isUsed = !isOffer;
                const isOnBoard = isUsed && layout === 'board' && isWhole;

                expect(html.match(/id="piles"/g) ?? []).toHaveLength(
                    isUsed ? 1 : 0,
                );
                expect(html.match(/tabindex="0"/g) ?? []).toHaveLength(
                    isUsed ? 1 : 0,
                );
                expect(matches(html, /data-pile="([^"]*)"/g)).toEqual(
                    isUsed ? ['cards', 'trips', '0', '1', '2', '3', '4'] : [],
                );
                expect(matches(html, /data-lamp="([^"]*)"/g)).toEqual(
                    isUsed ? ['piles', 'trips-deck'] : [],
                );
                expect(onBoard.includes('id="piles"')).toBe(isOnBoard);
                expect(onBoard.includes('inert=""')).toBe(
                    layout === 'board' && !isOnBoard,
                );
                expect(beside).not.toContain('inert');

                if (layout === 'board' || isUsed) {
                    expect(routes).toBe(1);
                }
            }
        },
    );

    it('say the same to a screen reader on the board and beside it', () => {
        browser.layout = 'board';

        const draw = play();
        const whole = draw();

        whole.board.props.onWholeChange(false);

        expect(namesIn(whole.onBoard)).toHaveLength(7);
        expect(namesIn(draw().beside)).toEqual(namesIn(whole.onBoard));
    });

    it('keep the focus on the card, whichever set comes', () => {
        browser.layout = 'board';

        const draw = play();
        const cardIn = (html: string) =>
            html.match(/<button[^>]*data-pile="3"[^>]*>/)![0];
        const gone = {
            getAttribute: (name: string) => (name === 'data-pile' ? '3' : null),
        } as unknown as Element;
        /** Where the focus goes from the third card, on a page with only this. */
        const next = (html: string) => {
            vi.stubGlobal('document', {
                querySelector: (selector: string) =>
                    selector === '[data-pile="3"]' &&
                    html.includes('data-pile="3"')
                        ? cardIn(html)
                        : null,
            });

            return focus.findAgain(gone);
        };

        draw().board.props.onWholeChange(false);

        const { onBoard, beside, board } = draw();

        expect(next(onBoard + beside)).toBe(cardIn(beside));

        board.props.onWholeChange(true);

        const back = draw();

        expect(next(back.onBoard + back.beside)).toBe(cardIn(back.onBoard));

        // No set is in use then, so it goes where it goes in every layout.
        const none = play(offered)();

        expect(next(none.onBoard + none.beside)).toBeNull();
        vi.unstubAllGlobals();
    });

    it('leave a ticked trip ticked through a zoom, and come back once the trips are kept', () => {
        Object.assign(browser, { layout: 'board', hasTicketRoom: true });

        const draw = play(offered);

        draw().offer.props.onToggle('t1');

        for (const isWhole of [false, true, false]) {
            draw().board.props.onWholeChange(isWhole);

            expect(draw().offer.props.selectedTripIds).toEqual(['t1']);
        }

        draw().slip.props.children.props.moves.send(0);
        (sent.mock.lastCall![0] as Answers).onSuccess({
            ...position,
            version: 2,
        });

        const zoomedIn = draw();

        expect(zoomedIn.offer).toBe(false);
        expect(namesIn(zoomedIn.beside)).toHaveLength(7);
        expect(zoomedIn.onBoard).not.toContain('data-pile');

        zoomedIn.board.props.onWholeChange(true);

        const whole = draw();

        expect(namesIn(whole.onBoard)).toHaveLength(7);
        expect(whole.beside).not.toContain('data-pile');
    });
});

describe('the button for the routes', () => {
    /** How many the page has, on the board and among the piles. */
    const count = (position: GameData, guide?: GuideScript) => {
        const { board, piles } = open(guide, position);

        return (
            renderToStaticMarkup(
                createElement('div', null, board, piles || null),
            ).match(/id="open-routes"/g) ?? []
        ).length;
    };

    it.each<[TableLayout, number]>([
        ['board', 1],
        // They have it among the piles, which are away then.
        ['column', 0],
        ['wide', 0],
        ['wide-low', 1],
        ['tablet', 1],
        // The slip hides it.
        ['side', 0],
    ])(
        'is there once in %s, and %i times while trips are offered',
        (layout, whileOffered) => {
            browser.layout = layout;

            expect(count(game())).toBe(1);
            expect(count(game(), GUIDE)).toBe(1);
            expect(count(offering())).toBe(whileOffered);
        },
    );

    it('keeps the focus when it moves to its other place', () => {
        browser.layout = 'column';
        open();

        const moved = {};

        vi.stubGlobal('document', {
            getElementById: (id: string) =>
                id === 'open-routes' ? moved : null,
            querySelector: (selector: string) =>
                selector === '#open-routes' ? moved : null,
        });

        const gone = (id: string) =>
            ({ id, getAttribute: () => null }) as unknown as Element;

        expect(focus.findAgain(gone('open-routes'))).toBe(moved);
        expect(focus.findAgain(gone('something-else'))).toBeNull();
        vi.unstubAllGlobals();
    });
});
