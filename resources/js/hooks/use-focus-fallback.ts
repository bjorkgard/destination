import { useEffect, useRef } from 'react';
import type { FocusEvent } from 'react';

/**
 * Moves the focus to a heading when an update removes the element that has it. React sends no blur event for a removed
 * element, so a press beside every control is not mistaken for one. Nothing happens without an ID.
 */
export function useFocusFallback(headingId: string | null) {
    const focused = useRef<Element | null>(null);

    useEffect(() => {
        if (focused.current === null || focused.current.isConnected) {
            return;
        }

        focused.current = null;

        if (headingId !== null && document.activeElement === document.body) {
            document.getElementById(headingId)?.focus();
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
