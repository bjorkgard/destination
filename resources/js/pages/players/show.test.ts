import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { PAGE_HEADING_ID } from '@/components/rooms/page-heading';
import { home } from '@/routes';
import type { PlayedGame, ProfileProps } from '@/types/profile';
import Show from './show';

const { page, retry } = vi.hoisted(() => ({
    page: { url: '/players/anna', props: { locale: 'en' }, title: '' },
    retry: { error: null as { kind: 'offline' | 'server' } | null },
}));

vi.mock('@/hooks/use-visit', () => ({
    useVisit: () => ({
        visit: () => {},
        pending: null,
        error: retry.error,
        clearError: () => {},
    }),
}));

/** A closed menu renders nothing, so here it is always open. */
vi.mock('@/components/ui/dropdown-menu', () => {
    const open = ({ children }: { children: ReactNode }) => children;

    return {
        DropdownMenu: open,
        DropdownMenuTrigger: open,
        DropdownMenuContent: open,
        DropdownMenuItem: open,
    };
});

/** The platform knows no game: this one stands for any that adds to the profile. */
vi.mock('@/components/players/game-parts', async () => {
    const { createElement: element } = await import('react');

    return {
        gameParts: (slug: string) =>
            slug === 'stub-game'
                ? {
                      Actions: () => element('p', null, 'Stub actions'),
                      Details: ({ isOwner }: { isOwner: boolean }) =>
                          element('p', null, `Stub details, owner: ${isOwner}`),
                  }
                : {},
    };
});

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Head: ({ title }: { title: string }) => {
            page.title = title;

            return null;
        },
        Link: ({
            href,
            preserveScroll,
            preserveState,
            ...props
        }: {
            href: string | { url: string };
            preserveScroll?: boolean;
            preserveState?: boolean;
        }) =>
            element('a', {
                href: typeof href === 'string' ? href : href.url,
                'data-keeps':
                    preserveState && preserveScroll
                        ? 'state scroll'
                        : undefined,
                ...props,
            }),
        router: { on: () => () => {} },
        usePage: () => page,
    };
});

beforeEach(() => {
    page.url = '/players/anna';
    retry.error = null;
});

const stub: PlayedGame = {
    slug: 'stub-game',
    name: 'Stub Game',
    lastPlayed: '3 Dec',
    people: { games: 18, wins: 7 },
    bots: { games: 0, wins: 0 },
};

const harbour: PlayedGame = {
    slug: 'harbour-lights',
    name: 'Harbour Lights',
    lastPlayed: '1 Dec 2025',
    people: { games: 0, wins: 0 },
    bots: { games: 2, wins: 1 },
};

const none = { games: 0, wins: 0, leftEarly: 0, streak: 0 };

function markup(props: Partial<ProfileProps>): string {
    return renderToStaticMarkup(
        createElement(Show, {
            player: { handle: 'anna', avatar: null },
            isOwner: false,
            isPublic: true,
            games: [],
            selected: null,
            statistics: { people: none, bots: none },
            points: null,
            details: null,
            detailsFailed: false,
            ...props,
        }),
    );
}

const common: Partial<ProfileProps> = {
    games: [stub, harbour],
    statistics: {
        people: { games: 18, wins: 7, leftEarly: 1, streak: 3 },
        bots: { games: 2, wins: 1, leftEarly: 0, streak: 0 },
    },
};

const oneGame: Partial<ProfileProps> = {
    games: [{ ...stub, people: stub.bots, bots: { games: 1, wins: 1 } }],
    selected: { slug: stub.slug, name: stub.name },
    statistics: {
        people: none,
        bots: { games: 1, wins: 1, leftEarly: 0, streak: 1 },
    },
    points: {
        people: null,
        bots: {
            total: 80,
            best: 80,
            recent: [
                {
                    date: '3 Dec',
                    score: 80,
                    placement: 1,
                    isWin: true,
                    leftEarly: false,
                },
            ],
        },
    },
    details: {},
};

it('lists every game on the common view, each linked on the address in use', () => {
    page.url = '/dashboard';

    const html = markup({ ...common, isOwner: true });

    expect(html).toMatch(
        new RegExp(`<h1 id="${PAGE_HEADING_ID}"[^>]*>anna</h1>`),
    );
    expect(html).toContain('Games: All games');
    expect(html).toMatch(/<h2[^>]*>Played games<\/h2>/);
    // Once in the menu and once in the table, and neither loses the place on the page.
    for (const slug of ['stub-game', 'harbour-lights']) {
        const links = html.match(
            new RegExp(`<a[^>]*href="/dashboard\\?game=${slug}"[^>]*>`, 'g'),
        );

        expect(links).toHaveLength(2);
        links?.forEach((link) =>
            expect(link).toContain('data-keeps="state scroll"'),
        );
    }

    // The number never stands alone on a row.
    expect(html).toContain('With people\u00a0·\u00a018');
    expect(html).toContain('18 games, 7 wins, 39%');
    expect(html).toContain('No games with people');
    // The line about games left early is only in a game's own view.
    expect(html).not.toContain('left counts as played');
    expect(page.title).toBe('Your profile');
});

it('shows a single game at once, without a menu, and what the game itself gives', () => {
    const html = markup({ ...oneGame, isOwner: true });

    expect(html).not.toContain('Games: ');
    expect(html).toMatch(/<h2[^>]*>Stub Game<\/h2>/);
    expect(html).toContain('All games were against bots.');
    expect(html).toContain('Stub actions');
    expect(html).toContain('Stub details, owner: true');
    expect(html).toContain('Play more games to see a curve.');
    expect(html).not.toContain(`href="${home.url()}"`);
    expect(page.title).toBe('Stub Game - Your profile');
});

it('keeps the actions of a game from a visitor, who gets Play', () => {
    const html = markup(oneGame);

    expect(html).toContain(`href="${home.url()}"`);
    expect(html).not.toContain('Stub actions');
    expect(html).toContain('Stub details, owner: false');
});

it('offers another try, and Play, when the statistics of a game fail', () => {
    const html = markup({
        ...oneGame,
        isOwner: true,
        details: null,
        detailsFailed: true,
    });

    expect(html).toContain('Statistics could not be loaded');
    expect(html).toContain('Try again');
    expect(html).toContain(`href="${home.url()}"`);
    expect(html).toContain('Total points');
    expect(html).not.toContain('No connection. Try again.');
});

it('says why another try failed', () => {
    const failed = { ...oneGame, details: null, detailsFailed: true };

    retry.error = { kind: 'offline' };
    expect(markup(failed)).toContain('No connection. Try again.');

    retry.error = { kind: 'server' };
    expect(markup(failed)).toContain('Something went wrong. Try again.');
});

it('says that the game in the address is not shown, but not on an empty profile', () => {
    const line = 'That game is not shown on this profile.';

    page.url = '/players/anna?game=secret';

    expect(markup(common)).toContain(line);
    expect(markup(oneGame)).toContain(line);
    expect(markup({})).not.toContain(line);
});

it('gives an empty profile one way to play', () => {
    const own = markup({ isOwner: true });
    const other = markup({});

    expect(own).toContain('Play your first game');
    expect(own.split(`href="${home.url()}"`)).toHaveLength(2);
    expect(other).toContain('anna has not played a game yet.');
    expect(other.split(`href="${home.url()}"`)).toHaveLength(2);
    expect(other).not.toMatch(/<h2|<dl/);
});
