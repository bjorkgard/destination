import { useEffect, useRef } from 'react';
import type { FocusEvent, KeyboardEvent, RefObject } from 'react';

const STEPS: Record<string, number | undefined> = {
    ArrowRight: 1,
    ArrowDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
};

/** The buttons that show, in the order that they are read: a group can have other places in another layout. */
function shownButtons(group: Element): HTMLElement[] {
    const places = [...group.querySelectorAll<HTMLElement>('button')]
        .filter((button) => button.getClientRects().length > 0)
        .map((button) => ({ button, box: button.getBoundingClientRect() }));

    return places
        .toSorted(({ box: a }, { box: b }) => rowOrder(a, b) || a.left - b.left)
        .map(({ button }) => button);
}

/** A card that is lifted stays in its row: another row begins below the middle of this one. */
function rowOrder(a: DOMRect, b: DOMRect): number {
    if (a.top + a.height / 2 < b.top) {
        return -1;
    }

    return b.top + b.height / 2 < a.top ? 1 : 0;
}

/** Makes one of the buttons the stop for Tab. */
function stopAt(buttons: HTMLElement[], stop: HTMLElement | undefined) {
    buttons.forEach((button) => {
        button.tabIndex = button === stop ? 0 : -1;
    });
}

/** Goes on from the button that has the focus, and round from the last one to the first. */
export function moveFocus(event: KeyboardEvent<HTMLElement>) {
    const step = STEPS[event.key];

    if (step === undefined) {
        return;
    }

    const buttons = shownButtons(event.currentTarget);
    const next = buttons.indexOf(event.target as HTMLElement) + step;

    event.preventDefault();
    buttons.at(next % buttons.length)?.focus();
}

/**
 * Makes a group of buttons one stop for Tab, where the arrow keys go to the next and the previous one. Spread it on the
 * element round them. Which buttons show depends on the layout, so the page decides the stop and not the markup.
 */
export function useArrowKeys<Group extends HTMLElement = HTMLDivElement>(): {
    ref: RefObject<Group | null>;
    onFocus: (event: FocusEvent<Group>) => void;
    onKeyDown: (event: KeyboardEvent<Group>) => void;
} {
    const ref = useRef<Group>(null);
    const stop = useRef<HTMLElement>(null);

    // After every render, since the buttons come and go.
    useEffect(() => {
        const settle = () => {
            const buttons = shownButtons(ref.current!);

            stopAt(
                buttons,
                buttons.find((button) => button === stop.current) ?? buttons[0],
            );
        };

        settle();
        window.addEventListener('resize', settle);

        return () => window.removeEventListener('resize', settle);
    });

    return {
        ref,
        onFocus: ({ currentTarget, target }) => {
            stop.current = target;
            stopAt(shownButtons(currentTarget), target);
        },
        onKeyDown: moveFocus,
    };
}
