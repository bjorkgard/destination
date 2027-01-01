import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { FRAME_EDGE, NO_EDGE, STRIP_EDGE } from './board-view';
import type { Edge } from './board-view';
import {
    edgeOf,
    hasRoutesOnBoard,
    hasTicketRoom,
    isFullLayout,
    isSmallLayout,
    isWideLayout,
    needsTripRows,
    tableLayout,
} from './table-layout';
import type { TableLayout } from './table-layout';

/** A browser with this window and text size. */
const browser =
    (width: number, height: number, text = 16) =>
    (side: 'width' | 'height', pixels: number, rem = 0): boolean =>
        ({ width, height })[side] >= pixels + rem * text;

describe('the layout of the table', () => {
    it.each<[number, number, TableLayout]>([
        [1359, 814, 'board'],
        [1358, 814, 'column'],
        [1359, 813, 'column'],
        [2560, 1440, 'board'],
        [1435, 813, 'column'],
        [1434, 813, 'column'],
        [1024, 900, 'column'],
        [1023, 900, 'tablet'],
        [1024, 720, 'column'],
        [1023, 720, 'tablet-low'],
        [1024, 719, 'wide'],
        [1920, 719, 'wide'],
        [1024, 662, 'wide'],
        [1024, 661, 'wide-low'],
        [1024, 560, 'wide-low'],
        [1024, 559, 'side'],
        [640, 834, 'tablet'],
        [640, 833, 'tablet-low'],
        [640, 560, 'tablet-low'],
        [640, 559, 'side'],
        [639, 834, 'phone'],
        [639, 560, 'phone'],
        [560, 560, 'phone'],
        [560, 559, 'side'],
        [559, 559, 'phone'],
    ])('at %i x %i is %s', (width, height, layout) => {
        expect(tableLayout(browser(width, height))).toBe(layout);
    });

    // 22.5rem, 10.75rem and 30rem are 450, 215 and 600 px then.
    it.each<[number, number, TableLayout]>([
        [1449, 857, 'board'],
        [1448, 857, 'column'],
        [1449, 856, 'column'],
        [1024, 840, 'column'],
        [1023, 840, 'tablet'],
        [1024, 839, 'wide'],
        [1366, 768, 'wide'],
        [1280, 763, 'wide'],
    ])('at %i x %i with text of 125%% is %s', (width, height, layout) => {
        expect(tableLayout(browser(width, height, 20))).toBe(layout);
    });

    // 22.5rem, 10.75rem and 30rem are 540, 258 and 720 px then.
    it.each<[number, number, TableLayout]>([
        [1539, 900, 'board'],
        [1538, 900, 'wide'],
        [1539, 899, 'wide'],
        [1538, 960, 'column'],
        [1024, 960, 'column'],
        [1023, 960, 'tablet'],
        [1024, 959, 'wide'],
        [1435, 959, 'wide'],
        [1280, 806, 'wide'],
        [1024, 662, 'wide'],
        [1024, 661, 'wide-low'],
    ])('at %i x %i with text of 150%% is %s', (width, height, layout) => {
        expect(tableLayout(browser(width, height, 24))).toBe(layout);
    });

    it('has the limits of the table-* variants in app.css', () => {
        const css = readFileSync(
            new URL('../../../../css/app.css', import.meta.url),
            'utf8',
        );
        const variants = [
            ...css.matchAll(/@custom-variant (table-\S+) \(@media (.+)\);/g),
        ].map(([, name, query]) => ({ name, query }));
        const variantOf: Record<TableLayout, string[]> = {
            board: ['table-wide', 'table-board'],
            column: ['table-wide', 'table-column'],
            wide: ['table-wide'],
            'wide-low': ['table-wide'],
            tablet: ['table-tablet'],
            'tablet-low': ['table-tablet-low'],
            side: ['table-side'],
            phone: [],
        };

        expect(variants).toHaveLength(6);

        for (const text of [16, 20, 24]) {
            // On both sides of every limit, and of the one that only the script has.
            const lengths = variants
                .flatMap(({ query }) => [...query.matchAll(LENGTH)])
                .map(([, pixels, rem]) => inPixels(text, pixels, rem))
                .concat(662)
                .flatMap((limit) => [limit - 1, limit]);

            for (const width of lengths) {
                for (const height of lengths) {
                    expect(
                        variants
                            .filter(({ query }) =>
                                matches(query, { width, height }, text),
                            )
                            .map(({ name }) => name),
                        `${width} x ${height} with text of ${text} px`,
                    ).toEqual(
                        variantOf[tableLayout(browser(width, height, text))],
                    );
                }
            }
        }
    });
});

