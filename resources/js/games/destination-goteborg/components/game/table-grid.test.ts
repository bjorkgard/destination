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
            orderOf({
                guide: 'guide',
                offer: 'offer',
                slip: 'slip',
                result: 'result',
            }),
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
            'result',
        ]);
    });

    it('cannot be reached under the result', () => {
        const html = (result?: string) =>
            renderToStaticMarkup(
                createElement(TableGrid, {
                    status: 'status',
                    menu: 'menu',
                    seats: 'seats',
                    board: 'board',
                    piles: 'piles',
                    tickets: 'tickets',
                    hand: 'hand',
                    result,
                }),
            );

        expect(html()).not.toContain('inert');
        // The board, the piles and the hand. The menu and the seats lie beside it.
        expect(html('result').match(/ inert=""/g)).toHaveLength(3);
    });

    it('can be pressed beside the result', () => {
        const html = renderToStaticMarkup(
            createElement(TableGrid, {
                status: 'status',
                menu: 'menu',
                seats: 'seats',
                board: 'board',
                piles: 'piles',
                tickets: 'tickets',
                hand: 'hand',
                slip: 'slip',
                result: 'result',
            }),
        );

        expect(html).toMatch(/pointer-events-none[^"]*"[^>]*>result</);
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
