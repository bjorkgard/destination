import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { register } from '@/routes';
import { notice } from '@/routes/verification';
import type {
    LobbyGame,
    LobbyProps,
    LobbyStatistics,
    OpenMatch,
} from '@/types/lobby';
import Lobby from './lobby';

const { page } = vi.hoisted(() => ({
    page: {
        url: '/lobby',
        props: {
            auth: {
                user: null as {
                    handle: string;
                    email_verified_at: string | null;
                } | null,
            },
        },
    },
}));

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Head: () => null,
        Link: ({ href, ...props }: { href: string | { url: string } }) =>
            element('a', {
                href: typeof href === 'string' ? href : href.url,
                ...props,
            }),
        router: { on: () => () => {} },
        usePage: () => page,
    };
});

/** A static render never measures the lamp, so the table tells here where it is aimed. */
vi.mock('@/components/table/table-surface', async () => {
    const { createElement: element } = await import('react');

    return {
        TableSurface: ({
            lamp,
            children,
        }: {
            lamp: { target: string; pool: string } | null;
            children: ReactNode;
        }) =>
            element(
                'div',
                { 'data-aim': lamp && `${lamp.target} ${lamp.pool}` },
                children,
            ),
    };
});

beforeEach(() => {
    page.props.auth.user = null;
});

const harbour: LobbyGame = {
    slug: 'harbour-lights',
    name: 'Harbour Lights',
    description: 'Light every harbour.',
    version: '1.2.0',
    stage: 'released',
    lastPlayed: '3 Dec',
    address: '/games/harbour-lights',
    openMatches: [],
};

const archipelago: LobbyGame = {
    slug: 'archipelago',
    name: 'Archipelago',
    description: 'Sail between the islands.',
    version: '0.3.0',
    stage: 'beta',
    lastPlayed: null,
    address: '/games/archipelago',
    openMatches: [],
};

/** The one game here that has lid files. */
const destination: LobbyGame = {
    ...harbour,
    slug: 'destination-goteborg',
    name: 'Destination Göteborg',
};

const running: OpenMatch = {
    address: '/games/harbour-lights/matches/1',
    roomCode: null,
    withPeople: false,
    changed: '2 hours ago',
    changedAt: 4,
};

const room: OpenMatch = {
    address: '/games/harbour-lights/rooms/ABC234',
    roomCode: 'ABC234',
    withPeople: true,
    changed: '1 minute ago',
    changedAt: 5,
};

const anna = {
    handle: 'Anna',
    email_verified_at: '2026-12-01T12:00:00.000000Z',
};

const none = { games: 0, wins: 0 };

const oneSplit: LobbyStatistics = {
    people: none,
    bots: { games: 3, wins: 1 },
    played: [
        {
            slug: harbour.slug,
            name: harbour.name,
            people: none,
            bots: { games: 3, wins: 1 },
        },
    ],
};

const bothSplits: LobbyStatistics = {
    people: { games: 18, wins: 7 },
    bots: { games: 4, wins: 1 },
    played: [
        {
            ...oneSplit.played[0],
            people: { games: 18, wins: 7 },
        },
        {
            slug: archipelago.slug,
            name: archipelago.name,
            people: none,
            bots: { games: 1, wins: 0 },
        },
    ],
};

const prompt = 'Create an account to keep your stats';
const verify = 'Verify your email address';
const kept = 'Each finished game is kept here for 90 days.';

function markup(props: Partial<LobbyProps> = {}): string {
    return renderToStaticMarkup(
        createElement(Lobby, {
            games: [harbour],
            statistics: null,
            ...props,
        }),
    );
}

function boxes(html: string): string[] {
    // An open match ends with </a></li>, so its list does not end the box.
    return (
        html.match(/<li data-lamp.*?<\/div><\/li>(?=<li data-lamp|<\/ul>)/gs) ??
        []
    );
}

it('greets a player by handle, and asks a guest to choose a game', () => {
    expect(markup()).toMatch(/<h1[^>]*>Choose a game<\/h1>/);

    page.props.auth.user = anna;

    expect(markup()).toMatch(/<h1[^>]*>Hi Anna<\/h1>/);
});

it('puts the lit box first, with the only blue plate', () => {
    const [lit, other] = boxes(
        markup({ games: [archipelago, harbour], statistics: oneSplit }),
    );

    expect(lit).toContain('data-lamp="harbour-lights"');
    expect(lit).toContain('bg-enamel ');
    expect(other).toContain('data-lamp="archipelago"');
    expect(other).toContain('bg-enamel-white');
    expect(other).not.toContain('bg-enamel ');
});

it('aims the lamp at the first box, and has no lamp without games', () => {
    const html = markup({
        games: [archipelago, harbour],
        statistics: oneSplit,
    });

    expect(html).toContain('data-aim="harbour-lights area"');
    expect(boxes(html)[0]).toContain('data-lamp="harbour-lights"');
    expect(markup({ games: [] })).not.toContain('data-aim');
});

