import type { Match } from '../types';
import { answers, discards, playableEvents } from './choices';
import type { Picked } from './moment';

/** Everything that is chosen and not yet played. */
export type Choices = {
    picked: Picked | null;
    /** The cards that are chosen to discard or to pay for a cure. */
    cards: string[];
    /** What else is chosen on the slip: a card, a station, a fever or a trade. */
    choice: string | null;
    /** The cards of the Forecast as the person has laid them. */
    order: string[];
    /** What was chosen when a question came, with what could be done then. It comes back when that can be done again. */
    aside?:
        | (Pick<Choices, 'picked' | 'cards' | 'choice'> & { can: string })
        | null;
};

export const NOTHING = { picked: null, cards: [], choice: null };

/** The order that the cards of a Forecast begin with. */
export function forecastOrder({ forecastDraft, forecast }: Match): string[] {
    return forecastDraft ?? forecast ?? [];
}

/** Those that are still to be discarded, one after another. */
export function cardsLeft({ picked, cards }: Choices, next: Match): string[] {
    return picked === null
        ? cards.filter((card) => discards(next).some(({ id }) => id === card))
        : [];
}

export function hasSameChoices(before: Match, next: Match): boolean {
    return choicesOf(before) === choicesOf(next);
}

/**
 * What is left of it in a new position of a room, where others can change something at any time. All of it stays while the
 * person can do the same as before.
 */
export function choicesInRoom(
    earlier: Choices,
    before: Match,
    next: Match,
    isOwnMove: boolean,
): Choices {
    const can = choicesOf(next);
    // The person can be ahead of the answers while they lay the cards.
    const order =
        next.forecast !== null &&
        JSON.stringify(next.forecast) === JSON.stringify(before.forecast)
            ? earlier.order
            : forecastOrder(next);

    if (!isOwnMove && can === choicesOf(before)) {
        return { ...earlier, order };
    }

    const { aside = null, ...chosen } = earlier;

    if (aside?.can === can) {
        const { picked, cards, choice } = aside;

        return { picked, cards, choice, order, aside: null };
    }

    const isInterrupted =
        next.legalActions.length === 0 || answers(next) !== null;

    // The own question also takes the choices away, and a no gives them back.
    if (isInterrupted && (!isOwnMove || next.question !== null)) {
        const { picked, cards, choice } = chosen;

        return {
            ...NOTHING,
            order,
            aside:
                picked === null
                    ? aside
                    : { picked, cards, choice, can: choicesOf(before) },
        };
    }

    return !isOwnMove && stillFits(chosen.picked, next)
        ? { ...chosen, order }
        : { ...NOTHING, cards: cardsLeft(earlier, next), order };
}

/** What an event asks for, and a city that is only looked at, stay while others go on. The slip looks up what can be done. */
function stillFits(picked: Picked | null, next: Match): boolean {
    const events = playableEvents(next);

    return (
        (picked?.kind === 'city' && next.activeSeat !== next.seat) ||
        (picked?.kind === 'event' && events.includes(picked.event)) ||
        (picked?.kind === 'events' && events.length > 0)
    );
}

function choicesOf({ legalActions }: Match): string {
    return JSON.stringify(legalActions);
}
