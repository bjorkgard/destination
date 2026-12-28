import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import type { LandingGame } from '@/components/landing/game-box';
import type { User } from '@/types';
import scene from '../../../tests/Fixtures/landing/scene.json';
import Landing from './landing';
import type { LandingProps } from './landing';

const { page } = vi.hoisted(() => ({
    page: { url: '/', props: { auth: { user: null as Partial<User> | null } } },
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

beforeEach(() => {
    page.props.auth.user = null;
});

const harbour: LandingGame = {
    slug: 'harbour-lights',
    name: 'Harbour Lights',
    description: 'Light every harbour.',
    address: '/games/harbour-lights',
};

const archipelago: LandingGame = {
    slug: 'archipelago',
    name: 'Archipelago',
    description: 'Sail between the islands.',
    address: '/games/archipelago',
};

/** The one game here that has lid files. */
const destination: LandingGame = {
    ...harbour,
    slug: 'destination-goteborg',
    name: 'Destination Göteborg',
};

function markup(props: Partial<LandingProps> = {}): string {
    return renderToStaticMarkup(
        createElement(Landing, {
            games: [harbour],
            isReturningGuest: false,
            playAddress: '/lobby',
            scene,
            ...props,
        }),
    );
}

const boxes = (html: string) => html.match(/<li.*?<\/li>/gs) ?? [];

it('opens a game by one link named after it, and says that it leads to more about it', () => {
    const box = boxes(markup())[0] ?? '';

    expect(box.match(/<a /g)).toHaveLength(1);
    expect(box).toMatch(
        /<h3[^>]*><a href="\/games\/harbour-lights"[^>]*>Harbour Lights<\/a><\/h3>/,
    );
    expect(box).toContain('Light every harbour.');
    expect(box).toMatch(/<span aria-hidden="true"[^>]*>.*About the game/);
});

it('gives the only game the whole width, and puts several in the order of the lobby', () => {
    const several = boxes(markup({ games: [harbour, archipelago] }));

    expect(boxes(markup())[0]).not.toContain('max-w-96');
    expect(several[0]).toContain('Archipelago');
    expect(several[1]).toContain('Harbour Lights');
    expect(several.every((box) => box.includes('max-w-96'))).toBe(true);
});

it('shows the lid picture of a game that has one', () => {
    expect(boxes(markup({ games: [destination] }))[0]).toContain('<picture>');
    expect(boxes(markup())[0]).not.toContain('<picture>');
});

it('says what Game Room is, and leaves the games out when none is public', () => {
    expect(markup()).toContain('Games to play');

    const html = markup({ games: [] });

    expect(html).toContain('What is Game Room?');
    expect(html).not.toContain('Games to play');
    expect(boxes(html)).toEqual([]);
});

it('says that a guest can play only while a game is public', () => {
    const sentence = 'You can play as a guest, without an account.';

    expect(markup()).toContain(sentence);

    const html = markup({ games: [], playAddress: null });

    expect(html).toContain('send a link to your friends and play together.');
    expect(html).not.toContain(sentence);
});

it('does not take the name of the site, which every page gets, for a player', () => {
    const shared: object = { name: 'Game Room' };

    expect(markup(shared)).toContain('>Play as guest<');
});

it.each([
    ['the handle', { handle: 'Anna', name: 'Anna Andersson' }, 'Play as Anna'],
    [
        'the name without a handle',
        { handle: null, name: 'Bo Ek' },
        'Play as Bo Ek',
    ],
])('greets a player by %s', (_what, user, label) => {
    page.props.auth.user = user;

    expect(markup()).toContain(`>${label}<`);
});