/** Reads "834px" and "calc(642px + 10.75rem)". */
const LENGTH = /(\d+)px(?: \+ ([\d.]+)rem)?/g;

function inPixels(text: number, pixels: string, rem = '0'): number {
    return Number(pixels) + Number(rem) * text;
}

/** Whether a window has a media query of conditions with "and", some of them pairs with "or" in brackets. */
function matches(
    query: string,
    size: { width: number; height: number },
    text: number,
): boolean {
    return query
        .replaceAll(LENGTH, (_, pixels, rem) =>
            String(inPixels(text, pixels, rem)),
        )
        .replaceAll(/calc\(([\d.]+)\)/g, '$1')
        .replaceAll(
            /\((?:([\d.]+) <= )?(width|height)(?: (>=|<) ([\d.]+))?\)/g,
            (_, from, side: 'width' | 'height', sign, to) =>
                String(
                    size[side] >= Number(from ?? 0) &&
                        (sign === undefined ||
                            size[side] >= Number(to) === (sign === '>=')),
                ),
        )
        .split(' and ')
        .every((part) => part.includes('true'));
}

describe('offered trips', () => {
    it.each<[TableLayout, boolean, boolean]>([
        // The slip lies below the tickets.
        ['wide', false, true],
        // The slip lies on the board.
        ['tablet', false, false],
        ['wide-low', true, true],
        ['tablet-low', true, true],
        ['side', true, true],
        ['phone', true, true],
    ])('in %s are rows: %s, and with a message: %s', (layout, alone, both) => {
        expect(needsTripRows(layout, false, true)).toBe(alone);
        expect(needsTripRows(layout, true, true)).toBe(both);
        // In the others the height of the window does not count.
        expect(needsTripRows(layout, false, false)).toBe(
            alone || layout === 'wide',
        );
    });

    it.each([
        [960, 16, false],
        [959, 16, true],
        [1440, 24, false],
        [1439, 24, true],
        [960, 24, true],
    ])(
        'with the cards on the board in a window %i px high and text of %i px are rows: %s',
        (height, text, isRows) => {
            const hasRoom = hasTicketRoom('board', browser(2560, height, text));

            expect(needsTripRows('board', false, hasRoom)).toBe(isRows);
            expect(needsTripRows('board', true, hasRoom)).toBe(true);
        },
    );
});

describe('offered trips under the seats of a low window', () => {
    // Large text makes three tickets too high, but no window of this layout does so with the usual text.
    it.each([
        [720, 16, false],
        [1080, 24, false],
        [1079, 24, true],
    ])(
        '%i px high, with text of %i px, are rows: %s',
        (height, text, isRows) => {
            const hasRoom = hasTicketRoom(
                'column',
                browser(1440, height, text),
            );

            expect(needsTripRows('column', false, hasRoom)).toBe(isRows);
            expect(needsTripRows('column', true, hasRoom)).toBe(true);
        },
    );
});

describe('offered trips under the status line of a wide window', () => {
    // With the usual text every window of `wide` has room. With 125% and 150% the limit is above the highest one.
    it.each([
        [662, 16, false],
        [661, 16, true],
        [902, 20, false],
        [901, 20, true],
        [1142, 24, false],
        [1141, 24, true],
    ])(
        '%i px high, with text of %i px, are rows: %s',
        (height, text, isRows) => {
            const hasRoom = hasTicketRoom('wide', browser(1024, height, text));

            expect(needsTripRows('wide', false, hasRoom)).toBe(isRows);
            expect(needsTripRows('wide', true, hasRoom)).toBe(true);
        },
    );

    // The height that three tickets, the slip, the seats and the hand take, measured at 1024 px, where the seats take most rows.
    it.each([
        [16, 632],
        [17, 680],
        [18, 797],
        [19, 853],
        [20, 887],
        [22, 1030],
        [24, 1158],
    ])(
        'never lie as tickets under the slip with text of %i px, where they need %i px',
        (text, needed) => {
            for (let height = 560; height < needed; height++) {
                const isAtLeast = browser(1024, height, text);

                if (tableLayout(isAtLeast) === 'wide') {
                    expect(hasTicketRoom('wide', isAtLeast), `${height}`).toBe(
                        false,
                    );
                }
            }
        },
    );
});

