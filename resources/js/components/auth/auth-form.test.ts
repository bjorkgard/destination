import { createElement } from 'react';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { AuthForm, FormFailure, firstWrongField } from './auth-form';

type Callbacks = {
    onStart: (visit: object) => void;
    onHttpException: (response: {
        status: number;
        headers: Record<string, string>;
    }) => boolean | void;
    onNetworkError: () => boolean | void;
};

const { form } = vi.hoisted(() => ({ form: { props: null as unknown } }));

vi.mock('@inertiajs/react', () => ({
    Form: (props: unknown) => {
        form.props = props;

        return null;
    },
}));

const failure = (kind: ComponentProps<typeof FormFailure>['kind']) =>
    renderToStaticMarkup(createElement(FormFailure, { kind }));

it.each([
    ['expired', 'This page has been open too long. Load it again to continue.'],
    ['limited', 'Too many tries. Wait a minute and try again.'],
    ['forbidden', 'Something went wrong. Try again.'],
    ['server', 'Something went wrong. Try again.'],
    ['offline', 'No connection. Try again.'],
    ['unconfirmed', 'No connection. Try again.'],
] as const)('says what happened when the failure is %s', (kind, text) => {
    expect(failure(kind)).toMatch(/<p[^>]*role="alert"/);
    expect(failure(kind)).toContain(text);
});

it('offers to load the page again only when it has expired', () => {
    // Not a button that sends the form it stands in.
    expect(failure('expired')).toMatch(/<button type="button".*Load</);
    expect(failure('limited')).not.toContain('<button');
    expect(failure('offline')).not.toContain('<button');
});

it('says nothing while nothing has failed', () => {
    expect(failure(null)).toBe('');
});

it('stops the pop-up of a failed request', () => {
    renderToStaticMarkup(createElement(AuthForm, { children: () => null }));

    const { onHttpException, onNetworkError } = form.props as Callbacks;

    expect(onHttpException({ status: 500, headers: {} })).toBe(false);
    expect(onNetworkError()).toBe(false);
});

it('tells the page when the request starts', () => {
    const onStart = vi.fn();
    const visit = {};

    renderToStaticMarkup(
        createElement(AuthForm, { onStart, children: () => null }),
    );
    (form.props as Callbacks).onStart(visit);

    expect(onStart).toHaveBeenCalledExactlyOnceWith(visit);
});

it('finds the first wrong field in the order of the form, not of the errors', () => {
    const [name, email, password] = [
        { name: 'name' },
        { name: 'email' },
        { name: 'password' },
    ];

    expect(
        firstWrongField([name, email, password], ['password', 'email']),
    ).toBe(email);
});

it('finds the first choice of the avatars', () => {
    const meeple = { name: 'avatar', value: 'general/meeple' };
    const die = { name: 'avatar', value: 'general/die' };

    expect(firstWrongField([{ name: 'handle' }, meeple, die], ['avatar'])).toBe(
        meeple,
    );
});

it('finds nothing when no field is wrong, or the wrong one is not on the page', () => {
    const fields = [{ name: 'email' }, { name: '' }];

    expect(firstWrongField(fields, [])).toBeUndefined();
    expect(firstWrongField(fields, ['token'])).toBeUndefined();
});