it('opens a game by one link named after it, over the whole box', () => {
    const [box] = boxes(markup());

    expect(box.match(/<a /g)).toHaveLength(1);
    expect(box).toMatch(
        /<h2[^>]*><a href="\/games\/harbour-lights" aria-label="Play Harbour Lights"[^>]*>Harbour Lights<\/a><\/h2>/,
    );
    expect(box).toMatch(/<span aria-hidden="true"[^>]*>.*Play/);
    expect(box).not.toContain('<button');
});

it('prints the description, the latest play, the version and Beta on the label', () => {
    const [played, beta] = boxes(
        markup({ games: [archipelago, harbour], statistics: oneSplit }),
    );

    expect(played).toContain('Light every harbour.');
    expect(played).toContain('Last played 3 Dec');
    expect(played).toContain('v1.2.0');
    expect(played).not.toContain('Beta');
    expect(beta).not.toContain('Last played');
    expect(beta).toContain('Beta');
});

it('tells closed beta from beta on the label', () => {
    const [box] = boxes(
        markup({ games: [{ ...archipelago, stage: 'closed-beta' }] }),
    );

    expect(box).toContain('Closed beta');
    expect(box).not.toContain('Beta');
});

it('prints the lid picture of a game that has one, in AVIF and then WebP', () => {
    const [box] = boxes(markup({ games: [destination] }));

    expect(box).toMatch(
        /<\/h2>.*<picture><source type="image\/avif" srcSet="[^"]*lid-448[^"]*\.avif[^"]* 448w, [^"]*lid-896[^"]*\.avif[^"]* 896w"[^>]*><img /s,
    );
    expect(box).toMatch(
        /<img [^>]*srcSet="[^"]*lid-448[^"]*\.webp[^"]* 448w, [^"]*lid-896[^"]*\.webp[^"]* 896w"/,
    );
    expect(box).toMatch(/<img [^>]*alt=""/);
});

it('leaves the lid plain for a game without lid files', () => {
    expect(markup({ games: [harbour] })).not.toMatch(/<picture|<img/);
});

it('leaves a side of the picture free, so that Chrome hides one that does not load', () => {
    const [box] = boxes(markup({ games: [destination] }));

    expect(box).toMatch(/<img [^>]*class="[^"]*\bh-full\b/);
    expect(box).not.toMatch(/<img [^>]*class="[^"]*(?<![\w-])(?:size|w)-/);
});

it('loads the picture of the lit lid at once, and that of another when it is near', () => {
    const [lit] = boxes(markup({ games: [destination] }));
    const [, other] = boxes(
        markup({ games: [destination, harbour], statistics: oneSplit }),
    );

    expect(lit).toContain('loading="eager"');
    expect(other).toContain('data-lamp="destination-goteborg"');
    expect(other).toContain('loading="lazy"');
});

it('says that a game without an address cannot be opened, without a link or a plate', () => {
    const [box] = boxes(markup({ games: [{ ...harbour, address: null }] }));

    expect(box).toContain('Cannot be opened right now');
    expect(box).toMatch(/<h2[^>]*>Harbour Lights<\/h2>/);
    expect(box).not.toMatch(/<a |bg-enamel|-translate-y/);
});

it('gives each open match a link of its own, named after what it says and the game', () => {
    const [box] = boxes(
        markup({
            games: [
                {
                    ...harbour,
                    openMatches: [
                        running,
                        {
                            ...running,
                            address: '/games/harbour-lights/matches/2',
                            withPeople: true,
                        },
                        room,
                    ],
                },
            ],
        }),
    );

    expect(box).toContain(
        'href="/games/harbour-lights/matches/1" aria-label="Continue, Harbour Lights, Bots only, 2 hours ago"',
    );
    expect(box).toContain(
        'href="/games/harbour-lights/matches/2" aria-label="Continue, Harbour Lights, With people, 2 hours ago"',
    );
    expect(box).toContain(
        'href="/games/harbour-lights/rooms/ABC234" aria-label="Back to room ABC234, Harbour Lights"',
    );
    // No link stands inside another.
    expect(box).not.toMatch(/<a (?:(?!<\/a>).)*<a /s);
    expect(box).not.toContain('<details');
});

it('lays the links of the open matches above the link over the box', () => {
    const [box] = boxes(
        markup({ games: [{ ...harbour, openMatches: [running, room] }] }),
    );
    const cover = Number(/ after:z-(\d+) /.exec(box)?.[1]);
    const rows = [...box.matchAll(/<li><a [^>]*class="([^"]*)"/g)].map(
        ([, classes]) => Number(/(?:^| )z-(\d+)(?: |$)/.exec(classes)?.[1]),
    );

    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row > cover)).toBe(true);
});

