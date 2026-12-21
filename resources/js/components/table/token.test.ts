import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import { Token } from './token';
import type { TokenProps } from './token';

const bonus = { name: 'Bonus', symbol: '+2' };

const onClick = () => {};

function markup(props: TokenProps): string {
    return renderToStaticMarkup(createElement(Token, props));
}

/** The name a screen reader gets. */
function nameOf(props: TokenProps): string | undefined {
    return /aria-label="([^"]*)"/.exec(markup(props))?.[1];
}

it('is a picture with a name when it is only shown', () => {
    expect(markup(bonus)).toMatch(/^<span role="img" aria-label="Bonus"/);
});

it('is a button when it can be pressed', () => {
    expect(markup({ ...bonus, onClick })).toMatch(
        /^<button type="button" aria-label="Bonus"/,
    );
});

it('says that it is selected, earned or spent', () => {
    expect(nameOf({ ...bonus, isSelected: true, onClick })).toBe(
        'Bonus. Selected',
    );
    expect(nameOf({ ...bonus, isEarned: true })).toBe('Bonus. Earned');
    expect(nameOf({ ...bonus, isSpent: true })).toBe('Bonus. Spent');
});

it('leaves only the outline of a spent token, also when the table is shaded', () => {
    const spent = markup({ ...bonus, isSpent: true, isShaded: true });

    expect(spent).not.toMatch(/bg-(enamel|brass|shade)/);
    expect(spent).toContain('border-current');
});

it('never shades the choice', () => {
    const shade = /bg-shade-down[^"]* opacity-0/;

    expect(markup({ ...bonus, isShaded: true })).not.toMatch(shade);
    expect(markup({ ...bonus, isShaded: true, isSelected: true })).toMatch(
        shade,
    );
});

it('does not compile in combinations that cannot be', () => {
    const spent: TokenProps = { ...bonus, isSpent: true };
    // @ts-expect-error What is spent is not picked.
    const picked: TokenProps = { ...bonus, isSpent: true, isSelected: true };
    // @ts-expect-error Nor is it pressed.
    const pressed: TokenProps = { ...bonus, isSpent: true, onClick };
    // @ts-expect-error What a player has earned stays earned.
    const lost: TokenProps = { ...bonus, isSpent: true, isEarned: true };
    // @ts-expect-error A token has a name for a screen reader.
    const nameless: TokenProps = { symbol: '+2' };

    expect([spent, picked, pressed, lost, nameless]).toHaveLength(5);
});
