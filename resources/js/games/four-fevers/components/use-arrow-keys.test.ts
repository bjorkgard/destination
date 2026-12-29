import type { KeyboardEvent } from 'react';
import { expect, it, vi } from 'vite-plus/test';
import { moveFocus } from './use-arrow-keys';

/** A button at a place in the window. One without a box is hidden in this layout. */
function button(left: number, top: number, isShown = true) {
    const height = 20;

    return {
        focus: vi.fn(),
        getClientRects: () => (isShown ? [{}] : []),
        getBoundingClientRect: () => ({
            left,
            top,
            height,
            bottom: top + height,
        }),
    };
}

/** Presses a key on one of the buttons, and tells which one gets the focus. */
function press(
    key: string,
    from: number,
    buttons: ReturnType<typeof button>[],
): number {
    moveFocus({
        key,
        preventDefault: vi.fn(),
        target: buttons[from],
        currentTarget: { querySelectorAll: () => buttons },
    } as unknown as KeyboardEvent<HTMLElement>);

    return buttons.findIndex(({ focus }) => focus.mock.calls.length > 0);
}

it.each([
    ['ArrowRight', 0, 1],
    ['ArrowDown', 1, 2],
    ['ArrowRight', 2, 0],
    ['ArrowLeft', 0, 2],
    ['ArrowUp', 1, 0],
    ['Enter', 1, -1],
])('%s on button %i goes to %i', (key, from, to) => {
    expect(press(key, from, [button(0, 0), button(9, 0), button(18, 0)])).toBe(
        to,
    );
});

it('passes a button that is hidden in this layout', () => {
    expect(
        press('ArrowRight', 0, [
            button(0, 0),
            button(0, 0, false),
            button(9, 0),
        ]),
    ).toBe(2);
});

it('follows the places in the window and not the order of the markup', () => {
    const buttons = [button(0, 40), button(9, 0), button(0, 0)];

    expect(press('ArrowRight', 2, buttons)).toBe(1);
});

it.each([
    [0, 1],
    [1, 2],
    [2, 3],
])('keeps a card that is lifted in its row, from %i to %i', (from, to) => {
    expect(
        press('ArrowRight', from, [
            button(0, 5),
            button(9, 0),
            button(18, 5),
            button(0, 30),
        ]),
    ).toBe(to);
});
