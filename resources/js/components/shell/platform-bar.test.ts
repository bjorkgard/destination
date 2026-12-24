import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import AppLayout from '@/layouts/app-layout';
import { home } from '@/routes';
import { credits, privacy, terms } from '@/routes/legal';
import type { User } from '@/types';
import type { PageLink } from './page-links';
import { PlatformBar } from './platform-bar';
import { PlayerMenu } from './player-menu';
import { ShellRequestsContext, useShellRequests } from './use-shell-requests';
import type { ShellRequests } from './use-shell-requests';

const { page, calls, shell } = vi.hoisted(() => ({
    page: {
        url: '/settings/profile',
        props: {
            name: 'Game Room',
            locale: 'en',
            version: '1.2.3.4',
            auth: { user: null as unknown },
        },
    },
    calls: [] as string[],
    // Stands in for the bar's own requests, which a static render cannot set pending.
    shell: { requests: null as unknown },
}));

vi.mock('./use-shell-requests', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('./use-shell-requests')>();

    return {
        ...actual,
        useShellRequests: () =>
            (shell.requests as ShellRequests | null) ??
            actual.useShellRequests(),
    };
});

vi.mock('@inertiajs/react', async () => {
    const { createElement: element } = await import('react');

    return {
        usePage: () => page,
        Link: ({
            href,
            prefetch: _prefetch,
            ...props
        }: {
            href: string | { url: string };
            prefetch?: boolean;
        }) =>
            element('a', {
                href: typeof href === 'string' ? href : href.url,
                ...props,
            }),
        router: {
            flushAll: () => calls.push('flushAll'),
            post: () => calls.push('post'),
            put: () => calls.push('put'),
            on: () => () => {},
        },
    };
});

const anna: User = {
    id: 1,
    name: 'Anna Andersson',
    email: 'anna@example.com',
    handle: 'Anna',
    avatar: null,
    profile_is_public: false,
    role: 'player',
    email_verified_at: null,
    created_at: '',
    updated_at: '',
};

const thisPage: PageLink = {
    label: 'This page',
    href: { url: '/dev/table', method: 'get' },
};

beforeEach(() => {
    calls.length = 0;
    shell.requests = null;
    page.url = '/settings/profile';
    page.props.auth.user = null;
});

function bar(props: Parameters<typeof PlatformBar>[0]): string {
    return renderToStaticMarkup(createElement(PlatformBar, props));
}

/** The opening tag of the nearest element of that name before the text. */
function tagBefore(markup: string, name: string, text: string): string {
    const start = markup.lastIndexOf(`<${name}`, markup.indexOf(text));

    return markup.slice(start, markup.indexOf('>', start) + 1);
}

it('leads home from one link with the logo, which is named by the wordmark alone', () => {
    const links = [
        ...bar({ user: anna, links: [] }).matchAll(
            new RegExp(`<a[^>]*href="${home.url()}"[^>]*>.*?</a>`, 'g'),
        ),
    ].map(([link]) => link);

    expect(links).toHaveLength(1);
    expect(links[0].match(/<svg[^>]*>/g)).toEqual([
        expect.stringContaining('aria-hidden="true"'),
    ]);
    expect(links[0]).not.toContain('aria-label');
    expect(links[0].replace(/<[^>]*>/g, '')).toBe('Game Room');
});

it('gives a guest language, Log in and the guest menu from 640 px, and only the menu below', () => {
    const markup = bar({ user: null, links: [] });

    expect(tagBefore(markup, 'a', 'Log in')).toMatch(
        /class="[^"]*\bhidden\b[^"]*\bsm:inline-flex\b/,
    );
    expect(tagBefore(markup, 'button', 'Svenska')).toMatch(
        /class="[^"]*\bhidden\b[^"]*\bsm:inline-flex\b/,
    );
    expect(tagBefore(markup, 'button', 'Playing as guest')).not.toMatch(
        /\bhidden\b/,
    );
});

