import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import CreateGame from './create';

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    Link: () => null,
    router: {},
    usePage: () => ({ props: { locale: 'en' } }),
}));

it('offers exactly Easy and Normal for each opponent', () => {
    const html = renderToStaticMarkup(createElement(CreateGame));
    const groups = [
        ...html.matchAll(/aria-label="Opponent \d"[^>]*>(.*?)<\/div>/g),
    ].map(([, group]) =>
        [...group.matchAll(/<button.*?<\/button>/g)].map(([button]) =>
            button.replace(/<[^>]+>/g, ''),
        ),
    );

    expect(groups).toEqual([
        ['Easy', 'Normal'],
        ['Easy', 'Normal'],
    ]);
});
