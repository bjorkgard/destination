import { createElement } from 'react';
import type { MouseEvent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import { TactileButton } from './tactile-button';
import type { TactileButtonProps } from './tactile-button';

function markup(props: TactileButtonProps): string {
    return renderToStaticMarkup(createElement(TactileButton, props));
}

/** Presses the button as React would, and answers whether the browser may go on, such as sending a form. */
function press(props: TactileButtonProps): boolean {
    const preventDefault = vi.fn();
    const root = TactileButton(props);

    root.props.onClick?.({ preventDefault } as unknown as MouseEvent);

    return preventDefault.mock.calls.length === 0;
}

it('is a button that sends no form unless it is asked to', () => {
    expect(markup({ children: 'Claim' })).toMatch(/^<button type="button"/);
    expect(markup({ children: 'Claim', type: 'submit' })).toMatch(
        /^<button type="submit"/,
    );
});

it('stays in reach of the keyboard while it is disabled', () => {
    const html = markup({ children: 'Claim', isDisabled: true });

    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toMatch(/\sdisabled/);
});

it('keeps its label while it is busy, and says so', () => {
    const html = markup({ children: 'Claim', isBusy: true });

    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('aria-label="Loading"');
    expect(html).toContain('Claim');
    expect(markup({ children: 'Claim' })).not.toContain('Loading');
});

it('ignores a press while it is disabled or busy, also as the button of a form', () => {
    const onClick = vi.fn();

    expect(press({ onClick, type: 'submit' })).toBe(true);
    expect(onClick).toHaveBeenCalledOnce();

    expect(press({ onClick, type: 'submit', isDisabled: true })).toBe(false);
    expect(press({ onClick, type: 'submit', isBusy: true })).toBe(false);
    expect(onClick).toHaveBeenCalledOnce();
});

it('is a link when it has an address', () => {
    const html = markup({ children: 'Rules', href: '/rules' });

    expect(html).toMatch(/^<a /);
    expect(html).toContain('href="/rules"');
    expect(html).not.toContain('type=');
});

it('does not compile as a link that is disabled or busy', () => {
    const link: TactileButtonProps = { href: '/rules' };
    // @ts-expect-error A link is never disabled. Draw a button instead.
    const disabled: TactileButtonProps = { href: '/rules', isDisabled: true };
    // @ts-expect-error Nor is it busy.
    const busy: TactileButtonProps = { href: '/rules', isBusy: true };
    // @ts-expect-error The attribute of the browser would drop the focus.
    const native: TactileButtonProps = { disabled: true };

    expect([link, disabled, busy, native]).toHaveLength(4);
});
