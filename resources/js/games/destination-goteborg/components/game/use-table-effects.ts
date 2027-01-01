import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
    RAISED,
    flyAway,
    glow,
    isMotionReduced,
    middle,
    milliseconds,
    nudge,
    settle,
    startsInTurn,
} from '@/lib/motion';
import type { InTurn } from '@/lib/motion';
import type { GameData, VehicleType } from '@/types/game';
import { tableEffects } from '../../lib/table-effects';
import type { TableEffects } from '../../lib/table-effects';
import { drawUpright } from './card-back';
import { cardToFly, flyToHand } from './card-flight';
import type { FallingPiece } from './use-piece-drop';

const LANDS: InTurn = { moves: '--time-settle' };
const TRAVELS: InTurn = { moves: '--time-move' };

/** Points leave when the pieces or the brass before them have landed. */
const FOLLOWS: InTurn = { waits: '--time-settle', moves: '--time-move' };

const ABOVE: Keyframe = { translate: RAISED, opacity: 0 };

/** A card as it lay before the new position was drawn, since something else may lie there after. */
type Taken = { copy: HTMLElement; from: DOMRect };

/** What is to move when the new position has been drawn. */
type Plan = TableEffects & {
    /** What the page shows until then, and your own move from there. */
    before: GameData;
    action: number | null;
    ownCard: { type: VehicleType; from: DOMRect; back: Element | null } | null;
    /** By the step. */
    cards: (Taken | null)[];
};

/**
 * Plays what happened between two positions, in one order, on the elements that are there, and holds all of it. Call
 * `play` when a new position is accepted, before it is shown, and `end` when a move is sent. Nothing plays otherwise, so
 * a page that opens is still.
 */
export function useTableEffects(page: RefObject<HTMLElement | null>) {
    const waiting = useRef<Plan | null>(null);
    /** The plan whose position is on the page. React can run the effects of an earlier one after `play`. */
    const drawn = useRef<Plan | null>(null);
    const ends = useRef<(() => void)[]>([]);
    const [isLastRoundLit, setIsLastRoundLit] = useState(false);

    // Before the browser shows the new position, so that what lands is not seen in its place first.
    useLayoutEffect(() => {
        if (waiting.current === null) {
            return;
        }

        const { turn, moment, tripIds } = waiting.current;

        drawn.current = waiting.current;
        waiting.current = null;

        const ring = page.current!.querySelector(
            `[data-lamp="seat-${turn}"] [data-ring]`,
        );
        const landing = [
            ...(ring === null ? [] : [{ element: ring, start: 0 }]),
            ...(moment === 'result' ? resultMoves(page.current!).brass : []),
            ...(moment === 'trip'
                ? ticketsInSight(page.current!, tripIds).map((ticket) => ({
                      element: ticket.querySelector('[data-letter]')!,
                      start: 0,
                  }))
                : []),
        ];

        hold(
            ...landing.map(({ element, start }) =>
                settle(element, ABOVE, start),
            ),
        );
    });

    useEffect(() => {
        const { current: plan } = drawn;

        if (plan === null) {
            return;
        }

        drawn.current = null;

        // The board can still move when a slip has gone, and the hand when the focus does. After this everything lies still.
        const timer = setTimeout(() => hold(...start(page.current!, plan)));

        hold(() => clearTimeout(timer));
    });

    useEffect(() => () => ends.current.forEach((stop) => stop()), []);

    function hold(...stops: (() => void)[]) {
        ends.current.push(...stops);
    }

    /** Everything stands where it belongs at once. */
    function end() {
        waiting.current = null;
        drawn.current = null;
        ends.current.splice(0).forEach((stop) => stop());
        setIsLastRoundLit(false);
    }

    /** The action is your own move, when that is what led to the new position. Tells what is new since the one before. */
    function play(
        before: GameData,
        after: GameData,
        action: number | null = null,
    ): TableEffects {
        // Two can come before React draws. The page then still shows what was before the first, so they are played as one.
        const from = waiting.current ?? { before, action };
        const effects = tableEffects(from.before, after, from.action);
        const table = page.current!;

        end();
        waiting.current = {
            ...effects,
            before: from.before,
            action: from.action,
            ownCard: findOwnCard(table, from.before, after, from.action),
            cards: effects.steps.map((step) =>
                step.kind === 'card' ? takeCard(table, step.place) : null,
            ),
        };

        if (effects.moment === 'last_round' && !isMotionReduced()) {
            const timer = setTimeout(
                () => setIsLastRoundLit(false),
                milliseconds(table, '--time-moment'),
            );

            setIsLastRoundLit(true);
            hold(() => clearTimeout(timer));
        }

        return tableEffects(before, after, action);
    }

    /** The board tells which pieces are new, before the browser shows them. */
    function drop(pieces: FallingPiece[]) {
        const { current: plan } = waiting;

        // The result lies over the board.
        if (pieces.length === 0 || plan?.moment === 'result') {
            return;
        }

        const inTurn = startsInTurn(
            page.current!,
            pieces.map(() => LANDS),
        );
        const planned = plan && scheduleOf(page.current!, plan).pieces;

        hold(
            ...pieces.map(({ element, from }, index) =>
                settle(element, from, planned?.get(element) ?? inTurn[index]),
            ),
        );
    }

    return { play, drop, end, isLastRoundLit };
}

