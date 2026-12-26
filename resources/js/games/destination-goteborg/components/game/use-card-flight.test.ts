import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { GameData, GameEvent, VehicleType } from '@/types/game';
import { cardToFly, flyToHand } from './use-card-flight';

const { fly } = vi.hoisted(() => ({ fly: vi.fn(() => () => {}) }));

vi.mock('@/lib/motion', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    fly,
}));

const before = {
    view: { seat: 1 },
    legalActions: [
        { kind: 'draw_face_up', index: 0 },
        { kind: 'draw_blind' },
        { kind: 'draw_trips' },
        { kind: 'claim_route', routeId: 'a', type: '5', taxis: 0 },
    ],
} as unknown as GameData;

function drew(
    seat: number,
    type: VehicleType | undefined,
    from: 'face_up_card_drawn' | 'blind_card_drawn' = 'face_up_card_drawn',
): GameEvent {
    return { sequence: 1, type: from, data: { seat, type } } as GameEvent;
}

const after = (...events: GameEvent[]) => ({ events }) as unknown as GameData;

describe('the card that flies', () => {
    it('is the one you took, from the row or the deck', () => {
        expect(cardToFly(before, 0, after(drew(1, '5')))).toBe('5');
        expect(
            cardToFly(before, 1, after(drew(1, 'bike', 'blind_card_drawn'))),
        ).toBe('bike');
    });

    it('is still yours when others have drawn after you', () => {
        expect(
            cardToFly(
                before,
                0,
                after(
                    drew(1, '5'),
                    drew(2, 'taxi'),
                    drew(0, undefined, 'blind_card_drawn'),
                ),
            ),
        ).toBe('5');
    });

    it('is none when the position holds no draw of yours', () => {
        expect(cardToFly(before, 0, after())).toBeNull();
        expect(cardToFly(before, 0, after(drew(2, '5')))).toBeNull();
    });

    it('is none for another move', () => {
        expect(cardToFly(before, 2, after(drew(1, '5')))).toBeNull();
        expect(cardToFly(before, 3, after(drew(1, '5')))).toBeNull();
        expect(cardToFly(before, 9, after(drew(1, '5')))).toBeNull();
    });
});

describe('the flight', () => {
    const from = { x: 900, y: 200, width: 72, height: 101 } as DOMRect;

    /** A page with one card in the hand. The point in its middle shows the hand, or something else. */
    function page(isSeen: boolean, x = 100) {
        const hit = {};
        let scrolled = 0;
        const hand = {
            contains: (element: unknown) => isSeen && element === hit,
            getBoundingClientRect: () => ({ left: 0, right: 375 }),
            scrollBy: vi.fn(({ left }: ScrollToOptions) => {
                scrolled += left!;
            }),
        };
        const card = {
            closest: () => hand,
            getBoundingClientRect: () => ({
                x: x - scrolled,
                y: 600,
                left: x - scrolled,
                right: x - scrolled + 120,
                width: 120,
                height: 168,
            }),
        };
        const asked: number[][] = [];

        return {
            card,
            hand,
            asked,
            element: {
                querySelector: (selector: string) =>
                    selector === '[data-card="5"]' ? card : null,
                ownerDocument: {
                    elementFromPoint: (x: number, y: number) => {
                        asked.push([x, y]);

                        return hit;
                    },
                },
            } as unknown as HTMLElement,
        };
    }

    beforeEach(() => fly.mockClear());

    it('goes to the card of that type in the hand', () => {
        const { element, card, asked } = page(true);

        flyToHand(element, '5', from, null);

        expect(asked).toEqual([[160, 684]]);
        expect(fly.mock.calls).toEqual([[card, from, element, null]]);
    });

    it('brings the back of a card from the deck', () => {
        const { element, card } = page(true);
        const back = {} as Element;

        flyToHand(element, '5', from, back);

        expect(fly.mock.calls).toEqual([[card, from, element, back]]);
    });

    it.each([
        ['right', 400, 145, 315],
        ['left', -50, -50, 60],
    ])(
        'first scrolls only the hand, at once, to a card cut off on the %s',
        (_side, x, left, middle) => {
            const { element, hand, asked } = page(true, x);

            flyToHand(element, '5', from, null);

            expect(hand.scrollBy.mock.calls).toEqual([
                [{ left, behavior: 'instant' }],
            ]);
            expect(asked).toEqual([[middle, 684]]);
        },
    );

    it('leaves the hand where it is when the whole card is in it', () => {
        const { element, hand } = page(true);

        flyToHand(element, '5', from, null);

        expect(hand.scrollBy).not.toHaveBeenCalled();
    });

    it('does not start when the hand is not on the screen, or not on the page', () => {
        flyToHand(page(false).element, '5', from, null);
        flyToHand(page(true).element, 'taxi', from, null);

        expect(fly).not.toHaveBeenCalled();
    });
});
