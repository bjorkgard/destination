import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import {
    isFullLayout,
    isSmallLayout,
    isWideLayout,
    needsTripRows,
    tableLayout,
} from './table-layout';
import type { TableLayout } from './table-layout';

describe('the layout of the table', () => {
    it.each<[number, number, TableLayout]>([
        [1024, 900, 'wide'],
        [1023, 900, 'tablet'],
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
        const size = { width, height };

        expect(tableLayout((side, pixels) => size[side] >= pixels)).toBe(
            layout,
        );
    });

    it('has the limits of the table-* variants in app.css', () => {
        const css = readFileSync(
            new URL('../../../../css/app.css', import.meta.url),
            'utf8',
        );
        const variants = [
            ...css.matchAll(/@custom-variant (table-\S+) \(@media (.+)\);/g),
        ].map(([, name, query]) => ({ name, limits: limitsOf(query) }));
        const variantOf: Record<TableLayout, string[]> = {
            wide: ['table-wide'],
            'wide-low': ['table-wide'],
            tablet: ['table-tablet'],
            'tablet-low': ['table-tablet-low'],
            side: ['table-side'],
            phone: [],
        };
        const pixels = variants.flatMap(({ limits }) =>
            limits.flatMap(({ least, below }) => [least, below]),
        );
        // On both sides of every limit, and of those that only the script has.
        const lengths = [...pixels, 560, 640, 662, 834, 1024]
            .filter((limit) => limit > 0 && limit < Infinity)
            .flatMap((limit) => [limit - 1, limit]);

        expect(variants).toHaveLength(4);

        for (const width of lengths) {
            for (const height of lengths) {
                const size = { width, height };
                const layout = tableLayout(
                    (side, least) => size[side] >= least,
                );

                expect(
                    variants
                        .filter(({ limits }) =>
                            limits.every(
                                ({ side, least, below }) =>
                                    size[side] >= least && size[side] < below,
                            ),
                        )
                        .map(({ name }) => name),
                    `${width} x ${height}`,
                ).toEqual(variantOf[layout]);
            }
        }
    });
});

/** Reads "(640px <= width < 1024px) and (height >= 834px)". */
function limitsOf(query: string) {
    return query.split(' and ').map((part) => {
        const [, from, side, sign, to] =
            /^\((?:(\d+)px <= )?(width|height)(?: (>=|<) (\d+)px)?\)$/.exec(
                part,
            )!;

        return {
            side: side as 'width' | 'height',
            least: Number(from ?? (sign === '>=' ? to : 0)),
            below: sign === '<' ? Number(to) : Infinity,
        };
    });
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
        expect(needsTripRows(layout, false)).toBe(alone);
        expect(needsTripRows(layout, true)).toBe(both);
    });
});

describe('the layouts that go together', () => {
    it.each<[string, (layout: TableLayout) => boolean, TableLayout[]]>([
        ['wide', isWideLayout, ['wide', 'wide-low']],
        ['full', isFullLayout, ['wide', 'tablet']],
        ['small', isSmallLayout, ['tablet-low', 'side', 'phone']],
    ])('are %s', (_, isInGroup, layouts) => {
        const all: TableLayout[] = [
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
