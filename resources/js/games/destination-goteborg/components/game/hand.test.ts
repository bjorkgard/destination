import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it } from 'vite-plus/test';
import { MARK } from '@/components/table/marks';
import { setLocaleFrom } from '@/lib/i18n';
import type { VehicleType } from '@/types/game';
import { Hand } from './hand';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function markup(cards: VehicleType[], drawn: VehicleType[] = []): string {
    return renderToStaticMarkup(
        createElement(Hand, { cards, drawn, isWide: true }),
    );
}

/** The markup of each card, by its type. */
function cardsOf(html: string): Record<string, string> {
    return Object.fromEntries(
        html
            .split('<li')
            .slice(1)
            .map((card) => [/data-card="(\w+)"/.exec(card)![1], card]),
    );
}

const nameOf = (card: string) => /aria-label="([^"]*)"/.exec(card)![1];

it('shows only the types you hold, always in the same order, each with its name and count', () => {
    const cards = cardsOf(markup(['taxi', 'bike', '3', 'bike', '1']));

    expect(Object.values(cards).map(nameOf)).toEqual([
        'Line 1. 1 card',
        'Line 3. 1 card',
        'Bike. 2 cards',
        'Taxi. 1 card',
    ]);
});

it('prints the number, or the sign, and the count on every card', () => {
    const cards = cardsOf(markup(['5', '5', 'ferry']));

    expect(cards['5']).toMatch(/>2<\/span>.*<span>5<\/span>/);
    expect(cards.ferry).toMatch(/>1<\/span>.*<svg[^>]*lucide-ship/);
});

it('marks the cards drawn since the last move', () => {
    const cards = cardsOf(markup(['5', '5', 'ferry'], ['5']));
    // Only the class of the ring is checked, as a card has no other ring.
    const [ring] = MARK.split(' ').slice(1);

    expect(cards['5']).toContain(ring);
    expect(cards.ferry).not.toContain(ring);
});

it('is named once: by the list, or by the heading over it', () => {
    const headed = renderToStaticMarkup(
        createElement(Hand, {
            cards: ['5'],
            drawn: [],
            isWide: true,
            headingId: 'heading',
        }),
    );

    expect(markup(['5'])).toMatch(/<ul aria-label="Your cards \(1\)"/);
    expect(headed).not.toContain('Your cards');
});

it('shows a dashed place when it is empty', () => {
    expect(markup([])).toMatch(/border-dashed[^>]*>No cards</);
    expect(markup([])).not.toContain('<li');
});
