import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { StateOfWorld } from './state-of-world';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function markup(changes: Partial<Match> = {}): string {
    return renderToStaticMarkup(
        createElement(StateOfWorld, {
            ...saved('start', { pieces: {}, ...changes }),
            isShaded: false,
            onOpen: () => {},
        }),
    );
}

const names = (html: string) =>
    [...html.matchAll(/<button[^>]* aria-label="([^"]+)"/g)].map(
        ([, name]) => name,
    );

describe('the state of the world', () => {
    it('is a button for each number, with its meaning in words', () => {
        const html = markup({
            outbreaks: 3,
            infectionStep: 4,
            infectionRate: 3,
            playerDeckCount: 24,
            playerDiscard: ['riga', 'porto'],
            infectionDeckCount: 37,
            infectionDiscard: ['riga'],
            pieces: { riga: { moss: 3 } },
        });

        expect(names(html)).toEqual([
            // Together, and from 1435 px on each side of the board.
            'Outbreaks: 3 of 8. Infection rate: 3',
            'Outbreaks: 3 of 8',
            'Infection rate: 3',
            'Ember: 24 left of 24, not cured',
            'Glass: 24 left of 24, not cured',
            'Moss: 21 left of 24, not cured',
            'Static: 24 left of 24, not cured',
            'Player cards: 24 left, 2 used',
            'Infection cards: 37 left, 1 used',
        ]);
    });

    it('tells cured and eradicated in words and by a sign', () => {
        const html = markup({
            cured: ['glass', 'moss'],
            pieces: { riga: { moss: 3 } },
        });

        expect(names(html)).toContain('Glass: eradicated');
        expect(names(html)).toContain('Moss: 21 left of 24, cured');
        expect(html).toContain('✕');
        expect(html).toContain('✓');
    });

    it('rings a fever with one piece left', () => {
        const almost = Object.fromEntries(
            Array.from({ length: 7 }, (_, index) => [
                `city-${index}`,
                { moss: 3 },
            ]),
        );

        expect(markup({ pieces: almost })).not.toContain('data-few');
        expect([
            ...markup({
                pieces: { ...almost, riga: { moss: 2 } },
            }).matchAll(/data-few/g),
        ]).toHaveLength(1);
    });

    it('has every place of the two tracks, and marks the one now', () => {
        const html = markup({ outbreaks: 3, infectionStep: 4 });
        const places = [
            ...html.matchAll(/<li( data-now="")?[^>]*>([^<]+)<\/li>/g),
        ].map(([, now, text]) => (now ? `[${text}]` : text));

        expect(places.join(' ')).toBe('0 1 2 [3] 4 5 6 7 8 ! 2 2 2 [3] 3 4 4');
    });
});
