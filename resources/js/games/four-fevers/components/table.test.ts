import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { Table } from './table';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function markup(props: Partial<Parameters<typeof Table>[0]> = {}): string {
    return renderToStaticMarkup(
        createElement(Table, {
            status: 'status',
            seats: 'seats',
            board: 'board',
            world: 'world',
            turn: 'turn',
            actions: 'actions',
            hand: 'hand',
            tools: 'tools',
            ...props,
        }),
    );
}

/** The parts in the order that Tab reaches them. */
function orderOf(html: string): string[] {
    return html
        .replaceAll(/<[^>]*>/g, ' ')
        .trim()
        .split(/\s+/);
}

describe('the parts of the table', () => {
    it('come in the order of the keyboard', () => {
        expect(orderOf(markup())).toEqual([
            'status',
            'seats',
            'board',
            'world',
            'turn',
            'actions',
            'hand',
            'tools',
        ]);
    });

    it('have the slip between the hand and the tools, in place of the actions', () => {
        expect(orderOf(markup({ slip: 'slip' }))).toEqual([
            'status',
            'seats',
            'board',
            'world',
            'turn',
            'hand',
            'slip',
            'tools',
        ]);
    });
});
