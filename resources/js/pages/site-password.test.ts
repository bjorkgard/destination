import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import type { VisitError } from '@/hooks/use-visit';
import SitePassword from './site-password';

const { visit } = vi.hoisted(() => ({ visit: { error: null as unknown } }));

vi.mock('@/hooks/use-visit', () => ({
    useVisit: () => ({ visit: () => {}, pending: null, error: visit.error }),
}));

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    Link: () => createElement('a', { href: '/' }),
    router: {},
    usePage: () => ({
        component: 'site-password',
        props: { name: 'Game Room', locale: 'en' },
    }),
}));

beforeEach(() => {
    visit.error = null;
});

const page = () => renderToStaticMarkup(createElement(SitePassword));

it('has no link, since every address leads back here until the password is right', () => {
    expect(page()).not.toMatch(/<a[\s>]/);
});

it('names the place, offers the other language and asks for the password', () => {
    const html = page();

    expect(html).toMatch(/<header.*Game Room.*Svenska.*<\/header>/);
    expect(html).toMatch(/<main.*<h1[^>]*>This game is in testing<\/h1>/);
    expect(html).toMatch(/<label[^>]*for="site-password"/);
    expect(html).toMatch(/<input[^>]*name="password"/);
});

it('no longer has the look of the game', () => {
    expect(page()).not.toMatch(/class="([^"]*\s)?game[\s"]/);
});

// Added by /gstack-ship coverage audit.
// Value: protects=a wrong password is said at the field, any other failure above the button, never both;
// fails_when=the rejected/failed branch is swapped or dropped; why_new=no test gave this page an error; seam=none;
// no_claim=useVisit is mocked, and focus moving to the field is not covered
it.each<[VisitError, string]>([
    [
        { kind: 'rejected', messages: { password: 'Wrong password' } },
        'Wrong password',
    ],
    [{ kind: 'limited' }, 'Too many tries. Wait a minute and try again.'],
])('says once why the password did not get in: %o', (error, text) => {
    visit.error = error;

    const html = page();
    const isFieldError = error.kind === 'rejected';

    expect(html).toContain(text);
    expect(html.match(/text-danger-text"/g)).toHaveLength(1);
    expect(html.includes('id="site-password-error"')).toBe(isFieldError);
    expect(html.includes('role="alert"')).toBe(!isFieldError);
});