/** When each step and each new piece starts, in milliseconds. Your own card is the first of all. */
function scheduleOf(
    page: Element,
    { steps, ownCard }: Plan,
): { steps: number[]; pieces: Map<Element, number> } {
    const things: InTurn[] = ownCard === null ? [] : [TRAVELS];
    const planned = steps.map((step) => {
        if (step.kind === 'card') {
            return { index: things.push(TRAVELS) - 1, pieces: [] };
        }

        const pieces = [
            ...page.querySelectorAll(
                `[data-route="${step.routeId}"] [data-piece]`,
            ),
        ].map((piece) => ({ piece, index: things.push(LANDS) - 1 }));

        return { index: things.push(FOLLOWS) - 1, pieces };
    });
    const starts = startsInTurn(page, things);

    return {
        steps: planned.map(({ index }) => starts[index]),
        pieces: new Map(
            planned.flatMap(({ pieces }) =>
                pieces.map(({ piece, index }) => [piece, starts[index]]),
            ),
        ),
    };
}

/** Starts all that does not have to be there from the first picture. What is not on the page is left out. */
function start(page: HTMLElement, plan: Plan): (() => void)[] {
    if (plan.moment === 'result') {
        return resultMoves(page).points.map(({ points, from, to, start }) =>
            flyAway(pointsChip(points), from, to, page, start),
        );
    }

    const { ownCard, steps, cards, isYourTurn, moment, tripIds } = plan;
    const schedule = scheduleOf(page, plan);
    // Measured in the hand before that rises.
    const ends =
        ownCard === null
            ? []
            : [flyToHand(page, ownCard.type, ownCard.from, ownCard.back)];

    if (isYourTurn) {
        // The cards and not the hand, which the lamp follows.
        ends.push(
            ...Array.from(
                page.querySelectorAll('[data-lamp="hand"] > li'),
                nudge,
            ),
        );
    }

    steps.forEach((step, index) => {
        const seat = `[data-lamp="seat-${step.seat}"]`;
        const from =
            step.kind === 'card'
                ? cards[index]?.from
                : seenRoute(page, step.routeId);
        const to = page
            .querySelector(step.kind === 'card' ? seat : `${seat} [data-score]`)
            ?.getBoundingClientRect();

        if (from && to) {
            ends.push(
                flyAway(
                    step.kind === 'card'
                        ? cards[index]!.copy
                        : pointsChip(step.points),
                    from,
                    to,
                    page,
                    schedule.steps[index],
                ),
            );
        }
    });

    return moment === 'trip' ? [...ends, ...glowTickets(page, tripIds)] : ends;
}

/** Null when the middle of the route is outside the part of the board that is seen. */
function seenRoute(page: Element, routeId: string): DOMRect | null {
    const route = page.querySelector(`[data-route="${routeId}"]`);
    const board = route?.closest('[data-board]');

    return route && board && isSeen(route, board)
        ? route.getBoundingClientRect()
        : null;
}

