import { describe, expect, it } from 'vite-plus/test';
import { NARROW_FAN, WIDE_FAN, fan } from './fan';

/** Beside the ticket stack at 1024, 1280 and 1440 px. */
const WIDTHS = [520, 660, 820];

describe('the fan on a computer', () => {
    it.each([1, 2, 9])(
        'with %d cards stays inside the width, within the largest step and turn, and in order',
        (count) => {
            for (const width of WIDTHS) {
                const { step, cards } = fan(count, width, WIDE_FAN);
                const turns = cards.map(({ turn }) => turn);

                expect(cards).toHaveLength(count);
                expect((count - 1) * step + WIDE_FAN.card).toBeLessThanOrEqual(
                    width,
                );
                expect(step).toBeLessThanOrEqual(110);
                expect(Math.max(...turns.map(Math.abs))).toBeLessThanOrEqual(9);
                expect(turns).toEqual(turns.toSorted((a, b) => a - b));
                expect(new Set(turns).size).toBe(count);
            }
        },
    );

    it('stands straight in the middle, and falls the same at both ends', () => {
        const { step, cards } = fan(9, 1100, WIDE_FAN);

        expect(step).toBe(110);
        expect(cards[4].turn).toBeCloseTo(0);
        expect(cards[4].drop).toBeCloseTo(0);
        expect(cards[0].turn).toBeCloseTo(-9);
        expect(cards[8].turn).toBeCloseTo(9);
        // 34 is 132 minus 98: what shows of the middle card, and of these.
        expect(cards[0].drop).toBeCloseTo(34, -0.3);
        expect(cards[8].drop).toBeCloseTo(cards[0].drop);
    });

    it('shows 50 px of each of nine cards at 1024 px', () => {
        expect(fan(9, 520, WIDE_FAN).step).toBe(50);
    });

    it('stops at 48 px, where it scrolls instead', () => {
        expect(fan(9, 300, WIDE_FAN).step).toBe(48);
        // Not measured yet.
        expect(fan(9, 0, WIDE_FAN).step).toBe(48);
    });
});

it('is 48 px from card to card and turned at most 4 degrees on a phone', () => {
    const { step, cards } = fan(9, 343, NARROW_FAN);

    expect(step).toBe(48);
    expect(cards[8].turn).toBeCloseTo(4);
    expect(fan(2, 343, NARROW_FAN).step).toBe(48);
});

it('has nothing to lay out in an empty hand', () => {
    expect(fan(0, 520, WIDE_FAN).cards).toEqual([]);
});
