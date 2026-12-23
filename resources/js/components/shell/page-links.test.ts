import { expect, it } from 'vite-plus/test';
import { isCurrent, pageLinks } from './page-links';
import type { PageLink } from './page-links';

const lobby: PageLink = {
    label: 'Lobby',
    href: { url: '/lobby', method: 'get' },
};

const settings: PageLink = {
    label: 'Settings',
    href: { url: '/settings', method: 'get' },
    match: 'prefix',
};

it('leads to the lobby', () => {
    expect(pageLinks()).toMatchObject([
        { label: 'Lobby', href: { url: '/lobby' } },
    ]);
});

it('marks a link current on its exact path by default', () => {
    expect(isCurrent(lobby, '/lobby')).toBe(true);
    expect(isCurrent(lobby, '/lobby/games')).toBe(false);
    expect(isCurrent(lobby, '/')).toBe(false);
});

it('marks a prefix link current on its path and every path under it', () => {
    expect(isCurrent(settings, '/settings')).toBe(true);
    expect(isCurrent(settings, '/settings/profile')).toBe(true);
    expect(isCurrent(settings, '/settingsx')).toBe(false);
    expect(isCurrent(settings, '/lobby')).toBe(false);
});

it('ignores the query string and a trailing slash', () => {
    expect(isCurrent(lobby, '/lobby?game=destination-goteborg')).toBe(true);
    expect(isCurrent(lobby, '/lobby/')).toBe(true);
    expect(isCurrent(settings, '/settings/security/?open=1')).toBe(true);
    expect(
        isCurrent(
            { ...lobby, href: { url: '/lobby/', method: 'get' } },
            '/lobby',
        ),
    ).toBe(true);
});

it('answers for the address it is given, as the page changes', () => {
    expect(isCurrent(settings, '/settings/profile')).toBe(true);
    expect(isCurrent(settings, '/profile')).toBe(false);
});
