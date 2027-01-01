import { readFileSync } from 'node:fs';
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

describe('the slip with offered trips as rows', () => {
    const paddings = (props: Partial<Parameters<typeof TableGrid>[0]>) =>
        renderToStaticMarkup(
            createElement(TableGrid, {
                status: 'status',
                menu: 'menu',
                seats: 'seats',
                board: 'board',
                piles: 'piles',
                tickets: 'tickets',
                hand: 'hand',
                slip: 'slip',
                ...props,
            }),
        )
            .replaceAll('&lt;', '<')
            .match(/[^\s"]*scroll-pb-[^\s"]*/g);

    it('keeps what gets the focus clear of the button, and of the text beside it', () => {
        expect(paddings({ hasTripRows: true })).toEqual([
            'table-wide:*:scroll-pb-[max(7rem,32rem-400px)]',
            'table-board:*:scroll-pb-28',
            'table-column:[@media(height<45rem)]:*:scroll-pb-16',
        ]);
    });

    it('needs room only for the button in the windows of `column` where the text scrolls too', () => {
        const limit = /table-column:\[@media\(height<[\d.]+rem\)\]/;
        const slip = readFileSync(
            new URL('./slip.tsx', import.meta.url),
            'utf8',
        );

        expect(paddings({ hasTripRows: true })!.join(' ')).toContain(
            limit.exec(slip)![0],
        );
    });

    it('needs room only for the button where it is tight', () => {
        expect(paddings({ hasTripRows: true, isSlipTight: true })).toEqual([
            '*:scroll-pb-16',
        ]);
    });

    it('scrolls as usual without rows', () => {
        expect(paddings({})).toBeNull();
    });
});
