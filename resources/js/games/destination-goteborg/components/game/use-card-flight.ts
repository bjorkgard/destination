import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { drawnTypes } from '@/lib/game';
import { fly } from '@/lib/motion';
import type { GameData, VehicleType } from '@/types/game';

/**
 * Lets the card you draw fly from where it lay to your hand. Call the answer when a move of your own is accepted, before
 * the new position is shown. A refused move never gets there, and nor do the moves of others, so those do not fly.
 */
export function useCardFlight(
    page: RefObject<HTMLElement | null>,
): (before: GameData, action: number, after: GameData) => void {
    const waiting = useRef<{ type: VehicleType; from: DOMRect } | null>(null);
    const end = useRef(() => {});

    // After the drawing of the new position. It is an effect of the page, so the hand has been laid out by then.
    useEffect(() => {
        if (waiting.current !== null) {
            const { type, from } = waiting.current;

            waiting.current = null;
            end.current = flyToHand(page.current!, type, from);
        }
    });

    useEffect(() => () => end.current(), []);

    return (before, action, after) => {
        const type = cardToFly(before, action, after);
        // What rises inside the card, as it is raised while the move is being sent.
        const card = page.current?.querySelector(
            `[data-action="${action}"] > *`,
        );

        end.current();
        waiting.current =
            type === null || !card
                ? null
                : { type, from: card.getBoundingClientRect() };
    };
}

/** The type that your move brought to your hand, or null when it drew no card. */
export function cardToFly(
    before: GameData,
    action: number,
    after: Pick<GameData, 'events'>,
): VehicleType | null {
    const kind = before.legalActions[action]?.kind;

    return kind === 'draw_face_up' || kind === 'draw_blind'
        ? (drawnTypes(after.events, before.view.seat).at(-1) ?? null)
        : null;
}

/**
 * Scrolls the hand to the card and starts the flight, unless the place of the card is not seen. The answer ends the
 * flight at once.
 */
export function flyToHand(
    page: HTMLElement,
    type: VehicleType,
    from: DOMRect,
): () => void {
    const card = page.querySelector<HTMLElement>(`[data-card="${type}"]`);

    if (card === null) {
        return () => {};
    }

    const hand = bringIntoHand(card, 'instant');

    const { x, y, width, height } = card.getBoundingClientRect();
    // Another card of the fan may lie over the middle of this one.
    const isSeen = hand.contains(
        page.ownerDocument.elementFromPoint(x + width / 2, y + height / 2),
    );

    return isSeen ? fly(card, from, page) : () => {};
}

/** The least that brings the whole card in. Only the hand scrolls, never the page. */
export function bringIntoHand(
    card: HTMLElement,
    behavior: ScrollBehavior,
): HTMLElement {
    const hand = card.closest('ul')!;
    const box = hand.getBoundingClientRect();
    const place = card.getBoundingClientRect();
    const past =
        Math.max(0, place.right - box.right) ||
        Math.min(0, place.left - box.left);

    if (past !== 0) {
        hand.scrollBy({ left: past, behavior });
    }

    return hand;
}
