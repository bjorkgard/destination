import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import Front from './front';

const { useCity, useFindRoom } = vi.hoisted(() => ({
    useCity: vi.fn(),
    useFindRoom: vi.fn(),
}));

vi.mock('@/hooks/use-city', () => ({ useCity }));

// The real hook, unless a test says what state the form is in.
vi.mock(
    '@/games/destination-goteborg/components/rooms/use-find-room',
    async (importOriginal) => {
        const actual =
            await importOriginal<
                typeof import('../components/rooms/use-find-room')
            >();
        useFindRoom.mockImplementation(actual.useFindRoom);

        return { ...actual, useFindRoom };
    },
);

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Head: () => null,
        usePage: () => ({
            url: '/games/destination-goteborg',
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
        router: { on: () => () => {} },
    };
});

beforeEach(() => {
    useCity.mockReset().mockReturnValue({
        container: { current: null },
        state: 'running',
        isPaused: false,
        isLive: false,
        togglePause: () => {},
    });
});

function front(props: Partial<Parameters<typeof Front>[0]> = {}): string {
    return renderToStaticMarkup(
        createElement(Front, {
            lightPhase: 'day',
            still: null,
            top: null,
            description: 'Claim lines across the city.',
            minPlayers: 1,
            maxPlayers: 5,
            gameVersion: '1.2.3',
            ...props,
        }),
    );
}

it('draws one bare main with the marks that map:stills waits for, and only the scene in it', () => {
    const markup = front({ still: 'night' });

    expect(markup).toMatch(/^<main[^>]*>.*<\/main>$/);
    expect(markup.match(/<main[^>]*>/g)).toEqual([
        expect.stringMatching(/data-city="running".*data-still="night"/),
    ]);
    // The scene is only boxes: no still over the city, no text and nothing to press.
    expect(markup.replace(/<\/?(main|div)[^>]*>/g, '')).toBe('');
});

it('asks for the city frozen in the light, straight down on the box', () => {
    front({ still: 'dusk', top: [11.5, 57.6, 12.25, 57.8] });

    expect(useCity).toHaveBeenCalledWith('dusk', [11.5, 57.6, 12.25, 57.8]);
});

/** The text of the markup, without its tags. */
function textOf(markup: string): string {
    return markup.replace(/<[^>]*>/g, '');
}

/** Where the link with this text leads. */
function addressOf(markup: string, text: string): string | undefined {
    return [...markup.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)].find(
        ([, , label]) => textOf(label) === text,
    )?.[1];
}

it('presents the game over the moving city, without the mark of a still', () => {
    const markup = front();

    expect(useCity).toHaveBeenCalledWith(undefined, undefined);
    expect(markup.match(/<main[^>]*>/g)).toEqual([
        expect.stringContaining('data-city="running"'),
    ]);
    expect(markup).not.toContain('data-still');
    expect(markup.match(/<h1[^>]*>.*?<\/h1>/g)!.map(textOf)).toEqual([
        'Destination Göteborg',
    ]);

    for (const text of [
        'Claim lines across the city.',
        '1–5 players. No account needed.',
        'A short guided game, about three minutes.',
        'Destination Göteborg 1.2.3',
    ]) {
        expect(textOf(markup)).toContain(text);
    }
});

it('leads to the bots, to a room and to the guide, which leads back here', () => {
    const markup = front();

    expect(addressOf(markup, 'Play against bots')).toBe(
        '/games/destination-goteborg/play',
    );
    expect(addressOf(markup, 'Create a room')).toBe(
        '/games/destination-goteborg/rooms',
    );
    expect(addressOf(markup, 'How to play')).toBe(
        '/games/destination-goteborg/how-to-play?from=%2Fgames%2Fdestination-goteborg',
    );
});

it('asks for a room code on a sheet of its own, and has the way back to the platform', () => {
    const markup = front();
    const form = /<form.*<\/form>/s.exec(markup)![0];

    expect(markup).toMatch(/<h2[^>]*>Got a room code\?<\/h2>/);
    expect(form).toMatch(/<label[^>]*for="room-code"[^>]*>Room code<\/label>/);
    expect(form).toMatch(/<input[^>]*aria-describedby="room-code-help"/);
    expect(form).toMatch(/<button[^>]*type="submit"/);
    expect(addressOf(markup, 'Skip to content')).toBe('#main');
    expect(addressOf(markup, 'Game Room')).toBe('/');
    expect(addressOf(markup, 'Privacy notice')).toBe('/privacy');
});

/** The room code form as the page draws it when the hook says this. */
function formWith(state: object): string {
    useFindRoom.mockReturnValueOnce({
        field: { id: 'room-code', value: 'K7M2PX', onChange: () => {} },
        fieldError: null,
        error: null,
        isBusy: false,
        handleSubmit: () => {},
        ...state,
    });

    return /<form.*<\/form>/s.exec(front())![0];
}

it('says why a code cannot be right, at the field', () => {
    const form = formWith({ fieldError: 'A room code has 6 characters.' });
    const input = /<input[^>]*>/.exec(form)![0];

    expect(input).toContain('aria-invalid="true"');
    expect(input).toContain(
        'aria-describedby="room-code-error room-code-help"',
    );
    expect(form).toMatch(
        /role="alert"[^>]*>(<[^>]*>)*A room code has 6 characters\./,
    );
});

it('shows that it is looking for the room', () => {
    const form = formWith({ isBusy: true });

    expect(form).toMatch(/<button[^>]*aria-disabled="true"/);
    expect(textOf(form)).toContain('Looking…');
});

it('says in a banner why the visit failed', () => {
    const form = formWith({ error: { kind: 'offline' } });

    expect(form).toMatch(/role="alert".*No connection\. Try again\./s);
});

it.each([true, false])(
    'offers the pause and the "Live" sign only for a city that moves (%s)',
    (isMoving) => {
        useCity.mockReturnValue({
            container: { current: null },
            state: isMoving ? 'running' : 'still',
            isPaused: false,
            isLive: isMoving,
            togglePause: () => {},
        });
        const markup = front();

        expect(markup.includes('aria-label="Pause the city"')).toBe(isMoving);
        expect(/<p[^>]*>(<span[^>]*><\/span>)?Live<\/p>/.test(markup)).toBe(
            isMoving,
        );
        // The sources of the map are due for the still too.
        expect(markup).toContain('Map sources');
    },
);
