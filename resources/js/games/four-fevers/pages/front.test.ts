import { createElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { focusPageHeading } from '@/components/rooms/page-heading';
import { SheetField } from '@/components/table/sheet-field';
import { draw, leave } from '../fakes.test-helper';
import { findAll, linksOf, textOf } from '../rooms.test-helper';
import Front from './front';

const { visits, focus, arrivals } = vi.hoisted(() => ({
    visits: [] as { url: string; options: Record<string, any> }[],
    focus: vi.fn(),
    arrivals: [] as (() => void)[],
}));

vi.mock('@/hooks/use-arrival', () => ({
    useArrival: (handleArrival: () => void) => arrivals.push(handleArrival),
}));

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    ...(await import('../fakes.test-helper')).hooks,
}));

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Head: () => null,
        usePage: () => ({
            url: '/games/four-fevers',
            props: { name: 'Game Room', locale: 'en', auth: { user: null } },
        }),
        Link: ({
            href,
            prefetch: _prefetch,
            ...props
        }: {
            href: { url: string };
            prefetch?: boolean;
        }) => element('a', { href: href.url, ...props }),
        router: {
            on: () => () => {},
            visit: (
                { url }: { url: string },
                options: Record<string, unknown>,
            ) => visits.push({ url, options }),
        },
    };
});

beforeEach(() => {
    vi.stubGlobal('document', {
        getElementById: (id: string) => (id === 'room-code' ? { focus } : null),
    });
    // The bar listens there.
    vi.stubGlobal('window', {
        addEventListener: () => {},
        removeEventListener: () => {},
    });
});

afterEach(() => {
    leave();
    visits.length = 0;
    arrivals.length = 0;
    focus.mockReset();
    vi.unstubAllGlobals();
});

const addresses = (name: string, widths: number[]) =>
    Object.fromEntries(widths.map((width) => [width, `/${name}-${width}`]));

const page = createElement(Front, {
    pictures: {
        wide: {
            avif: addresses('wide.avif', [1280, 2560]),
            webp: addresses('wide.webp', [1280, 2560]),
        },
        tall: {
            avif: addresses('tall.avif', [720, 1080]),
            webp: addresses('tall.webp', [720, 1080]),
        },
    },
    description: 'About it.',
    minPlayers: 2,
    maxPlayers: 4,
    gameVersion: '1.2.3',
});

it('presents the game', () => {
    const html = renderToStaticMarkup(page);

    expect(
        [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map(([, h1]) => h1),
    ).toEqual(['Four Fevers']);

    for (const text of [
        'About it.',
        '2–4 players. No account needed.',
        'Four Fevers 1.2.3',
    ]) {
        expect(textOf(html)).toContain(text);
    }
});

it('takes the focus to its heading after a visit', () => {
    renderToStaticMarkup(page);

    expect(arrivals).toEqual([focusPageHeading]);
});

it('leads to the bots, to a room, to the rules and back to the lobby', () => {
    expect(linksOf(renderToStaticMarkup(page))).toEqual(
        expect.arrayContaining([
            ['#main', 'Skip to content'],
            ['/lobby', 'Lobby'],
            ['/games/four-fevers/play', 'Play with bots'],
            ['/games/four-fevers/rooms', 'Create a room'],
            ['/games/four-fevers/how-to-play', 'How to play'],
            ['/privacy', 'Privacy notice'],
        ]),
    );
});

it('shows the tall picture in upright windows and the wide one in all others, unseen by a screen reader', () => {
    const html = renderToStaticMarkup(page);
    const picture = /<picture.*<\/picture>/s.exec(html)![0];

    expect(html).toMatch(/<div aria-hidden="true"[^>]*><picture/);

    expect(
        [...picture.matchAll(/<source[^>]*>/g)].map(([source]) => [
            /media="([^"]+)"/.exec(source)?.[1],
            /type="([^"]+)"/.exec(source)?.[1],
            /srcSet="([^"]+)"/i.exec(source)?.[1],
        ]),
    ).toEqual([
        [
            '(orientation: portrait)',
            'image/avif',
            '/tall.avif-720 720w, /tall.avif-1080 1080w',
        ],
        [
            '(orientation: portrait)',
            'image/webp',
            '/tall.webp-720 720w, /tall.webp-1080 1080w',
        ],
        [
            undefined,
            'image/avif',
            '/wide.avif-1280 1280w, /wide.avif-2560 2560w',
        ],
        [
            undefined,
            'image/webp',
            '/wide.webp-1280 1280w, /wide.webp-2560 2560w',
        ],
    ]);
    expect(picture).toMatch(/<img[^>]*alt=""/);
});

/** The sheet for the room code, which the page draws in a place of its own. */
function roomCode() {
    const [found] = findAll(
        Front(page.props),
        ({ type }) => typeof type === 'function' && type.name === 'RoomCode',
    );
    expect(found, 'The page draws no component named RoomCode.').toBeDefined();
    const sheet = found.type as () => ReactElement<Record<string, any>>;
    leave();

    const render = () => draw(() => sheet());
    const find = (wanted: string) => {
        const drawn = render();
        const inField = findAll(
            drawn,
            ({ type }) => type === SheetField,
        ).flatMap(({ props }) => props.children({}));

        return findAll(
            [drawn, inField],
            ({ type, props }) => type === wanted || props.role === wanted,
        );
    };

    return {
        /** Types a code and presses Enter in the field. */
        submit(code: string) {
            find('input')[0].props.onChange({ target: { value: code } });
            find('form')[0].props.onSubmit({ preventDefault: () => {} });
        },
        alerts: () => find('alert'),
        html: () => renderToStaticMarkup(render()),
    };
}

it('says at the field why a code cannot be right, aloud each time, and sends nothing', () => {
    const sheet = roomCode();
    expect(sheet.html()).not.toContain('role="alert"');

    sheet.submit('K7M2');
    const html = sheet.html();
    const input = /<input[^>]*>/.exec(html)![0];
    const error = /<p[^>]*role="alert"[^>]*>.*?<\/p>/s.exec(html)![0];
    const [first] = sheet.alerts();

    expect(textOf(error)).toContain('A room code has 6 characters.');
    expect(input).toContain('aria-invalid="true"');
    expect(input).toContain(
        'aria-describedby="room-code-help room-code-error"',
    );
    expect(error).toContain('id="room-code-error"');
    expect(html).toContain('id="room-code-help"');

    // The focus is in the field already, so only a new alert is read out.
    sheet.submit('K7M2P');
    expect(sheet.alerts()).toHaveLength(1);
    expect(sheet.alerts()[0].key).not.toBe(first.key);

    expect(focus).toHaveBeenCalledTimes(2);
    expect(visits).toEqual([]);
});

it('visits the room of a code, also in small letters, and keeps the code when that fails', () => {
    const sheet = roomCode();

    sheet.submit(' k7m-2 px ');
    expect(visits.map(({ url }) => url)).toEqual([
        '/games/four-fevers/rooms/K7M2PX',
    ]);
    expect(textOf(sheet.html())).toContain('Looking…');

    visits[0].options.onNetworkError();
    visits[0].options.onFinish({ cancelled: false });

    expect(textOf(sheet.html())).toContain('No connection. Try again.');
    expect(sheet.html()).toContain('value=" k7m-2 px "');

    sheet.submit('K7M2');
    expect(textOf(sheet.html())).not.toContain('No connection. Try again.');
});
