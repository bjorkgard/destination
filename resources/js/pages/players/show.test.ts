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
    const crash = () => {
        throw new Error('broken part');
    };
    const whole = {
        Mark: () => element('i', null, 'Stub mark'),
        Actions: () => element('p', null, 'Stub actions'),
        Showpiece: () => element('p', null, 'Stub showpiece'),
        Details: () => element('p', null, 'Stub details'),
    };
    const others: Record<string, object | null> = {
        'broken-mark': { ...whole, Mark: crash },
        'broken-actions': { ...whole, Actions: crash },
        'broken-showpiece': { ...whole, Showpiece: crash },
        'broken-details': { ...whole, Details: crash },
        'not-fetched': null,
    };

    return {
        gameParts: (slug: string) =>
            slug === 'stub-game'
                ? {
                      Actions: () => element('p', null, 'Stub actions'),
                      Details: ({ isOwner }: { isOwner: boolean }) =>
                          element('p', null, `Stub details, owner: ${isOwner}`),
                  }
                : slug in others
                  ? others[slug]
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
    page.url = '/profile';

    const html = markup({ ...common, isOwner: true });

    expect(html).toMatch(
        new RegExp(`<h1 id="${PAGE_HEADING_ID}"[^>]*>anna</h1>`),
    );
    expect(html).toContain('Games: All games');
    expect(html).toMatch(/<h2[^>]*>Played games<\/h2>/);
    // Once in the menu and once in the table, and neither loses the place on the page.
    for (const slug of ['stub-game', 'harbour-lights']) {
        const links = html.match(
            new RegExp(`<a[^>]*href="/profile\\?game=${slug}"[^>]*>`, 'g'),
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

it('shows the picture of the player beside the handle', () => {
    expect(
        markup({ player: { handle: 'anna', avatar: 'general/die' } }),
    ).toMatch(/>A<span[^>]*\/die\.svg/);
});

it('shows a single game at once, without a menu, and what the game itself gives', () => {
    const html = markup({ ...oneGame, isOwner: true });

    expect(html).not.toContain('Games: ');
    expect(html).toMatch(/<h2[^>]*>Stub Game<\/h2>/);
    expect(html).toContain('All games were with bots only.');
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

// Fails if the menu goes once a game is chosen, loses its mark, or "All games" keeps ?game.
it('keeps the menu in the view of one of several games, with that game marked', () => {
    page.url = '/players/anna?game=stub-game';

    const html = markup({ ...oneGame, games: [stub, harbour] });
    const current = html.match(/<a[^>]*aria-current="page"[^>]*>/g);

    expect(html).toContain('Games: Stub Game');
    expect(current).toHaveLength(1);
    expect(current?.[0]).toContain('href="/players/anna?game=stub-game"');
    expect(html).toMatch(
        /<a[^>]*href="\/players\/anna"[^>]*><span[^>]*>All games</,
    );
});

// Fails if the private notice or the visibility link reaches the wrong viewer or address.
it('tells only the owner about the visibility of a profile', () => {
    const notice = 'Only you see this page. The profile is private.';
    const own = { ...common, isOwner: true, isPublic: false };

    expect(markup(own)).toContain(notice);
    expect(markup(own)).toMatch(/Private<\/a>/);
    page.url = '/profile';
    expect(markup(own)).not.toContain(notice);
    page.url = '/players/anna';

    const visitor = markup({ ...common, isPublic: false });

    expect(visitor).not.toContain(notice);
    expect(visitor).not.toContain('#public-profile');
    expect(markup({ ...own, isPublic: true })).toMatch(/Public<\/a>/);
});

// Fails if the line about games left early goes, or speaks to the wrong viewer.
it('tells that a game left early counts as played, by name to a visitor', () => {
    const left: Partial<ProfileProps> = {
        ...oneGame,
        statistics: {
            people: none,
            bots: { games: 1, wins: 0, leftEarly: 1, streak: 0 },
        },
    };

    expect(markup({ ...left, isOwner: true })).toContain(
        '1 game you left counts as played, not as a win.',
    );
    expect(markup(left)).toContain(
        '1 game anna left counts as played, not as a win.',
    );
});

// Fails if a game without a score shows points as zeros or an empty chart.
it('leaves out the points of a game that has no score', () => {
    const html = markup({ ...oneGame, points: null });

    expect(html).toContain('Win rate');
    expect(html).not.toContain('Total points');
    expect(html).not.toContain('Best score');
    expect(html).not.toContain('Points over time');
});

const partFailed = 'Statistics could not be loaded';

/** The owner's view of one game, whose part is broken as its slug says. */
function brokenMarkup(slug: string): string {
    // React writes the error there.
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const html = markup({
        ...oneGame,
        isOwner: true,
        games: [{ ...stub, slug }],
        selected: { slug, name: stub.name },
    });

    log.mockRestore();

    return html;
}

it('keeps the numbers, the points and the lid when the details of a game crash', () => {
    const html = brokenMarkup('broken-details');

    expect(html.split(partFailed)).toHaveLength(2);
    expect(html).toContain('Try again');
    expect(html).toContain('Win rate');
    expect(html).toContain('Total points');
    expect(html).toContain('Points over time');
    expect(html).toContain('Stub mark');
    expect(html).toContain('Stub actions');
    expect(html).toContain('Stub showpiece');
});

it('gives Play when the actions of a game crash', () => {
    const html = brokenMarkup('broken-actions');

    expect(html).toContain(`href="${home.url()}"`);
    expect(html).toContain('Stub details');
    expect(html).not.toContain(partFailed);
});

it('leaves the place of a showpiece that crashes empty, without a message', () => {
    const html = brokenMarkup('broken-showpiece');

    expect(html).not.toContain('Stub showpiece');
    expect(html).not.toContain(partFailed);
    expect(html).toContain('Stub actions');
    expect(html).toContain('Total points');
    expect(html).toContain('Stub details');
});

it('puts the first letter on the lid when the mark of a game crashes', () => {
    const html = brokenMarkup('broken-mark');

    expect(html).toMatch(/<span aria-hidden="true"[^>]*>S<\/span>/);
    expect(html).toContain('Stub details');
});

it('says once that a part was not fetched, and keeps the rest', () => {
    const html = brokenMarkup('not-fetched');

    expect(html.split(partFailed)).toHaveLength(2);
    expect(html).toContain('Try again');
    expect(html).toContain(`href="${home.url()}"`);
    expect(html).toContain('Total points');
    expect(html).toMatch(/<span aria-hidden="true"[^>]*>S<\/span>/);
});
