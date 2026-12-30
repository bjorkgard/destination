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

type Props = Partial<Parameters<typeof StateOfWorld>[0]>;

function markup(changes: Partial<Match> = {}, props: Props = {}): string {
    return renderToStaticMarkup(
        createElement(StateOfWorld, {
            ...saved('start', { pieces: {}, ...changes }),
            isShaded: false,
            onOpen: () => {},
            ...props,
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
            'Outbreaks: 3 of 8. Infection rate: 3',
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

    it('has the mark of the lamp only while the player cards are not on the board', () => {
        expect(markup()).toContain('data-lamp="player-cards"');
        expect(markup({}, { isOnBoard: true })).not.toContain('data-lamp');
    });
});
