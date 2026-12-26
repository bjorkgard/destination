import type { KeyboardEvent } from 'react';
import { expect, it, vi } from 'vite-plus/test';
import { moveFocus } from './arrow-focus';

/** Presses a key in a group of three controls, from one of them. */
function press(key: string, from: number) {
    const items = [0, 1, 2].map(() => ({ focus: vi.fn() }));
    const preventDefault = vi.fn();

    moveFocus(
        {
            key,
            preventDefault,
            target: items[from],
        } as unknown as KeyboardEvent<HTMLElement>,
        { querySelectorAll: () => items } as unknown as Element,
    );

    return {
        focused: items.flatMap((item, index) =>
            item.focus.mock.calls.length > 0 ? [index] : [],
        ),
        preventDefault,
    };
}

it.each([
    ['ArrowRight', 0, 1],
    ['ArrowRight', 2, 0],
    ['ArrowLeft', 2, 1],
    ['ArrowLeft', 0, 2],
])('takes %s from control %i to control %i', (key, from, to) => {
    const { focused, preventDefault } = press(key, from);

    expect(focused).toEqual([to]);
    expect(preventDefault).toHaveBeenCalledOnce();
});

it.each(['ArrowDown', 'Tab', 'Enter'])('leaves %s alone', (key) => {
    const { focused, preventDefault } = press(key, 1);

    expect(focused).toEqual([]);
    expect(preventDefault).not.toHaveBeenCalled();
});
