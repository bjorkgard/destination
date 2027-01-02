import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { StatusLine } from '../components/status-line';
import { roleName } from '../lib/names';
import { ROLES } from '../lib/roles';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import HowToPlay from './how-to-play';

const page = vi.hoisted(() => ({ url: '/games/four-fevers/how-to-play' }));

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@inertiajs/react')>()),
    usePage: () => ({ url: page.url, props: { locale: 'en' } }),
}));
// Its head needs the whole of Inertia.
vi.mock('@/components/rooms/card-page', () => ({
    CardPage: ({
        banner,
        children,
    }: {
        banner?: ReactNode;
        children: ReactNode;
    }) => [banner, children],
}));
// Always open.
vi.mock('@/components/ui/dropdown-menu', () => {
    const open = ({ children }: { children?: ReactNode }) => children;

    return {
        DropdownMenu: open,
        DropdownMenuTrigger: open,
        DropdownMenuContent: open,
        DropdownMenuItem: open,
    };
});

const { rules } = saved('start');

const markup = () =>
    renderToStaticMarkup(
        createElement(HowToPlay, {
            rules,
            difficulties: [
                { value: 'introductory', epidemicCards: 4 },
                { value: 'heroic', epidemicCards: 6 },
            ],
        }),
    );

const linksIn = (html: string) =>
    [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map(
        ([, href, text]): [string, string] => [
            text.replaceAll(/<[^>]+>/g, ''),
            href.replaceAll('&amp;', '&'),
        ],
    );

/** Follows "How to play" in the menu of a match. Undefined when it is not there. */
function followMenu(changes: Partial<Match>, onRestart?: () => void) {
    page.url = '/games/four-fevers/matches/m1';

    const links = linksIn(
        renderToStaticMarkup(
            createElement(StatusLine, {
                ...saved('start', changes),
                onOpenSince: () => {},
                onRestart,
            }),
        ),
    );

    return new Map(links).get('How to play');
}

beforeEach(() => {
    page.url = '/games/four-fevers/how-to-play';
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } });
});

it('leads to the guided match first and last, and back to the front page', () => {
    const links = linksIn(markup());

    expect(links).toEqual([
        ['Play the guided match', '/games/four-fevers/how-to-play/match'],
        ['Play the guided match', '/games/four-fevers/how-to-play/match'],
        ['Back', '/games/four-fevers'],
    ]);
});

it('takes its numbers from the game, and has every role', () => {
    const html = markup();

    expect(html).toContain(`at outbreak number ${rules.outbreaks}`);
    expect(html).toContain('Introductory: 4');
    expect(html).toContain('Heroic: 6');
    ROLES.forEach((role) => expect(html).toContain(`>${roleName(role)}:<`));
});

it('leads from a solo match and back to it, also through the guide, without a warning', () => {
    page.url = followMenu({})!;

    const html = markup();
    const links = new Map(linksIn(html));

    expect(links.get('Back to the match')).toBe(
        '/games/four-fevers/matches/m1',
    );
    expect(links.get('Play the guided match')).toBe(
        '/games/four-fevers/how-to-play/match?from=%2Fgames%2Ffour-fevers%2Fmatches%2Fm1',
    );
    expect(html).not.toContain('goes on without you');
});

it.each([
    ['warns', 'playing', true],
    ['does not warn', 'finished', false],
] as const)('%s from a room that is %s', (_, status, isWarned) => {
    page.url = followMenu({ channel: 'match.1', status })!;

    const html = markup();

    expect(html.includes('Your match goes on without you.')).toBe(isWarned);
    expect(new Map(linksIn(html)).get('Back to the match')).toBe(
        '/games/four-fevers/matches/m1',
    );
});

it('refuses a way back to another site', () => {
    page.url += '?from=https%3A%2F%2Fevil.example%2Fx&room=1';

    const html = markup();

    expect(html).not.toContain('evil');
    expect(html).not.toContain('Back to the match');
});

it('is not in the menu of the guide, which has "Start again"', () => {
    expect(followMenu({}, () => {})).toBeUndefined();
});
