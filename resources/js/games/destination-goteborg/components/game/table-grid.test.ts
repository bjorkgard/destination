import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import { TableGrid } from './table-grid';

/** The texts on the table in the order that Tab reaches them. */
function orderOf(props: Partial<Parameters<typeof TableGrid>[0]>): string[] {
    const html = renderToStaticMarkup(
        createElement(TableGrid, {
            status: 'status',
            menu: 'menu',
            seats: 'seats',
            board: 'board',
            piles: 'piles',
            tickets: 'tickets',
            hand: 'hand',
            ...props,
        }),
    );

    return html
        .replaceAll(/<[^>]*>/g, ' ')
        .trim()
        .split(/\s+/);
}

describe('the places on the table', () => {
    it('come in the order of the keyboard', () => {
        expect(
            orderOf({ guide: 'guide', offer: 'offer', slip: 'slip' }),
        ).toEqual([
            'status',
            'menu',
            'seats',
            'guide',
            'board',
            'piles',
            'offer',
            'tickets',
            'hand',
            'slip',
        ]);
    });

    it('leave out what does not lie there now', () => {
        expect(orderOf({})).toEqual([
            'status',
            'menu',
            'seats',
            'board',
            'piles',
            'tickets',
            'hand',
        ]);
    });
});
