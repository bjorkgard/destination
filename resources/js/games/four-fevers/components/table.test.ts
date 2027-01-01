import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { ROLES } from '../lib/roles';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { Actions } from './actions';
import { Table } from './table';
import { Turn } from './turn';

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
    it('leave the left of a large window to the printed board and the hand', () => {
        const [, areas] = markup()
            .replaceAll('&quot;', '"')
            .match(/four-fevers-board:\[grid-template-areas:([^\]]+)\]/)!;

        expect(
            [...areas.matchAll(/"([^"]+)"/g)].map(([, row]) => row.split('_')),
        ).toEqual([
            ['board', 'status'],
            ['board', 'seats'],
            ['board', 'turn'],
            ['board', 'actions'],
            ['hand', 'actions'],
            ['hand', 'tools'],
        ]);
    });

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

describe('the sheet of the turn', () => {
    /** The table with the turn and the list of a saved position. */
    function tableOf(
        name: string,
        slip?: string,
        changes: Partial<Match> = {},
    ): string {
        const table = saved(name, changes);
        const nothing = () => {};

        return markup({
            turn: createElement(Turn, {
                ...table,
                picked: null,
                onPick: nothing,
                onDraw: nothing,
                onTakeBack: nothing,
                onOpenSince: nothing,
            }),
            actions: createElement(Actions, {
                table,
                picked: null,
                onPick: nothing,
            }),
            slip,
        });
    }

    /** Each sheet of paper with all that lies on it. */
    function sheets(html: string): string[] {
        return [...html.matchAll(/<div class="[^"]*\bbg-sheet\s/g)].map(
            ({ index }) => {
                let depth = 0;

                for (const tag of html.slice(index).matchAll(/<(\/?)div\b/g)) {
                    depth += tag[1] === '' ? 1 : -1;

                    if (depth === 0) {
                        return html.slice(index, index + tag.index);
                    }
                }

                throw new Error('A sheet has no end.');
            },
        );
    }

    /** Whether the sheet reaches over the place of the list, where that lies on the table and has rows. */
    const REACHES_OVER_LIST =
        'four-fevers-list:has-data-rows:row-[turn-start/actions-end]';

    it('is the only one, and holds the list under the turn', () => {
        const all = sheets(tableOf('start'));

        expect(all).toHaveLength(1);
        expect(all[0]).toMatch(/data-turn="".*data-rows=""/);
        expect(all[0]).toContain(REACHES_OVER_LIST);
    });

    it.each(ROLES)('is as high as the rows of the %s', (role) => {
        const { match } = saved('start');
        const html = tableOf('start', undefined, {
            seats: match.seats.map((seat, index) =>
                index === match.seat ? { ...seat, role } : seat,
            ),
        });
        const [, usual] = / \[--list:(\d)\]/.exec(html)!;
        const [, withRole] = / has-data-\[row=role\]:\[--list:(\d)\]/.exec(
            html,
        )!;

        expect(html.match(/data-row=/g)).toHaveLength(
            Number(html.includes('data-row="role"') ? withRole : usual),
        );
    });

    it.each([
        ['there is nothing to do', 'turn-of-bot', undefined],
        ['a slip lies there', 'start', 'slip'],
    ])('holds only the turn when %s', (_, name, slip) => {
        const all = sheets(tableOf(name, slip));

        expect(all).toHaveLength(1);
        expect(all[0]).toContain('data-turn=""');
        expect(all[0]).not.toContain('data-rows=""');
    });
});