it('marks the current page link, and shows the links from 640 px', () => {
    page.url = '/dev/table?appearance=evening';

    const markup = bar({ user: anna, links: [thisPage] });
    const link = markup.match(/<a[^>]*href="\/dev\/table"[^>]*>This page<\/a>/);

    expect(link?.[0]).toContain('aria-current="page"');
    expect(markup).toMatch(/<nav[^>]*class="[^"]*\bhidden\b[^"]*sm:flex/);
});

it('leaves other page links unmarked', () => {
    const markup = bar({ user: anna, links: [thisPage] });

    expect(markup).not.toContain('aria-current');
});

it('names the menu by the handle, and shows the initial on card stock without a picture', () => {
    const markup = bar({ user: anna, links: [] });

    expect(markup).toContain('aria-label="Menu for Anna"');
    expect(markup).toMatch(
        /<span aria-hidden="true" class="[^"]*\bbg-card-stock\b[^"]*\bsize-8\b[^"]*">A<\/span>/,
    );
});

it('shows the picture of the player in the menu button', () => {
    const markup = bar({
        user: { ...anna, avatar: 'general/die' },
        links: [],
    });

    expect(markup).toMatch(
        /<button[^>]*aria-label="Menu for Anna"[^>]*><span[^>]*>A<span[^>]*\/die\.svg/,
    );
});

it('names the menu by the account name before a handle is chosen', () => {
    expect(bar({ user: { ...anna, handle: null }, links: [] })).toContain(
        'aria-label="Menu for Anna Andersson"',
    );
});

it('keeps the menu button focusable but unpressable while a request runs', () => {
    const markup = renderToStaticMarkup(
        createElement(
            ShellRequestsContext,
            {
                value: {
                    pending: 'logout',
                    failed: null,
                    logOut: () => {},
                    switchLanguage: () => {},
                },
            },
            createElement(PlayerMenu, { user: anna, links: [] }),
        ),
    );
    const button = markup.match(/<button[^>]*>/)?.[0];

    expect(button).toContain('aria-disabled="true"');
    expect(button).not.toMatch(/\sdisabled=""/);
});

it('marks the language button of the bar busy while a request runs, without disabling it', () => {
    const idle = tagBefore(bar({ user: anna, links: [] }), 'button', 'Svenska');

    shell.requests = {
        pending: 'language',
        failed: null,
        logOut: () => {},
        switchLanguage: () => {},
    } satisfies ShellRequests;

    const busy = tagBefore(bar({ user: anna, links: [] }), 'button', 'Svenska');

    expect(idle).not.toContain('aria-disabled');
    expect(busy).toContain('aria-disabled="true"');
    expect(busy).not.toMatch(/\sdisabled=""/);
});

/** Presses log out and both languages from inside the bar. */
function Press(): ReactNode {
    const requests = useShellRequests();

    requests?.switchLanguage('sv');
    requests?.logOut();

    return null;
}

it.each([
    ['a guest', null],
    ['a player', anna],
])('sends nothing from the preview bar of %s', (_name, user) => {
    renderToStaticMarkup(
        createElement(
            PlatformBar,
            { user, links: [thisPage], preview: true },
            createElement(Press),
        ),
    );

    expect(calls).toEqual([]);
});

it('sends from a bar that is not a preview', () => {
    renderToStaticMarkup(
        createElement(
            PlatformBar,
            { user: anna, links: [] },
            createElement(Press),
        ),
    );

    expect(calls).toEqual(['put']);
});

it('frames the page with a skip link, the main content and the legal links', () => {
    page.props.auth.user = anna;

    const markup = renderToStaticMarkup(
        createElement(AppLayout, null, createElement('p', null, 'Content')),
    );

    expect(markup).toMatch(
        /^<div[^>]*><a href="#main"[^>]*>Skip to content<\/a>/,
    );
    expect(markup).toContain('<main id="main" tabindex="-1"');
    expect(markup).toContain('Content');
    expect(markup).toContain('aria-label="Menu for Anna"');
    expect(markup).toContain('v1.2.3.4');

    for (const link of [privacy, terms, credits]) {
        expect(markup).toContain(`href="${link.url()}"`);
    }
});

it('frames the page for a guest too', () => {
    const markup = renderToStaticMarkup(
        createElement(AppLayout, null, createElement('p', null, 'Content')),
    );

    expect(markup).toContain('Playing as guest');
});
