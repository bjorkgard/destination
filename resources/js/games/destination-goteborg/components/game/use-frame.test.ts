import { afterEach, expect, it, vi } from 'vite-plus/test';
import { FRAME } from '../../lib/board-view';

// A static render only takes the server's answer, so here the window is asked.
vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    useSyncExternalStore: (_: unknown, snapshot: () => number) => snapshot(),
}));

afterEach(() => vi.unstubAllGlobals());

/** The frame in a window of this size. The query is read when the module loads. */
async function frameIn(width: number, height: number): Promise<number> {
    vi.stubGlobal('window', {
        matchMedia: (query: string) => ({
            matches: [...query.matchAll(/min-(width|height): (\d+)px/g)].every(
                ([, side, limit]) =>
                    (side === 'width' ? width : height) >= Number(limit),
            ),
        }),
    });
    vi.resetModules();

    const { useFrame } = await import('./use-frame');

    return useFrame();
}

it.each([
    [1435, 560, FRAME],
    [1434, 560, 0],
    [1435, 559, 0],
])(
    'in a window of %i by %i the frame is %i wide',
    async (width, height, frame) => {
        expect(await frameIn(width, height)).toBe(frame);
    },
);
