import { createElement, isValidElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { BoardPlaces } from './board-places';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

afterEach(() => vi.restoreAllMocks());

const POSITION: Partial<Match> = {
    outbreaks: 3,
    infectionStep: 4,
    infectionRate: 3,
    playerDeckCount: 24,
    playerDiscard: ['riga', 'porto'],
    infectionDeckCount: 37,
    infectionDiscard: ['prague'],
    pieces: { riga: { moss: 3 } },
};

function markup(changes: Partial<Match> = {}, isInUse = true): string {
    return renderToStaticMarkup(
        createElement(BoardPlaces, {
            table: saved('start', { ...POSITION, ...changes }),
            scale: 0.8,
            isInUse,
            onOpen: () => {},
        }),
    );
}

const names = (html: string) =>
    [...html.matchAll(/<button[^>]* aria-label="([^"]+)"/g)].map(
        ([, name]) => name,
    );

/** What a player reads in the button with this name. */
const textIn = (html: string, name: string) =>
    [...html.matchAll(/<button.*?<\/button>/g)]
        .map(([button]) => button)
        .find((button) => button.includes(`aria-label="${name}`))!
        .replaceAll(/<[^>]*>/g, ' ')
        .replaceAll(/\s+/g, ' ')
        .trim();

describe('the places on the board', () => {
    it('are buttons with the names of the row of numbers', () => {
        expect(names(markup())).toEqual([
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

    it('open the sheet that the number opens', () => {
        const opened: string[] = [];
        const page = createElement(BoardPlaces, {
            table: saved('start', POSITION),
            scale: 0.8,
            isInUse: true,
            onOpen: (sheet) => opened.push(sheet),
        });

        for (const press of pressesIn(page)) {
            press();
        }

        expect(opened).toEqual([
            'tracks',
            'tracks',
            'fevers',
            'fevers',
            'fevers',
            'fevers',
            'player-cards',
            'infection-cards',
        ]);
    });

    it('are only pictures while the row of numbers lies over the board', () => {
        expect(markup({}, true)).not.toContain('inert');
        expect(markup({}, false)).toMatch(/^<section[^>]* inert=""/);
        // The lamp finds the row instead.
        expect(markup({}, true)).toContain('data-lamp="player-cards"');
        expect(markup({}, false)).not.toContain('data-lamp');
    });

    it('show the number of cards and the last used ones', () => {
        const html = markup();

        expect(textIn(html, 'Player cards')).toBe(
            'Player cards 24 Used 2 Porto',
        );
        expect(textIn(html, 'Infection cards')).toBe(
            'Infection 37 Used 1 Prague',
        );
    });

    it('show an event and an epidemic by their kind', () => {
        const top = (card: string) =>
            textIn(markup({ playerDiscard: [card] }), 'Player cards');

        expect(top('forecast')).toMatch(/Used 1 Event$/);
        expect(top('epidemic')).toMatch(/Used 1 Epidemic$/);
    });

    it('have empty frames when no card is used', () => {
        const html = markup({ playerDiscard: [], infectionDiscard: [] });

        expect(textIn(html, 'Player cards')).toBe('Player cards 24 Used 0');
    });

    it('have every step of the two tracks, and a marker on the one now', () => {
        const html = markup();

        expect(textIn(html, 'Outbreaks')).toBe(
            'Outbreaks 0 1 2 3 4 5 6 7 8 Lost 3',
        );
        expect(textIn(html, 'Infection rate')).toBe(
            '2 2 2 3 3 4 4 Infection rate 3',
        );
        expect(html.match(/data-marker/g)).toHaveLength(2);
    });

    it('tell a cured fever by a mark, and an eradicated one by another', () => {
        const html = markup({ cured: ['glass', 'moss'] });

        expect(names(html)).toContain('Moss: 21 left of 24, cured');
        expect(textIn(html, 'Moss')).toBe('21');
        expect(textIn(html, 'Glass: eradicated')).toBe('✕');
        expect(html.match(/data-cured/g)).toHaveLength(2);
    });

    it('ring a fever with one piece left', () => {
        const almost = Object.fromEntries(
            Array.from({ length: 7 }, (_, index) => [
                `city-${index}`,
                { moss: 3 },
            ]),
        );

        expect(markup({ pieces: almost })).not.toContain('data-few');
        expect(
            markup({ pieces: { ...almost, riga: { moss: 2 } } }).match(
                /data-few/g,
            ),
        ).toHaveLength(1);
    });
});

/** What each button would do, in the order of the page. Runs the components with React itself, which keeps the hooks. */
function pressesIn(page: ReactElement): (() => void)[] {
    const presses: (() => void)[] = [];

    vi.spyOn(console, 'error').mockImplementation(() => {});

    const collect = (at: unknown) => {
        if (Array.isArray(at)) {
            at.forEach(collect);
        } else if (isValidElement<Record<string, unknown>>(at)) {
            if (typeof at.props.onClick === 'function') {
                presses.push(at.props.onClick as () => void);
            } else {
                collect(at.props.children);
            }
        }
    };
    const Reader = () => {
        collect(
            (page.type as (props: unknown) => unknown)(page.props) as unknown,
        );

        return null;
    };

    renderToStaticMarkup(createElement(Reader));

    return presses;
}
