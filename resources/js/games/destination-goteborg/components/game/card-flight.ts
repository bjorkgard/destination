import { drawnTypes } from '@/lib/game';
import { fly } from '@/lib/motion';
import type { GameData, VehicleType } from '@/types/game';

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
 * Scrolls the hand to the card and starts the flight, unless the place of the card is not seen. A card from the deck brings
 * its back, and turns over on the way. The answer ends the flight at once.
 */
export function flyToHand(
    page: HTMLElement,
    type: VehicleType,
    from: DOMRect,
    back: Element | null,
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

    return isSeen ? fly(card, from, page, back) : () => {};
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
