import type { FocusEvent } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { useFocusFallback } from './use-focus-fallback';

const page = vi.hoisted(() => ({ afterUpdate: () => {} }));

// Without a browser: the effect is kept, and runs when the test says that the page was updated.
vi.mock('react', () => ({
    useRef: (current: unknown) => ({ current }),
    useLayoutEffect: (effect: () => void) => {
        page.afterUpdate = effect;
    },
}));

const heading = { focus: vi.fn() };
const sheetHeading = { focus: vi.fn() };
const again = { focus: vi.fn() };
const body = {};
let openSheet: typeof sheetHeading | null;

beforeEach(() => {
    vi.clearAllMocks();
    openSheet = null;
    vi.stubGlobal('document', {
        body,
        activeElement: body,
        querySelector: () => openSheet,
        getElementById: () => heading,
    });
});

afterEach(() => vi.unstubAllGlobals());

/** An update of the page takes away what has the focus. */
function lose(findAgain?: (gone: Element) => HTMLElement | null) {
    const { onFocusCapture } = useFocusFallback('heading', findAgain);

    onFocusCapture({
        target: { isConnected: false },
    } as unknown as FocusEvent);
    page.afterUpdate();
}

it('goes to the heading when what had the focus is gone', () => {
    lose();
    expect(heading.focus).toHaveBeenCalledOnce();

    lose(() => null);
    expect(heading.focus).toHaveBeenCalledTimes(2);
});

it('goes to the same thing where it is drawn again', () => {
    lose(() => again as unknown as HTMLElement);

    expect(again.focus).toHaveBeenCalledOnce();
    expect(heading.focus).not.toHaveBeenCalled();
});

it('stays in an open sheet', () => {
    openSheet = sheetHeading;
    lose(() => again as unknown as HTMLElement);

    expect(sheetHeading.focus).toHaveBeenCalledOnce();
    expect(again.focus).not.toHaveBeenCalled();
});
