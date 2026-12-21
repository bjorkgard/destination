import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import { Die } from './die';
import type { DieProps } from './die';
import { isNewRoll } from './die-roll';

function markup(props: DieProps): string {
    return renderToStaticMarkup(createElement(Die, props));
}

/** The name a screen reader gets. */
function nameOf(props: DieProps): string | undefined {
    return /aria-label="([^"]*)"/.exec(markup(props))?.[1];
}

describe('isNewRoll', () => {
    const shown = { value: 4, rollId: 1 } as const;

    it('waits until a value arrives', () => {
        expect(isNewRoll(shown, { value: null, rollId: 2 })).toBe(false);
        expect(isNewRoll(shown, { value: 5, rollId: 2 })).toBe(true);
    });

    it('rolls to the same value again when the roll is new', () => {
        expect(isNewRoll(shown, { value: 4, rollId: 2 })).toBe(true);
    });

    it('stands still while nothing is new', () => {
        expect(isNewRoll(shown, { value: 4, rollId: 1 })).toBe(false);
    });

    it('rolls to the first value, and to a value that replaces another', () => {
        expect(
            isNewRoll({ value: null, rollId: 1 }, { value: 4, rollId: 1 }),
        ).toBe(true);
        expect(isNewRoll(shown, { value: 5, rollId: 1 })).toBe(true);
    });
});

it('says its number, and that it has none before the first roll', () => {
    expect(markup({ value: 4, rollId: 1 })).toMatch(
        /^<div role="img" aria-label="The die shows 4"/,
    );
    expect(nameOf({ value: null, rollId: 1 })).toBe('The die is not rolled');
});

it('is a button that says what it does when it can be pressed', () => {
    const die = { value: 4, rollId: 1, onClick: () => {} } as const;

    expect(markup(die)).toMatch(/^<button type="button"/);
    expect(nameOf(die)).toBe('Roll the die. The die shows 4');
});

it('stays a button in reach of the keyboard while it cannot be rolled', () => {
    const html = markup({
        value: 4,
        rollId: 1,
        onClick: () => {},
        isDisabled: true,
    });

    expect(html).toMatch(/^<button type="button" aria-disabled="true"/);
    expect(html).not.toMatch(/\sdisabled/);
    expect(html).toContain('aria-label="Roll the die. The die shows 4"');
});

it('does not compile in combinations that cannot be', () => {
    // @ts-expect-error A die has six sides.
    const seven: DieProps = { value: 7, rollId: 1 };
    // @ts-expect-error Without a roll the same value twice would stand still.
    const noRoll: DieProps = { value: 4 };
    // @ts-expect-error The die names itself after its number.
    const named: DieProps = { value: 4, rollId: 1, 'aria-label': 'Five' };
    // @ts-expect-error Nothing but pips is printed on it.
    const filled: DieProps = { value: 4, rollId: 1, children: '4' };
    // @ts-expect-error A die that nobody rolls has nothing to turn off.
    const shown: DieProps = { value: 4, rollId: 1, isDisabled: true };

    expect([seven, noRoll, named, filled, shown]).toHaveLength(5);
});
