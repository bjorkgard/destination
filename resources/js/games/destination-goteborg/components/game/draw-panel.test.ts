import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, LegalAction, VehicleType } from '@/types/game';
import { DrawPanel } from './draw-panel';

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

function markup(position: GameData, pending: number | null = null): string {
    return renderToStaticMarkup(
        createElement(DrawPanel, {
            game: position,
            moves: { pending, send: () => {} },
            isWide: true,
        }),
    );
}

/** The name of every pile and open card, in their order, with the action a press sends. */
function piles(html: string): [name: string, action: string | undefined][] {
    return [...html.matchAll(/<button[^>]*>/g)].map(([button]) => [
        /aria-label="([^"]*)"/.exec(button)![1],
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
        const html = markup(game(FIRST_CARD), 2);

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

it('only offers to pass when nothing else can be done', () => {
    const html = markup(game([{ kind: 'pass' }]));

    expect(html).toContain('Pass');
    expect(html.match(/<button/g)).toHaveLength(1);
});
