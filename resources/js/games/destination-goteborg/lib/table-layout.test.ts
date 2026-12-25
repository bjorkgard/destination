import { describe, expect, it } from 'vite-plus/test';
import { tableLayout } from './table-layout';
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
});
