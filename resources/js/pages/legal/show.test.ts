import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { PAGE_HEADING_ID } from '@/components/rooms/page-heading';
import Show from './show';

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    usePage: () => ({ props: { locale: 'en' } }),
    router: { on: () => () => {} },
}));

// A visit must find the heading to focus, and the server's HTML must show as markup, not as text.
it('heads the sheet with the title and lays the content below as HTML', () => {
    const markup = renderToStaticMarkup(
        createElement(Show, {
            title: 'Privacy',
            content: '<h2>Cookies</h2><p>One &amp; only.</p>',
        }),
    );

    expect(markup).toMatch(
        new RegExp(`<h1 id="${PAGE_HEADING_ID}"[^>]*>Privacy</h1>`),
    );
    expect(markup).toContain('<h2>Cookies</h2><p>One &amp; only.</p>');
});
