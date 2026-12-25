import type { KeyboardEvent } from 'react';

/** Moves the focus along a group that is one stop for Tab: right and left go to its next and previous button. */
export function moveFocus(event: KeyboardEvent<HTMLElement>, group: Element) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];

    if (step === undefined) {
        return;
    }

    const buttons = [...group.querySelectorAll('button')];
    const next = buttons.indexOf(event.target as HTMLButtonElement) + step;

    event.preventDefault();
    buttons.at(next % buttons.length)!.focus();
}
