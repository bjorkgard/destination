import { createElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { lobby } from '@/routes';
import { create } from '@/routes/destination-goteborg/play';
import { create as createRoom } from '@/routes/destination-goteborg/rooms';
import type { GameData } from '@/types/game';
import { TableMenu } from './table-menu';

type Item = { children: ReactNode; onSelect?: () => void };

const { items } = vi.hoisted(() => ({ items: [] as Item[] }));

/** A static render opens no menu, so its rows are drawn in place and kept. */
vi.mock('@/components/ui/dropdown-menu', async () => {
    const { createElement: element } = await import('react');
    const box = ({ children }: { children?: ReactNode }) =>
        element('div', null, children);

    return {
        DropdownMenu: box,
        DropdownMenuContent: box,
        DropdownMenuGroup: box,
        DropdownMenuLabel: box,
        DropdownMenuTrigger: box,
        DropdownMenuItem: (item: Item) => {
            items.push(item);

            return element('div', { role: 'menuitem' }, item.children);
        },
    };
});

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Link: ({
            href,
            children,
        }: {
            href: { url: string };
            children: ReactNode;
        }) => element('a', { href: href.url }, children),
        router: {},
        usePage: () => ({ url: '/here', props: { locale: 'en' } }),
    };
});

const ADDRESS = 'This game stays at its current address.';
const onOpen = vi.fn();

function render({
    isGuide = false,
    ...game
}: Partial<GameData> & { isGuide?: boolean } = {}): string {
    return renderToStaticMarkup(
        createElement(TableMenu, {
            game: { isRoom: true, results: null, ...game } as GameData,
            isGuide,
            onOpen,
        }),
    );
}

const rowsOf = (html: string) =>
    [...html.matchAll(/<div role="menuitem">(.*?)<\/div>/g)].map(([, row]) =>
        row.replaceAll(/<[^>]*>/g, ''),
    );

function press(row: string) {
    const item = items.find(({ children }) =>
        renderToStaticMarkup(children as ReactElement).includes(row),
    );
    item!.onSelect!();
}

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    items.length = 0;
    onOpen.mockClear();
});

it('has the way to leave in a room that is playing', () => {
    const html = render();

    expect(rowsOf(html)).toEqual([
        'Since your last move',
        'How to play',
        'Svenska',
        'Leave game',
    ]);
    expect(html).toContain('Language');
    expect(html).not.toContain(ADDRESS);
});

it('has the lobby and a new game in a room when it is over', () => {
    const html = render({ results: [] });

    expect(rowsOf(html)).toEqual([
        'Since your last move',
        'How to play',
        'Svenska',
        'Lobby',
        'New game',
    ]);
    expect(html).toContain(`href="${lobby.url()}"`);
    expect(html).toContain(`href="${createRoom.url()}"`);
    expect(html).not.toContain(ADDRESS);
});

it('has a new game against bots, and says that this one stays', () => {
    const html = render({ isRoom: false });

    expect(rowsOf(html).at(-1)).toBe('New game');
    expect(rowsOf(html)).not.toContain('Lobby');
    expect(html).toContain(`href="${create.url()}"`);
    expect(html).toContain(ADDRESS);
});

it('has the lobby above the new game against bots when it is over', () => {
    const html = render({ isRoom: false, results: [] });

    expect(rowsOf(html).slice(-2)).toEqual(['Lobby', 'New game']);
    expect(html).toContain(`href="${lobby.url()}"`);
});

it('has only what happened in the guide', () => {
    const html = render({ isRoom: false, isGuide: true });

    expect(rowsOf(html)).toEqual(['Since your last move']);
    expect(html).not.toMatch(/Language|current address/);
});

it('opens the sheets, and has a name', () => {
    expect(render()).toMatch(/<button[^>]*aria-label="Menu"/);

    press('Since your last move');
    press('Leave game');

    expect(onOpen.mock.calls).toEqual([['log'], ['leave']]);
});
