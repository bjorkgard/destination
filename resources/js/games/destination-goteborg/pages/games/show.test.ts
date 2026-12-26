import { createElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Moves } from '@/components/game/controls';
import { tellCompletedTrips } from '@/games/destination-goteborg/components/game/trips-toast';
import type { LampAim } from '@/lib/lamp';
import type { GuideScript } from '@/lib/guide';
import type { GameData, GameMap, Rules } from '@/types/game';
import { GameTable } from './show';

type Slots = { lamp: LampAim | null; piles: ReactElement<{ moves: Moves }> };
type Answers = {
    onSuccess: (next: GameData) => void;
    onHttpException: (response: { status: number; data: string }) => void;
};

const { effects, table, news, sent } = vi.hoisted(() => ({
    effects: {
        play: vi.fn(),
        drop: vi.fn(),
        end: vi.fn(),
        isLastRoundLit: false,
    },
    table: { slots: null as unknown },
    news: { onAnswer: null as unknown },
    sent: vi.fn(),
}));

vi.mock('@/games/destination-goteborg/components/game/trips-toast', () => ({
    tellCompletedTrips: vi.fn(),
}));

vi.mock(
    '@/games/destination-goteborg/components/game/use-table-effects',
    () => ({ useTableEffects: () => effects }),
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

function game(more: Partial<GameData> = {}): GameData {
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
function open(guide?: GuideScript) {
    renderToStaticMarkup(
        createElement(GameTable, {
            game: game(),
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
