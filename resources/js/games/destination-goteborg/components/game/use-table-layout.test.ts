import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { FRAME_EDGE, NO_EDGE, STRIP_EDGE } from '../../lib/board-view';
import {
    useBoardEdge,
    useHasTicketRoom,
    useTableLayout,
} from './use-table-layout';

type Store = {
    subscribe: (callback: () => void) => () => void;
    snapshot: () => unknown;
    serverSnapshot: () => unknown;
};

const { size, stores, observers } = vi.hoisted(() => ({
    size: { width: 0, height: 0, text: 16 },
    stores: [] as Store[],
    /** Those who are told when a length in rem changes. */
    observers: new Set<() => void>(),
}));

// A static render only takes the server's answer, so here the window is asked.
vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    useSyncExternalStore: (
        subscribe: Store['subscribe'],
        snapshot: Store['snapshot'],
        serverSnapshot: Store['serverSnapshot'],
    ) => {
        stores.push({ subscribe, snapshot, serverSnapshot });

        return snapshot();
    },
}));

const browser = new EventTarget();

beforeEach(() => {
    stores.length = 0;
    observers.clear();
    vi.stubGlobal('document', {
        body: { append: () => {} },
        createElement: () => ({ style: {}, remove: () => {} }),
    });
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(private callback: () => void) {}

            observe({ style }: HTMLElement) {
                if (style.cssText.includes('rem')) {
                    observers.add(this.callback);
                }
            }

            disconnect() {
                observers.delete(this.callback);
            }
        },
    );
    vi.stubGlobal(
        'window',
        Object.assign(browser, {
            matchMedia: (query: string) => ({
                matches: [
                    ...query.matchAll(
                        /min-(width|height): calc\((-?\d+)px \+ ([\d.]+)rem\)/g,
                    ),
                ].every(
                    ([, side, pixels, rem]) =>
                        size[side as 'width' | 'height'] >=
                        Number(pixels) + Number(rem) * size.text,
                ),
            }),
        }),
    );
});

afterEach(() => vi.unstubAllGlobals());

/** A new text size alone is no resize. */
function resize(width: number, height: number, text = 16) {
    const isResized = width !== size.width || height !== size.height;
    const isNewText = text !== size.text;

    Object.assign(size, { width, height, text });

    if (isResized) {
        browser.dispatchEvent(new Event('resize'));
    }

    if (isNewText) {
        observers.forEach((tell) => tell());
    }
}

it.each([
    [1435, 560, FRAME_EDGE],
    [1434, 560, NO_EDGE],
    [1435, 559, NO_EDGE],
    [1435, 813, FRAME_EDGE],
    [1358, 814, NO_EDGE],
    [1359, 814, STRIP_EDGE],
    [2560, 1440, STRIP_EDGE],
])('in a window of %i by %i the edge is %o', (width, height, edge) => {
    resize(width, height);

    expect(useBoardEdge()).toBe(edge);
});

it('follows the text size of the browser, also while the window keeps its size', () => {
    resize(1440, 960);

    expect([useTableLayout(), useHasTicketRoom(), useBoardEdge()]).toEqual([
        'board',
        true,
        STRIP_EDGE,
    ]);

    const told = stores.map(({ snapshot }) => snapshot());
    // As React does: it asks again only when it is told to.
    const stops = stores.map(({ subscribe, snapshot }, index) =>
        subscribe(() => {
            told[index] = snapshot();
        }),
    );

    resize(1440, 960, 24);

    expect(told).toEqual(['column', false, FRAME_EDGE]);

    resize(1440, 960, 25);

    expect(told).toEqual(['wide', false, FRAME_EDGE]);

    resize(1440, 960);

    expect(told).toEqual(['board', true, STRIP_EDGE]);

    stops.forEach((stop) => stop());
    resize(1440, 960, 24);

    expect(told).toEqual(['board', true, STRIP_EDGE]);
});

it('tells whether the offered trips can lie as tickets', () => {
    resize(1440, 960);

    expect(useHasTicketRoom()).toBe(true);

    resize(1440, 959);

    expect(useHasTicketRoom()).toBe(false);
    expect(stores[0].serverSnapshot()).toBe(false);
});

it('tells that a wide window has no room for them when the text is larger', () => {
    resize(1280, 700);

    expect([useTableLayout(), useHasTicketRoom()]).toEqual(['wide', true]);

    resize(1280, 806, 24);

    expect([useTableLayout(), useHasTicketRoom()]).toEqual(['wide', false]);
});

it('tells of the frame when the window passes 1435 px in the same layout', () => {
    resize(1434, 800);

    expect([useTableLayout(), useBoardEdge()]).toEqual(['column', NO_EDGE]);

    const [layout, edge] = stores;
    let told = edge.snapshot();
    let renders = 0;
    // As React does: a new answer is a new render.
    const stop = edge.subscribe(() => {
        if (edge.snapshot() !== told) {
            told = edge.snapshot();
            renders++;
        }
    });

    resize(1435, 800);

    expect(layout.snapshot()).toBe('column');
    expect(told).toBe(FRAME_EDGE);
    expect(renders).toBe(1);

    resize(1500, 800);

    expect(renders).toBe(1);

    stop();
    resize(1434, 800);

    expect(renders).toBe(1);
});

it('has no edge on the server', () => {
    resize(1440, 900);
    useBoardEdge();

    expect(stores[0].serverSnapshot()).toBe(NO_EDGE);
});