function isSeen(element: Element, frame: Element): boolean {
    const { x, y } = middle(element.getBoundingClientRect());
    const { left, right, top, bottom } = frame.getBoundingClientRect();

    return x >= left && x <= right && y >= top && y <= bottom;
}

/** The light stays on the tickets, which lie against each other. For one that the stack hides it is on their number. */
function glowTickets(page: Element, tripIds: string[]): (() => void)[] {
    const tickets = ticketsInSight(page, tripIds);
    const hidden =
        tickets.length < tripIds.length
            ? page.querySelectorAll('[data-tickets] [data-more]')
            : [];

    return [...tickets, ...hidden].map((thing) => glow(thing, true));
}

/** The stack shows only some of the tickets. */
function ticketsInSight(page: Element, tripIds: string[]): Element[] {
    return tripIds.flatMap(
        (id) => page.querySelector(`[data-ticket="${id}"]`) ?? [],
    );
}

/** The brass that lands, and the points that go into the scores after it. Only points that the sheet shows without scrolling. */
function resultMoves(page: Element) {
    const sheet = page.querySelector('[data-lamp="result"]');

    if (sheet === null) {
        return { brass: [], points: [] };
    }

    const brass = [...sheet.querySelectorAll('[data-brass]')];
    const points = [
        ...sheet.querySelectorAll<HTMLElement>('[data-points]'),
    ].flatMap((element) => {
        const total = element.closest('li')!.querySelector('[data-total]')!;

        return isSeen(element, sheet) && isSeen(total, sheet)
            ? [{ element, total }]
            : [];
    });
    const starts = startsInTurn(page, [
        ...brass.map(() => LANDS),
        ...points.map(() => FOLLOWS),
    ]);

    return {
        brass: brass.map((element, index) => ({
            element,
            start: starts[index],
        })),
        points: points.map(({ element, total }, index) => ({
            points: Number(element.dataset.points),
            from: element.getBoundingClientRect(),
            to: total.getBoundingClientRect(),
            start: starts[brass.length + index],
        })),
    };
}

function pointsChip(points: number): HTMLElement {
    const chip = document.createElement('span');

    chip.className =
        'rounded-full border border-key bg-enamel-white px-2 py-0.5 text-score text-key tabular-nums shadow-raised';
    chip.textContent = `+${points}`;

    return chip;
}

/** The card in this place of the row, or with null the top of the deck. */
function takeCard(page: Element, place: number | null): Taken | null {
    const card = page.querySelector<HTMLElement>(
        `[data-pile="${place ?? 'cards'}"]`,
    );

    if (card === null) {
        return null;
    }

    const copy = bareCopy(card);

    copy.style.width = `${card.offsetWidth}px`;
    copy.style.height = `${card.offsetHeight}px`;

    return { copy, from: card.getBoundingClientRect() };
}

/** Where your card lay, and with one from the deck its back. A refused move never gets here. */
function findOwnCard(
    page: Element,
    before: GameData,
    after: GameData,
    action: number | null,
): Plan['ownCard'] {
    const type = action === null ? null : cardToFly(before, action, after);
    // What rises inside the card, as it is raised while the move is being sent.
    const card = page.querySelector(`[data-action="${action}"] > *`);

    if (type === null || card === null) {
        return null;
    }

    const side =
        before.legalActions[action!].kind === 'draw_blind'
            ? card.querySelector<HTMLElement>('[data-side]')
            : null;
    const back = side && bareCopy(side);

    if (back !== null) {
        // It lies in the card of the hand, which stands and is turned as a whole.
        drawUpright(back);
    }

    return { type, from: card.getBoundingClientRect(), back };
}

/** Without the shade of a choice that is made, and without how many cards the deck has. */
function bareCopy(element: HTMLElement): HTMLElement {
    const copy = element.cloneNode(true) as HTMLElement;

    copy.querySelectorAll('[data-shade], [data-count]').forEach((part) =>
        part.remove(),
    );

    return copy;
}
