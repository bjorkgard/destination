import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { MARK } from '@/components/table/marks';
import { setLocaleFrom } from '@/lib/i18n';
import type { VehicleType } from '@/types/game';
import type { TableLayout } from '../../lib/table-layout';
import { Hand } from './hand';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function markup(
    cards: VehicleType[],
    {
        drawn = [],
        paying = null,
        layout = 'wide',
    }: {
        drawn?: VehicleType[];
        paying?: VehicleType[] | null;
        layout?: TableLayout;
    } = {},
): string {
    return renderToStaticMarkup(
        createElement(Hand, { cards, drawn, paying, layout }),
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
    const cards = cardsOf(markup(['5', '5', 'ferry'], { drawn: ['5'] }));
    // Only the class of the ring is checked, as a card has no other ring.
    const [ring] = MARK.split(' ').slice(1);

    expect(cards['5']).toContain(ring);
    expect(cards.ferry).not.toContain(ring);
});

it.each(['wide', 'side', 'phone'] as const)(
    'is a list with one name on %s',
    (layout) => {
        expect(markup(['5'], { layout })).toMatch(
            /<ul[^>]* aria-label="Your cards \(1\)"/,
        );
        expect(markup(['5'], { layout }).match(/Your cards/g)).toHaveLength(1);
    },
);

describe('with the lamp down on a choice', () => {
    const isShaded = (card: string) =>
        !/bg-shade-down[^"]*opacity-0/.test(card);

    it('keeps the cards that pay clear and shades the others', () => {
        const cards = cardsOf(
            markup(['5', '1', 'taxi'], { paying: ['5', 'taxi'] }),
        );

        expect(isShaded(cards['1'])).toBe(true);
        expect(isShaded(cards['5'])).toBe(false);
        expect(isShaded(cards.taxi)).toBe(false);
    });

    it('shades every card when none pays', () => {
        const cards = cardsOf(markup(['5', '1'], { paying: [] }));

        expect(Object.values(cards).every(isShaded)).toBe(true);
    });

    it('shades nothing while nothing is picked', () => {
        const cards = cardsOf(markup(['5', '1']));

        expect(Object.values(cards).some(isShaded)).toBe(false);
    });
});

it('shows a dashed place when it is empty', () => {
    expect(markup([])).toMatch(
        /<li[^>]*><div[^>]*border-dashed[^>]*>No cards<\/div><\/li>/,
    );
    expect(markup([])).not.toContain('data-card');
});
