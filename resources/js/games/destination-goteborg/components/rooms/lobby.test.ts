import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { Lobby } from './lobby';

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    Link: () => null,
    router: {},
    usePage: () => ({ props: { locale: 'en' } }),
}));

vi.mock('@/hooks/use-updates', () => ({
    useUpdates: () => ({ isLost: false, isAsking: false, askNow: () => {} }),
}));

it('gives the host exactly the buttons for an easy and a normal bot', () => {
    const html = renderToStaticMarkup(
        createElement(Lobby, {
            code: 'ABCD',
            room: {
                id: 'r',
                channel: 'c',
                version: 1,
                seats: [
                    {
                        id: 1,
                        name: 'Anna',
                        botLevel: null,
                        isHost: true,
                        isYou: true,
                    },
                ],
            },
            seatLimits: { min: 2, max: 5 },
            onLeave: () => {},
        }),
    );
    const buttons = [...html.matchAll(/<button.*?<\/button>/g)].map(
        ([button]) => button.replace(/<[^>]+>/g, ''),
    );

    expect(buttons.filter((text) => /bot/i.test(text))).toEqual([
        'Add easy bot',
        'Add normal bot',
    ]);
});
