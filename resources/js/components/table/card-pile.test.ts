import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import { CardPile } from './card-pile';

function markup(
    count: number,
    props: Partial<Parameters<typeof CardPile>[0]> = {},
): string {
    return renderToStaticMarkup(
        createElement(CardPile, {
            label: 'Used',
            count,
            ...props,
            children: 'top card',
        }),
    );
}

const edgesOf = (html: string) => html.match(/data-edge/g)?.length ?? 0;

describe('a pile of cards', () => {
    it.each([
        [1, 1],
        [4, 1],
        [5, 2],
        [48, 12],
        [100, 14],
    ])('of %i shows %i edges under its top card', (count, edges) => {
        expect(edgesOf(markup(count))).toBe(edges);
        expect(markup(count)).toContain('top card');
    });

    it.each([
        [1, 1],
        [9, 1],
        [12, 2],
        [38, 4],
        [48, 5],
        [100, 5],
    ])('of %i shows %i edges where only 5 have room', (count, edges) => {
        expect(edgesOf(markup(count, { mostEdges: 5 }))).toBe(edges);
    });

    it.each([
        [28, 5],
        [10, 2],
        [1, 1],
        [0, 0],
    ])('of %i shows %i edges where 28 are full', (count, edges) => {
        expect(edgesOf(markup(count, { mostEdges: 5, fullCount: 28 }))).toBe(
            edges,
        );
    });

    it('has a number over it that makes the line of its name no higher', () => {
        expect(markup(9)).toMatch(
            /<span class="[^"]*\bleading-none\b[^"]*">9</,
        );
    });

    it('has its name and number over it, beside it for the eye only, or not at all', () => {
        const over = markup(9);

        expect(markup(9, { labelPlace: 'over' })).toBe(over);
        expect(over).toMatch(/Used.*9.*top card/);
        expect(over).not.toContain('aria-hidden');
        // The card beside it says both to a screen reader.
        expect(markup(9, { labelPlace: 'beside' })).toMatch(
            /<span aria-hidden="true"[^>]*><span>Used<\/span><span[^>]*>9<\/span><\/span>.*top card/,
        );
        expect(
            markup(9, { labelPlace: 'none' }).replaceAll(/<[^>]*>/g, ''),
        ).toBe('top card');
    });

    it('that is empty is its printed place, with its name and number', () => {
        const html = markup(0);

        expect(edgesOf(html)).toBe(0);
        expect(html).not.toContain('top card');
        expect(html.replaceAll(/<[^>]*>/g, ' ')).toMatch(/^\s*Used\s+0\s*$/);
    });

    it('lies straight, and slightly turned when its cards are used', () => {
        expect(markup(9)).not.toContain('rotate:');
        expect(markup(9, { isUsed: true })).toContain('rotate:');
    });
});
