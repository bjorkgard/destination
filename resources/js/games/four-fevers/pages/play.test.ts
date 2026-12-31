import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { buttonsOf, difficulties, linksOf, textOf } from '../rooms.test-helper';
import Play from './play';
import CreateRoom from './rooms/create';

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Head: () => null,
        Link: ({ href, ...props }: { href: { url: string } }) =>
            element('a', { href: href.url, ...props }),
        router: {},
        usePage: () => ({
            url: '/games/four-fevers/play',
            props: { locale: 'en', auth: { user: null } },
        }),
    };
});

const play = () => renderToStaticMarkup(createElement(Play, { difficulties }));
const create = () =>
    renderToStaticMarkup(createElement(CreateRoom, { suggestedName: 'Anna' }));

it.each([
    ['the solo page', play, 'With bots'],
    ['the page for rooms', create, 'With friends'],
])('has both ways to start on %s, with its own marked', (_, page, current) => {
    const nav = /<nav aria-label="Type of game".*?<\/nav>/s.exec(page())![0];

    expect(linksOf(nav)).toEqual([
        ['/games/four-fevers/play', 'With bots'],
        ['/games/four-fevers/rooms', 'With friends'],
    ]);
    expect(
        textOf(/<a [^>]*aria-current="page".*?<\/a>/s.exec(nav)![0]).trim(),
    ).toBe(current);
});

it('still has the choices of a solo match, with the epidemic cards', () => {
    expect(buttonsOf(play())).toEqual([
        '1',
        '2',
        '3',
        'Easy',
        'Normal',
        'Hard',
        'Introductory 4',
        'Standard 5',
        'Heroic 6',
        'Start game',
    ]);
});

it('creates a room under a name, or finds one by its code', () => {
    const html = create();

    expect(html).toMatch(/<input[^>]*name="name"[^>]*value="Anna"/);
    expect(html).toMatch(/<input[^>]*name="code"/);
    expect(buttonsOf(html)).toEqual(['Create room', 'Find room']);
});
