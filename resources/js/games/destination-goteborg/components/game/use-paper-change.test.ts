import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { usePaperChange } from './use-paper-change';

// Without a browser the effect runs at once.
vi.mock('react', () => ({
    useEffectEvent: (callback: unknown) => callback,
    useEffect: (effect: () => void) => effect(),
}));

/** An element that is one of these itself, or has one of them in it. */
class FakeElement {
    constructor(
        private own: string,
        private inside = '',
    ) {}

    matches(selector: string) {
        return selector.split(', ').includes(this.own);
    }

    querySelector(selector: string) {
        return selector.split(', ').includes(this.inside) ? this : null;
    }
}

const handleChange = vi.fn();
let tell: (records: object[]) => void;
let watched: MutationObserverInit;

beforeEach(() => {
    handleChange.mockClear();
    vi.stubGlobal('Element', FakeElement);
    vi.stubGlobal('document', { body: 'body' });
    vi.stubGlobal(
        'MutationObserver',
        class {
            constructor(callback: typeof tell) {
                tell = callback;
            }

            observe(_: unknown, options: MutationObserverInit) {
                watched = options;
            }

            disconnect() {}
        },
    );

    usePaperChange(handleChange);
});

afterEach(() => vi.unstubAllGlobals());

const nodes = (change: object) => ({
    type: 'childList',
    addedNodes: [],
    removedNodes: [],
    ...change,
});

it('tells when the page itself comes', () => {
    expect(handleChange).toHaveBeenCalledOnce();
});

it.each([
    ['a message', new FakeElement('[data-lamp="message"]')],
    ['the paper of a slip', new FakeElement('[data-slip]')],
    ['a sheet', new FakeElement('[role="dialog"]')],
    [
        'a part with a message in it',
        new FakeElement('div', '[data-lamp="message"]'),
    ],
])('tells when %s comes and when it goes', (_, element) => {
    handleChange.mockClear();

    tell([nodes({ addedNodes: [element] })]);
    expect(handleChange).toHaveBeenCalledTimes(1);

    tell([nodes({}), nodes({ removedNodes: [element] })]);
    expect(handleChange).toHaveBeenCalledTimes(2);
});

it('tells when the slip on the same paper is about something else', () => {
    handleChange.mockClear();

    expect(watched.attributeFilter).toEqual(['data-slip']);
    tell([nodes({ type: 'attributes' })]);

    expect(handleChange).toHaveBeenCalledOnce();
});

it('says nothing of other changes, such as a trip that is ticked', () => {
    handleChange.mockClear();

    tell([
        nodes({ addedNodes: [new FakeElement('svg')] }),
        // Text is a node, but no element.
        nodes({ removedNodes: [{ data: 'Choose at least 2' }] }),
    ]);

    expect(handleChange).not.toHaveBeenCalled();
});
