import { useLayoutEffect, useRef } from 'react';
import type { FocusEvent } from 'react';

/** The title of the sheet that is open. Under it nothing can take the focus. */
export function openSheetHeading(): HTMLElement | null {
    return document.querySelector<HTMLElement>(
        '[role="dialog"][data-state="open"] h2',
    );
}

/**
 * Moves the focus to a heading when an update removes the element that has it, or makes it inert: the one of an open
 * sheet, else the given one. React sends no blur event for a removed element, so a press beside every control is not
 * mistaken for one. Nothing happens without an ID. What is drawn again in another place keeps the focus, if `findAgain`
 * finds it there.
 */
export function useFocusFallback(
    headingId: string | null,
    findAgain: (gone: Element) => HTMLElement | null = () => null,
) {
    const focused = useRef<Element | null>(null);

    // Before the browser takes the focus from what is inert, and before a sheet takes it itself from what is gone.
    useLayoutEffect(() => {
        const { current: element } = focused;

        if (
            element === null ||
            (element.isConnected && element.closest('[inert]') === null)
        ) {
            return;
        }

        focused.current = null;

        if (
            headingId !== null &&
            (document.activeElement === document.body ||
                document.activeElement === element)
        ) {
            (
                openSheetHeading() ??
                findAgain(element) ??
                document.getElementById(headingId)
            )?.focus();
        }
    });

    return {
        onFocusCapture: (event: FocusEvent) => {
            focused.current = event.target;
        },
        onBlurCapture: () => {
            focused.current = null;
        },
    };
}