describe('the slip with offered trips in the lowest wide windows', () => {
    // The trips are always rows there. With the usual text no window is without room, and with larger text all are.
    it.each([
        [560, 16, true],
        [559, 16, false],
        [661, 16, true],
        [968, 20, true],
        [967, 20, false],
        [661, 20, false],
        [1376, 24, true],
        [1375, 24, false],
        [661, 24, false],
    ])(
        '%i px high, with text of %i px, has room for its text: %s',
        (height, text, hasRoom) => {
            const isAtLeast = browser(1024, height, text);

            expect(hasTicketRoom('wide-low', isAtLeast)).toBe(hasRoom);
            expect(needsTripRows('wide-low', false, hasRoom)).toBe(true);
        },
    );

    // Measured at 1024 px wide with a message: the page scrolls in every window from 17 px text.
    it.each([17, 18, 19, 20, 22, 24])(
        'has no room in any of them with text of %i px',
        (text) => {
            for (let height = 560; height < 662; height++) {
                const isAtLeast = browser(1024, height, text);

                expect(tableLayout(isAtLeast)).toBe('wide-low');
                expect(hasTicketRoom('wide-low', isAtLeast), `${height}`).toBe(
                    false,
                );
            }
        },
    );
});

describe('the slip with offered trips', () => {
    it('scrolls its text in the windows of `column` where the trips are rows', () => {
        const slip = readFileSync(
            new URL('../components/game/slip.tsx', import.meta.url),
            'utf8',
        );
        const limits = [
            ...slip.matchAll(/table-column:\[@media\(height<([\d.]+)rem\)\]/g),
        ].map(([, rem]) => Number(rem));

        expect(new Set(limits).size).toBe(1);

        const height = limits[0] * 16;

        expect(hasTicketRoom('column', browser(1440, height))).toBe(true);
        expect(hasTicketRoom('column', browser(1440, height - 1))).toBe(false);
    });
});

describe('"Routes"', () => {
    it.each<[TableLayout, boolean, boolean]>([
        ['board', false, true],
        ['column', false, false],
        ['wide', false, false],
        ['wide-low', true, true],
        ['tablet', true, true],
        ['tablet-low', true, true],
        ['side', true, true],
        ['phone', true, true],
    ])(
        'in %s is on the board: %s, and with the guide or offered trips: %s',
        (layout, alone, both) => {
            expect(hasRoutesOnBoard(layout, false)).toBe(alone);
            expect(hasRoutesOnBoard(layout, true)).toBe(both);
        },
    );
});

describe('the layouts that go together', () => {
    it.each<[string, (layout: TableLayout) => boolean, TableLayout[]]>([
        ['wide', isWideLayout, ['board', 'column', 'wide', 'wide-low']],
        ['full', isFullLayout, ['column', 'wide', 'tablet']],
        ['small', isSmallLayout, ['tablet-low', 'side', 'phone']],
    ])('are %s', (_, isInGroup, layouts) => {
        const all: TableLayout[] = [
            'board',
            'column',
            'wide',
            'wide-low',
            'tablet',
            'tablet-low',
            'side',
            'phone',
        ];

        expect(all.filter(isInGroup)).toEqual(layouts);
    });
});

describe('the edge of the board', () => {
    it.each<[TableLayout, Edge, Edge]>([
        ['board', STRIP_EDGE, STRIP_EDGE],
        ['column', NO_EDGE, FRAME_EDGE],
        ['wide', NO_EDGE, FRAME_EDGE],
        ['wide-low', NO_EDGE, FRAME_EDGE],
        ['tablet', NO_EDGE, NO_EDGE],
        ['tablet-low', NO_EDGE, NO_EDGE],
        ['side', NO_EDGE, NO_EDGE],
        ['phone', NO_EDGE, NO_EDGE],
    ])('in %s is %o at 1434 px and %o at 1435', (layout, below, from) => {
        const edgeAt = (width: number) =>
            edgeOf(
                layout,
                (side, pixels) => side === 'height' || width >= pixels,
            );

        // The same object each time, so that a part is not drawn again for nothing.
        expect(edgeAt(1434)).toBe(below);
        expect(edgeAt(1435)).toBe(from);
    });
});