it('gives the blue plate to the first open match of the lit box only', () => {
    const [lit, other] = boxes(
        markup({
            games: [
                { ...archipelago, openMatches: [{ ...room, changedAt: 9 }] },
                { ...harbour, openMatches: [running, room] },
            ],
        }),
    );

    expect(lit.match(/bg-enamel /g)).toHaveLength(1);
    expect(lit).toMatch(/bg-enamel (?:(?!<\/a>).)*Continue/s);
    expect(lit.match(/bg-enamel-white/g)).toHaveLength(2);
    expect(other).not.toContain('bg-enamel ');
});

it('shows three open matches, and the rest on request', () => {
    const html = markup({
        games: [
            {
                ...harbour,
                openMatches: [
                    ...[1, 2, 3].map((id) => ({
                        ...running,
                        address: `/matches/${id}`,
                    })),
                    room,
                ],
            },
        ],
    });
    const [visible, rest] = boxes(html)[0].split('<details');

    expect(visible.match(/href="\/matches/g)).toHaveLength(3);
    expect(rest).toMatch(/<summary[^>]*>.*Show more/);
    expect(rest).toContain(room.address);
    expect(html.match(/bg-enamel /g)).toHaveLength(1);
});

it('still opens the matches of a game without a front page', () => {
    const [box] = boxes(
        markup({
            games: [{ ...harbour, address: null, openMatches: [running] }],
        }),
    );

    expect(box).toContain(`href="${running.address}"`);
    expect(box).toContain('Cannot be opened right now');
    expect(box.match(/<a /g)).toHaveLength(1);
});

it('gives a player with finished games the statistics, and one without no sheet', () => {
    page.props.auth.user = anna;

    const withGames = markup({ statistics: oneSplit });

    expect(withGames).toContain('Your statistics');
    expect(withGames).toContain('33%');
    expect(withGames).not.toContain(prompt);
    expect(markup()).not.toMatch(/Your statistics|bg-sheet /);
});

it('gives a guest with finished games the statistics and the prompt, and one without only its link', () => {
    const withGames = markup({ statistics: oneSplit });
    const without = markup();

    expect(withGames.indexOf('Your statistics')).toBeGreaterThan(-1);
    expect(withGames.indexOf(kept)).toBeGreaterThan(
        withGames.indexOf('Your statistics'),
    );
    expect(without).not.toContain('Your statistics');
    expect(without).not.toContain(kept);

    for (const html of [withGames, without]) {
        expect(html).toMatch(
            new RegExp(`<a href="${register.url()}"[^>]*>${prompt}</a>`),
        );
    }
});

it('asks a player with an unconfirmed email to confirm it, also without statistics or games', () => {
    page.props.auth.user = { ...anna, email_verified_at: null };

    for (const html of [
        markup(),
        markup({ statistics: oneSplit }),
        markup({ games: [] }),
    ]) {
        expect(html).toMatch(
            new RegExp(`<a href="${notice.url()}"[^>]*>${verify}</a>`),
        );
        expect(html).not.toContain(prompt);
    }
});

it('never asks a guest or a player with a confirmed email to confirm it', () => {
    for (const user of [null, anna]) {
        page.props.auth.user = user;

        expect(markup()).not.toContain(verify);
        expect(markup({ statistics: oneSplit })).not.toContain(verify);
        expect(markup({ games: [] })).not.toContain(verify);
    }
});

it('offers the split only when both have games, and never adds them', () => {
    const both = markup({ statistics: bothSplits });

    expect(both).toContain('With people\u00a0·\u00a018');
    expect(both).toContain('Bots only\u00a0·\u00a04');
    expect(both).toContain('39%');
    expect(both).not.toContain('>22<');

    const one = markup({ statistics: oneSplit });

    expect(one).toContain('All games were with bots only.');
    expect(one).not.toContain('Show statistics for');
});

it('gives each played game a row when there are two or more', () => {
    const both = markup({ statistics: bothSplits });

    expect(both).toContain('18 games, 7 wins, 39%');
    expect(both).toContain('No games with people');
    expect(markup({ statistics: oneSplit })).not.toContain(
        '3 games, 1 win, 33%',
    );
});

it('says that there are no games, to a guest and a player, before the rest of the sheet', () => {
    const text = 'There are no games to play right now.';
    const guest = markup({ games: [] });

    expect(guest).not.toContain('data-lamp=');
    expect(guest.indexOf(text)).toBeGreaterThan(-1);
    expect(guest.indexOf(prompt)).toBeGreaterThan(guest.indexOf(text));

    page.props.auth.user = anna;

    const player = markup({ games: [] });

    expect(player).toContain(text);
    expect(player).not.toContain(prompt);
});
