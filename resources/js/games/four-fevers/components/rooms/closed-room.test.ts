import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { buttonsOf, linksOf, textOf } from '../../rooms.test-helper';
import { ClosedRoom } from './closed-room';

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Head: () => null,
        Link: ({ href, ...props }: { href: { url: string } }) =>
            element('a', { href: href.url, ...props }),
        router: {},
        usePage: () => ({ props: { locale: 'en' } }),
    };
});

it.each([
    [
        'full',
        'This room is full All places are taken. Ask the host to make room, then try again.',
        ['Try again'],
    ],
    ['started', 'This game has started You can no longer join it.', []],
    [
        'expired',
        'This room has closed Rooms close after 2 hours without activity. Ask for a new link, or create a room.',
        [],
    ],
    [
        'unknown',
        'No room with this code Check the code and try again.',
        ['Find room'],
    ],
    ['limited', 'Too many tries Wait a minute and try again.', ['Try again']],
] as const)(
    'says why nobody can join a room that is %s, and what to do',
    (status, text, buttons) => {
        const html = renderToStaticMarkup(
            createElement(ClosedRoom, { code: 'K7M2PX', status }),
        );

        expect(textOf(html)).toContain(text);
        expect(buttonsOf(html)).toEqual(buttons);
        expect(linksOf(html)).toContainEqual([
            '/games/four-fevers/rooms',
            'New game',
        ]);
        // The code that was wrong is there to be put right.
        expect(html.includes('value="K7M2PX"')).toBe(status === 'unknown');
    },
);
