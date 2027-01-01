import { toast } from 'sonner';
import { beforeAll, beforeEach, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap } from '@/types/game';
import type { TableLayout } from '../../lib/table-layout';
import { tellCompletedTrips } from './trips-toast';

vi.mock('sonner', () => ({ toast: vi.fn() }));

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);
beforeEach(() => vi.mocked(toast).mockClear());

const map = {
    trips: [{ id: 't1', from: 'a', to: 'b', points: 10 }],
} as unknown as GameMap;

/** The board lies 8 px from the left and 60 px from the top, as on a phone on its side. */
const page = {
    querySelector: (selector: string) =>
        selector === '[data-board]' && {
            getBoundingClientRect: () => ({ left: 8, top: 60, width: 372 }),
        },
} as unknown as Element;

function options(layout: TableLayout, results: [] | null = null) {
    const game = {
        completedTripIds: ['t1'],
        results,
        view: { trips: ['t1'] },
    } as unknown as GameData;

    tellCompletedTrips(page, game, map, ['t1'], layout);

    const [text, given] = vi.mocked(toast).mock.lastCall!;

    expect(text).toContain('Trip A completed. 10 points');

    return given!;
}

it.each(['wide', 'side', 'phone'] as const)(
    'never takes a press in the layout %s',
    (layout) => {
        expect(options(layout).style).toMatchObject({ pointerEvents: 'none' });
    },
);

it.each(['board', 'column', 'wide'] as const)(
    'lies in the corner of the piles in the layout %s',
    (layout) => {
        expect(options(layout).style).not.toHaveProperty('position');
    },
);

it('lies over the board, under its buttons, where it is not', () => {
    expect(options('side').style).toMatchObject({
        position: 'fixed',
        top: 'min(60px + 3.75rem, 100dvh - 150px)',
        left: 16,
        width: 356,
    });
});

it.each(['wide', 'side'] as const)(
    'lies at the bottom with the result, whose first place is above it, in the layout %s',
    (layout) => {
        const { style } = options(layout, []);

        expect(style).toMatchObject({ position: 'fixed', bottom: 8 });
        expect(style).not.toHaveProperty('top');
    },
);
