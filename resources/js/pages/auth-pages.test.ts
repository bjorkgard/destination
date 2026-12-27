// Added by /gstack-ship coverage audit.
import { createElement } from 'react';
import type { FunctionComponent, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import AttachGames from './auth/attach-games';
import ConfirmPassword from './auth/confirm-password';
import ForgotPassword from './auth/forgot-password';
import Login from './auth/login';
import Register from './auth/register';
import ResetPassword from './auth/reset-password';
import TwoFactorChallenge from './auth/two-factor-challenge';

const { server } = vi.hoisted(() => ({
    server: { errors: {} as Record<string, string> },
}));

// The form as the server left it: refused, with these messages.
vi.mock('@inertiajs/react', () => ({
    Form: ({ children }: { children: (form: object) => ReactNode }) =>
        createElement(
            'form',
            null,
            children({ errors: server.errors, processing: false }),
        ),
    Head: () => null,
    Link: () => null,
    router: {},
    setLayoutProps: () => {},
    usePage: () => ({ props: { locale: 'en' } }),
}));

vi.mock('@laravel/passkeys/react', () => ({
    usePasskeyVerify: () => ({ isSupported: false }),
}));

beforeEach(() => {
    server.errors = {};
});

const render = <Props extends object>(
    page: FunctionComponent<Props>,
    props: Props,
) => renderToStaticMarkup(createElement(page, props));

// Value: protects=each refused field shows its message and is marked wrong; fails_when=a page passes another field's
// error, or drops the control's aria links; why_new=sheet-field.test.ts covers the field, not the pages' wiring;
// seam=none; no_claim=Inertia's Form is mocked, so no request and no focus
it.each<[string, () => string, string[]]>([
    [
        'log in',
        () => render(Login, { canResetPassword: true }),
        ['email', 'password'],
    ],
    [
        'register',
        () => render(Register, { passwordRules: '', avatars: [] }),
        ['name', 'email', 'handle', 'password', 'password_confirmation'],
    ],
    ['forgot password', () => render(ForgotPassword, {}), ['email']],
    [
        'reset password',
        () =>
            render(ResetPassword, {
                token: 't',
                email: 'a@example.com',
                passwordRules: '',
            }),
        ['email', 'password', 'password_confirmation'],
    ],
    ['confirm password', () => render(ConfirmPassword, {}), ['password']],
    ['two factor', () => render(TwoFactorChallenge, {}), ['code']],
])('puts each error of %s on its own field', (_name, page, fields) => {
    server.errors = Object.fromEntries(
        fields.map((field) => [field, `Wrong ${field}.`]),
    );

    const html = page();

    for (const field of fields) {
        const control = html.match(
            new RegExp(`<input[^>]*\\sid="${field}"[^>]*>`),
        )?.[0];

        expect(control).toContain('aria-invalid="true"');
        expect(control).toContain(`${field}-error`);
        expect(html).toMatch(
            new RegExp(`id="${field}-error"[^>]*>.*?Wrong ${field}\\.<`),
        );
    }
});

// Value: protects=declining or attaching names only the games this page showed, all ticked at first;
// fails_when=a form loses the listed[] inputs or the boxes start unticked; why_new=AttachGuestGamesTest posts
// listed[] itself and never renders the page; seam=none; no_claim=not the submitted request
it('sends the listed games with both answers, all ticked at first', () => {
    const game = {
        date: '2026-12-01',
        name: 'Anna',
        players: 2,
        placement: null,
        hasWon: null,
        isFinished: false,
    };

    const forms = render(AttachGames, {
        games: [
            { id: 'a', ...game },
            { id: 'b', ...game },
        ],
    }).match(/<form>.*?<\/form>/g)!;

    expect(forms).toHaveLength(2);

    for (const form of forms) {
        expect(form.match(/name="listed\[\]" value="[ab]"/g)).toHaveLength(2);
    }

    expect(forms[0].match(/name="games\[\]"[^>]*checked=""/g)).toHaveLength(2);
    expect(forms[1]).not.toContain('games[]');
});

// Value: protects=a co-op match says won or lost and a ranked one its place; fails_when=hasWon is ignored or a lost
// team is shown a place; why_new=AttachGuestGamesTest checks the props, not the text; seam=none; no_claim=not Swedish
it.each([
    [{ placement: null, hasWon: true }, 'Finished, won'],
    [{ placement: null, hasWon: false }, 'Finished, lost'],
    [{ placement: null, hasWon: null }, 'Finished'],
    [{ placement: 2, hasWon: null }, 'Finished, 2nd place'],
])('says how the match %o ended', (result, status) => {
    const html = render(AttachGames, {
        games: [
            {
                id: 'a',
                date: '2026-12-01',
                name: 'Anna',
                players: 2,
                isFinished: true,
                ...result,
            },
        ],
    });

    expect(html).toContain(` · ${status}</span>`);
});
