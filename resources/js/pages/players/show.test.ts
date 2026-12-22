import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { PAGE_HEADING_ID } from '@/components/rooms/page-heading';
import { home } from '@/routes';
import type { PlayedGame, ProfileProps } from '@/types/profile';
import Show from './show';

const { page } = vi.hoisted(() => ({
    page: { url: '/players/anna', props: { locale: 'en' }, title: '' },
}));

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Head: ({ title }: { title: string }) => {
            page.title = title;

            return null;
        },
        Link: ({
            href,
            preserveScroll: _scroll,
            preserveState: _state,
            ...props
        }: {
            href: string | { url: string };
            preserveScroll?: boolean;
            preserveState?: boolean;
        }) =>
            element('a', {
                href: typeof href === 'string' ? href : href.url,
                ...props,
            }),
        router: { on: () => () => {} },
        usePage: () => page,
    };
});

beforeEach(() => {
    page.url = '/players/anna';
});

const tram: PlayedGame = {
    slug: 'destination-goteborg',
    name: 'Destination Göteborg',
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

/** Destination's own statistics, as its module gives them. */
const details = {
    people: {
        games: 0,
        tripsCompleted: 0,
        tripsMissed: 0,
        longestRoute: 0,
        favouriteType: null,
    },
    bots: {
        games: 1,
        tripsCompleted: 2,
        tripsMissed: 1,
        longestRoute: 0,
        favouriteType: null,
    },
    claims: [],
    flight: null,
    map: { stations: [], routes: [] },
};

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
    games: [tram, harbour],
    statistics: {
        people: { games: 18, wins: 7, leftEarly: 1, streak: 3 },
        bots: { games: 2, wins: 1, leftEarly: 0, streak: 0 },
    },
};

const oneGame: Partial<ProfileProps> = {
    games: [{ ...tram, people: tram.bots, bots: { games: 1, wins: 1 } }],
    selected: { slug: tram.slug, name: tram.name },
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
    details,
};

it('lists every game on the common view, each linked on the address in use', () => {
    page.url = '/dashboard';

    const html = markup({ ...common, isOwner: true });

    expect(html).toMatch(
        new RegExp(`<h1 id="${PAGE_HEADING_ID}"[^>]*>anna</h1>`),
    );
    expect(html).toContain('Games: All games');
    expect(html).toMatch(/<h2[^>]*>Games played<\/h2>/);
    expect(html).toContain('href="/dashboard?game=destination-goteborg"');
    expect(html).toContain('href="/dashboard?game=harbour-lights"');
    expect(html).toContain('18 games, 7 wins, 39%');
    expect(html).toContain('No games with people');
    // The line about games left early is only in a game's own view.
    expect(html).not.toContain('left counts as played');
    expect(page.title).toBe('Your profile');
});

it('shows a single game at once, without a menu, and what the game itself gives', () => {
    const html = markup({ ...oneGame, isOwner: true });

    expect(html).not.toContain('Games: ');
    expect(html).toMatch(/<h2[^>]*>Destination Göteborg<\/h2>/);
    expect(html).toContain('All games were against bots.');
    expect(html).toContain('New game');
    expect(html).toContain('Create a room and play with friends');
    expect(html).toContain('Play more games to see a curve.');
    expect(html).not.toContain(`href="${home.url()}"`);
    expect(page.title).toBe('Destination Göteborg - Your profile');
});

it('keeps the actions of a game from a visitor, who gets Play', () => {
    const html = markup(oneGame);

    expect(html).toContain(`href="${home.url()}"`);
    expect(html).not.toContain('New game');
    expect(html).not.toContain('Create a room and play with friends');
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
