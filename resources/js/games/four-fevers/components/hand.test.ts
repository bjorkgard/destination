import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { Hand } from './hand';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function markup(
    name: string,
    { cards, chosen = [] }: { cards?: string[]; chosen?: string[] } = {},
): string {
    const table = saved(name);
    const { match } = table;
    const seats: Match['seats'] = match.seats.map((seat, index) =>
        index === match.seat && cards ? { ...seat, cards } : seat,
    );

    return renderToStaticMarkup(
        createElement(Hand, {
            table: { ...table, match: { ...match, seats } },
            chosen,
            isShaded: false,
            onPress: () => {},
            onOpenRole: () => {},
        }),
    );
}

const names = (html: string) =>
    [...html.matchAll(/<button[^>]* aria-label="([^"]+)"/g)].map(
        ([, name]) => name,
    );

describe('the hand', () => {
    it('is a group with its limit, the role card first and the cards by fever', () => {
        const { match } = saved('start');
        const html = markup('start', {
            cards: ['airlift', 'goteborg', 'riga', 'alexandria'],
        });
        const [role, ...cards] = names(html);

        expect(html).toContain('<section aria-label="Your cards (4 of 7)"');
        expect(role).toBe('Your role: Quarantine Specialist');
        expect(cards.at(-1)).toBe('Event, Airlift');
        expect(cards).toContain(
            `${title(match.fevers.europe)}, Göteborg. Your city`,
        );
        expect(cards).toContain(`${title(match.fevers.europe)}, Riga`);
        // Those of one fever lie together.
        expect(
            Math.abs(
                cards.findIndex((name) => name.includes('Riga')) -
                    cards.findIndex((name) => name.includes('Göteborg')),
            ),
        ).toBe(1);
    });

    it('says in words that an event can be played', () => {
        expect(names(markup('turn-of-bot'))).toContain(
            'Event, One Quiet Night. Can be played',
        );
    });

    it('has a check mark on what is chosen, and says that it is pressed', () => {
        const html = markup('start', { chosen: ['houston'] });
        const [pressed] = [
            ...html.matchAll(/<button[^>]*aria-pressed="true".*?<\/button>/g),
        ].map(([button]) => button);

        expect(pressed).toContain('Houston');
        expect(pressed).toContain('data-check');
        expect([...html.matchAll(/data-check/g)]).toHaveLength(1);
    });

    it('has the stored event on the role card, and last in the hand where that card does not lie', () => {
        const html = markup('stored-event');
        const airlift = names(html).filter((name) => name.includes('Airlift'));

        expect(airlift).toEqual([
            'Event, Airlift. On your role card. Can be played',
            'Event, Airlift. On your role card. Can be played',
        ]);
        // The limit counts only the hand.
        expect(html).toContain('Your cards (1 of 7)');
    });

    it('has a picture under each name, only where the cards lie side by side', () => {
        const html = markup('start', { cards: ['riga', 'airlift'] });
        const cards = html.slice(html.indexOf('data-part="cards"'));
        const pictures = [
            ...cards.matchAll(
                /<span aria-hidden="true" data-picture="([^"]+)" class="([^"]+)"/g,
            ),
        ];

        expect(pictures.map(([, name]) => name)).toEqual(['riga', 'airlift']);

        for (const [, , classes] of pictures) {
            expect(classes.split(' ')).toContain('hidden');
            expect(classes).toContain(
                'four-fevers-wide:min-[89.6875rem]:block',
            );
        }

        // Nine cards lie in two rows.
        expect(
            markup('start', {
                cards: [
                    'riga',
                    'porto',
                    'cebu',
                    'hanoi',
                    'dakar',
                    'accra',
                    'tunis',
                    'perth',
                    'airlift',
                ],
            }),
        ).not.toMatch(/data-picture="(?!quarantine-specialist)/);
    });

    it('has the pawn, the symbol and the portrait on the role card, where a stored event takes the place of the portrait', () => {
        const role = (html: string) =>
            html.slice(
                html.indexOf('data-part="role"'),
                html.indexOf('data-part="cards"'),
            );
        const plain = role(markup('start'));

        expect(plain).toContain('stroke-key');
        expect(plain).toContain('data-role="quarantine-specialist"');
        expect(plain).toContain('data-picture="quarantine-specialist"');

        const stored = role(markup('stored-event'));

        expect(stored).toContain('data-role="contingency-planner"');
        expect(stored).not.toContain('data-picture');
        expect(stored).toContain('Airlift');
    });

    it('says when there are no cards', () => {
        expect(markup('draw')).toContain('No cards');
    });
});

const title = (name: string) => name[0].toUpperCase() + name.slice(1);
