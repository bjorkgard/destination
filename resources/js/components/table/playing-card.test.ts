import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import { CardPlace, PlayingCard } from './playing-card';
import type { PlayingCardProps } from './playing-card';

const taxi = { name: 'Taxi', symbol: 'T' };

const onClick = () => {};

function markup(props: PlayingCardProps): string {
    return renderToStaticMarkup(createElement(PlayingCard, props));
}

/** The name a screen reader gets. */
function nameOf(props: PlayingCardProps): string | undefined {
    return /aria-label="([^"]*)"/.exec(markup(props))?.[1];
}

it('is a button that says it can be played', () => {
    const card = { ...taxi, count: 2, isPlayable: true, onClick } as const;

    expect(markup(card)).toMatch(/^<button type="button"/);
    expect(markup(card)).not.toContain('aria-disabled');
    expect(nameOf(card)).toBe('Taxi. 2 cards. Can be played');
});

it('stays a button with the reason in its name when it cannot be picked', () => {
    const card = {
        ...taxi,
        note: '1st card only',
        isPlayable: false,
        reason: 'Not after a card',
    } as const;

    expect(markup(card)).toMatch(/^<button type="button"/);
    expect(markup(card)).toContain('aria-disabled="true"');
    expect(markup(card)).not.toMatch(/\sdisabled/);
    expect(nameOf(card)).toBe('Taxi. 1st card only. Not after a card');
});

it('says that it is selected instead of playable, also while it waits', () => {
    expect(
        nameOf({ ...taxi, isSelected: true, isPlayable: true, onClick }),
    ).toBe('Taxi. Selected');
    expect(
        nameOf({
            ...taxi,
            isSelected: true,
            isPlayable: false,
            reason: 'Sending',
        }),
    ).toBe('Taxi. Selected. Sending');
});

it('is a picture with a name when it is only shown', () => {
    expect(markup(taxi)).toMatch(/^<div role="img" aria-label="Taxi"/);
});

it('prints the symbol on card stock and its colour beside it, so that it can be read under the shade', () => {
    expect(markup({ ...taxi, color: '#f25959' })).toMatch(
        />T<\/span><span [^>]*style="background-color:#f25959"><\/span>/,
    );
});

it('says nothing about its front when it lies face down', () => {
    const html = markup({
        isFaceDown: true,
        // What a page without types could still pass.
        ...({ ...taxi, color: 'red', count: 93, note: 'Whole turn' } as object),
        back: 'Back',
    });

    expect(html).toContain('aria-label="Face-down card"');
    expect(html).toContain('Back');
    expect(html).not.toMatch(/Taxi|>T<|93|red|Whole/);
});

it('takes the name of a pile that can be drawn from', () => {
    expect(
        nameOf({
            isFaceDown: true,
            'aria-label': 'Draw from deck',
            isPlayable: false,
            reason: 'No cards left',
        }),
    ).toBe('Draw from deck. No cards left');
});

it('says nothing for a card that loads, and shows the text of an empty place', () => {
    const place = (props: Parameters<typeof CardPlace>[0]) =>
        renderToStaticMarkup(createElement(CardPlace, props));

    expect(place({ isLoading: true })).toContain('aria-hidden="true"');
    expect(place({ children: 'No cards left' })).toContain('No cards left');
});

it('does not compile in combinations that cannot be', () => {
    const inHand: PlayingCardProps = { ...taxi, isPlayable: true, onClick };
    // @ts-expect-error A card that cannot be picked says why.
    const silent: PlayingCardProps = { ...taxi, isPlayable: false };
    // @ts-expect-error A card that can be picked has no reason against it.
    const both: PlayingCardProps = { ...inHand, reason: 'Not your turn' };
    // @ts-expect-error A card that is only shown is not pressed.
    const shown: PlayingCardProps = { ...taxi, onClick };

    const faceDown: PlayingCardProps = { isFaceDown: true };
    // @ts-expect-error A face-down card has no name.
    const named: PlayingCardProps = { isFaceDown: true, name: 'Taxi' };
    // @ts-expect-error Nor a face.
    const faced: PlayingCardProps = { isFaceDown: true, face: 'Taxi' };
    // @ts-expect-error Nor a count.
    const counted: PlayingCardProps = { isFaceDown: true, count: 2 };
    // @ts-expect-error Nor a symbol.
    const marked: PlayingCardProps = { isFaceDown: true, symbol: 'T' };
    // @ts-expect-error Nor a colour.
    const tinted: PlayingCardProps = { isFaceDown: true, color: 'red' };
    // @ts-expect-error Nor a note.
    const noted: PlayingCardProps = { isFaceDown: true, note: 'Whole turn' };
    // @ts-expect-error A pile that can be pressed says what it does.
    const pile: PlayingCardProps = {
        isFaceDown: true,
        isPlayable: true,
        onClick,
    };

    expect([
        silent,
        both,
        shown,
        faceDown,
        named,
        faced,
        counted,
        marked,
        tinted,
        noted,
        pile,
    ]).toHaveLength(11);
});
