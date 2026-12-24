import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import PasswordInput from '@/components/password-input';
import { SheetField } from './sheet-field';
import type { SheetFieldProps } from './sheet-field';

function markup(
    props: Partial<SheetFieldProps>,
    control: typeof PasswordInput | 'input' = 'input',
): string {
    return renderToStaticMarkup(
        createElement(SheetField, {
            id: 'secret',
            label: 'Secret',
            children: (field) => createElement(control, field),
            ...props,
        }),
    );
}

/** The opening tag of the control. */
function control(html: string): string {
    return html.match(/<input[^>]*>/)![0];
}

it.each([
    ['a plain input', 'input' as const],
    ['a password input', PasswordInput],
])('links the label, the help and the error to %s', (_name, element) => {
    const html = markup({ help: 'At least 8', error: 'Too short' }, element);

    expect(html).toMatch(/<label[^>]*for="secret"[^>]*>Secret<\/label>/);
    expect(control(html)).toContain('id="secret"');
    expect(control(html)).toContain('aria-invalid="true"');
    expect(control(html)).toContain(
        'aria-describedby="secret-help secret-error"',
    );
    expect(html).toMatch(/<p[^>]*id="secret-help"[^>]*>At least 8<\/p>/);
    expect(html).toMatch(
        /<p[^>]*id="secret-error"[^>]*>.*Too short<\/span><\/p>/,
    );
});

it('shows an error by more than its colour', () => {
    expect(markup({ error: 'Too short' })).toMatch(
        /<p[^>]*id="secret-error"[^>]*><svg[^>]*aria-hidden="true"/,
    );
});

it('has nothing extra without help and error', () => {
    const html = markup({});

    expect(html).not.toContain('<p');
    expect(html).not.toContain('<svg');
    // The class names speak of aria-invalid too.
    expect(control(html)).not.toMatch(/\saria-(invalid|describedby)=/);
});

it('names only the help while there is no error', () => {
    const html = markup({ help: 'At least 8' });

    expect(control(html)).toContain('aria-describedby="secret-help"');
    expect(html).not.toContain('secret-error');
});

it('lets the keyboard reach the button that shows a password', () => {
    const button = markup({}, PasswordInput).match(/<button[^>]*>/)![0];

    expect(button).toContain('aria-label="Show password"');
    expect(button).not.toContain('tabindex');
});
