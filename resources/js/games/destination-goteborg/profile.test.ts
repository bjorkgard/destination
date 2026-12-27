import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { gameParts, loadGameParts } from '@/components/players/game-parts';
import { Actions, Details, Mark, Showpiece } from './profile';

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        Link: ({ href, ...props }: { href: string | { url: string } }) =>
            element('a', {
                href: typeof href === 'string' ? href : href.url,
                ...props,
            }),
        router: { on: () => () => {} },
        usePage: () => ({ props: { locale: 'en' } }),
    };
});

const split = {
    games: 0,
    tripsCompleted: 0,
    tripsMissed: 0,
    longestRoute: 0,
    favouriteType: null,
};

const details = {
    people: split,
    bots: { ...split, games: 1, tripsCompleted: 2, tripsMissed: 1 },
    claims: {},
    flight: null,
    map: { stations: [], routes: [] },
};

const props = {
    details,
    split: 'bots' as const,
    player: { handle: 'anna', avatar: null },
    isOwner: true,
};

const invitation = 'Create a room and play with friends';

it('is found by the platform under its slug', async () => {
    await loadGameParts(['destination-goteborg']);

    expect(gameParts('destination-goteborg')).toMatchObject({
        Mark,
        Actions,
        Showpiece,
        Details,
    });
});

it('offers a new game', () => {
    expect(renderToStaticMarkup(createElement(Actions))).toContain('New game');
});

it('invites only an owner without games with people to make a room', () => {
    const markup = (changes: Partial<typeof props>) =>
        renderToStaticMarkup(createElement(Details, { ...props, ...changes }));

    expect(markup({})).toContain(invitation);
    expect(markup({})).toContain('2 completed');
    expect(markup({ isOwner: false })).not.toContain(invitation);
    expect(
        markup({ details: { ...details, people: { ...split, games: 1 } } }),
    ).not.toContain(invitation);
});

// Fails if the map of claimed routes is drawn twice or not at all, or loses its text.
it('draws one map of the claimed routes, at the top until there is a flight', () => {
    const claimed = {
        ...details,
        claims: { ab: 1 },
        map: {
            stations: [
                { id: 'a', name: 'A', x: 100, y: 100 },
                { id: 'b', name: 'B', x: 300, y: 200 },
            ],
            routes: [
                {
                    id: 'ab',
                    from: 'a',
                    to: 'b',
                    length: 2,
                    type: null,
                    parallel: null,
                    retired: false,
                },
            ],
        },
    };
    const flight = {
        mapVersion: 1,
        length: 2,
        routes: [{ id: 'ab', from: 'a', to: 'b', type: null }],
    };
    const maps = (part: typeof Details, changes: object) =>
        renderToStaticMarkup(
            createElement(part, {
                ...props,
                details: { ...claimed, ...changes },
            }),
        ).split('aria-describedby="routes-summary"').length - 1;

    expect(maps(Showpiece, {})).toBe(1);
    expect(maps(Details, {})).toBe(0);
    expect(maps(Showpiece, { flight })).toBe(0);
    expect(maps(Details, { flight })).toBe(1);
    expect(
        renderToStaticMarkup(
            createElement(Details, { ...props, details: claimed }),
        ),
    ).toContain('id="routes-summary"');
});
