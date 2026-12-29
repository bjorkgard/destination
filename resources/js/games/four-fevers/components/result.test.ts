import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { saved } from '../lib/saved.test-helper';
import type { Table } from '../types';
import { Result } from './result';

vi.mock('@inertiajs/react', async () => {
    const { createElement: create } = await import('react');

    return {
        Link: ({ href, children }: { href: { url: string }; children: [] }) =>
            create('a', { href: href.url }, children),
    };
});

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const result = (of: string | Table) => {
    const table = typeof of === 'string' ? saved(of) : of;

    return renderToStaticMarkup(
        createElement(Result, {
            table,
            events: table.match.events,
            onSeeBoard: () => {},
        }),
    );
};

describe('the result', () => {
    it('says that the team won and who found the last cure', () => {
        const html = result('won');

        expect(html).toContain('The team won');
        expect(html).toContain('All four cures were found, the last by you.');
        expect(html).toContain('data-lamp="result"');
    });

    it('says that the team lost and why', () => {
        const html = result('lost-by-outbreaks');

        expect(html).toContain('The team lost');
        expect(html).toContain('It happened in');
    });

    it('says how many turns the match took', () => {
        const table = saved('won');
        const html = result({
            ...table,
            match: { ...table.match, turns: 23 },
        });

        expect(html).toMatch(/Turns<\/dt><dd[^>]*>23</);
    });

    it('leads to the board and to a new match', () => {
        const html = result('won');

        expect(html).toContain('See the board');
        expect(html).toMatch(/href="\/games\/four-fevers\/play".*Play again/);
    });
});
