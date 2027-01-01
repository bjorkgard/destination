import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import Front from './front';

// Its head and its address need the whole of Inertia.
vi.mock('@/components/rooms/card-page', () => ({
    CardPage: ({ children }: { children: ReactNode }) => children,
}));

it('leads to a new match, the rules and back to the lobby', () => {
    const html = renderToStaticMarkup(
        createElement(Front, {
            description: 'About it.',
            gameVersion: '1.0.0',
        }),
    );
    const links = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)];

    expect(
        links.map(([, href, text]) => [href, text.replace(/<[^>]+>/g, '')]),
    ).toEqual(
        expect.arrayContaining([
            ['/games/four-fevers/play', 'Play'],
            ['/games/four-fevers/how-to-play', 'How to play'],
            ['/lobby', 'Back'],
        ]),
    );
});
