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

function markup(
    changes: Partial<Match> = {},
    isInUse = true,
    picture: string | null = null,
): string {
    return renderToStaticMarkup(
        createElement(BoardPlaces, {
            table: saved('start', { ...POSITION, ...changes }),
            scale: 0.8,
            picture,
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

/** The button of the player cards, as markup. */
const playerCards = (html: string) =>
    /<button[^>]*aria-label="Player cards.*?<\/button>/.exec(html)![0];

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
            picture: null,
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

    it('have the painted map on a used city card, and the drawing on a used event', () => {
        const pictures = (changes: Partial<Match>) =>
            [...markup(changes).matchAll(/data-picture="([^"]+)"/g)].map(
                ([, name]) => name,
            );

        expect(pictures({})).toEqual(['porto', 'prague']);
        expect(pictures({ playerDiscard: ['forecast'] })).toEqual([
            'forecast',
            'prague',
        ]);
        expect(pictures({ playerDiscard: ['epidemic'] })).toEqual(['prague']);
        // Only the infection card is green, with a dark edge.
        expect(markup().match(/data-tint/g)).toHaveLength(1);
        expect(markup({ infectionDiscard: [] })).not.toContain('data-tint');
        expect(
            [
                ...markup().matchAll(
                    /class="[^"]* (bg-key|bg-card-stock)"><span.*?data-picture="([^"]+)"/g,
                ),
            ].map(([, stock, card]) => [card, stock]),
        ).toEqual([
            ['porto', 'bg-card-stock'],
            ['prague', 'bg-key'],
        ]);
    });

    it('have the large mark on a used event, under a drawing that lets it through until it is there', () => {
        const used = (card: string) =>
            playerCards(markup({ playerDiscard: [card] }));

        expect(used('forecast')).toMatch(
            /class="[^"]*size-\[1\.6em\] max-h-3\/4".*<span[^>]*data-picture="forecast"[^>]*\bbg-transparent\b/,
        );
        expect(used('epidemic')).toContain('size-[1.6em]');
        expect(used('porto')).not.toContain('size-[1.6em]');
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
        expect(html.match(/data-cured/g)).toHaveLength(1);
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

describe('the markers and vials', () => {
    const withPicture = (changes: Partial<Match> = {}) =>
        markup(changes, true, '/objects.avif');
    /** Each object without its shadow, which comes before it. */
    const objects = (html: string) => [
        ...new Set(
            [...html.matchAll(/data-art="([^"]+)"/g)].map(([, name]) => name),
        ),
    ];

    it('are objects of the sheet when its picture is there', () => {
        const html = withPicture();

        expect(objects(html)).toEqual([
            'marker-outbreaks',
            'marker-rate',
            'vial-ember',
            'vial-glass',
            'vial-moss',
            'vial-static',
        ]);
        // Each has its shadow.
        expect(html.match(/data-art=/g)).toHaveLength(12);
        expect(html.match(/url\(#object-edge\)/g)).toHaveLength(6);
    });

    it('show a full vial for a fever that is cured or eradicated', () => {
        expect(objects(withPicture({ cured: ['glass', 'moss'] }))).toEqual([
            'marker-outbreaks',
            'marker-rate',
            'vial-ember',
            'vial-glass-full',
            'vial-moss-full',
            'vial-static',
        ]);
    });

    it('are drawings without the picture, and in forced colours', () => {
        const drawn = (html: string) => html.match(/data-stand-in/g);

        expect(objects(markup())).toEqual([]);
        expect(drawn(markup())).toHaveLength(6);
        expect(markup()).not.toMatch(/class="[^"]*hidden[^"]*" data-stand-in/);

        const html = withPicture();

        expect(drawn(html)).toHaveLength(6);
        expect(
            html.match(/class="hidden forced-colors:inline" data-stand-in/g),
        ).toHaveLength(6);
        expect(html.match(/ class="forced-colors:hidden"/g)).toHaveLength(6);
    });

    it('have the same names and numbers, as text, with and without the picture', () => {
        const [flat, solid] = [markup(), withPicture()];

        expect(names(solid)).toEqual(names(flat));

        for (const name of ['Outbreaks', 'Infection rate', 'Moss', 'Ember']) {
            expect(textIn(solid, name)).toBe(textIn(flat, name));
        }

        expect(textIn(solid, 'Outbreaks')).toMatch(/ Lost 3$/);
    });

    it('dim the vial of an eradicated fever only, and not its symbol', () => {
        const html = withPicture({ cured: ['glass', 'moss'] });
        const dimmed = [...html.matchAll(/<button.*?<\/button>/g)]
            .map(([button]) => button)
            .filter((button) => button.includes('data-gone'));

        expect(dimmed).toHaveLength(1);
        expect(names(dimmed[0])).toEqual(['Glass: eradicated']);

        const alone = (html: string) =>
            html.match(/<g opacity="0.4" data-gone="">.*<\/g>/)?.[0];

        expect(alone(dimmed[0])).toContain('data-art="vial-glass-full"');
        expect(alone(dimmed[0])).not.toContain('style="color:');
        expect(dimmed[0]).toContain('style="color:');
    });

    it.each([0, 1, 2, 3, 4, 5, 6, 7, 8])(
        'have the marker on the place of %i outbreaks',
        (outbreaks) => {
            const html = withPicture({ outbreaks });
            const [, x, y] = html.match(
                new RegExp(
                    `<text x="([^"]+)" y="([^"]+)"[^>]*>${outbreaks}</text>`,
                ),
            )!;

            expect(html.split('data-marker=""')[1]).toMatch(
                `translate(${x} ${y})`,
            );
        },
    );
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
