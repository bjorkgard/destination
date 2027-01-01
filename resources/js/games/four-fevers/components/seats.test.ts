import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import { saved } from '../lib/saved.test-helper';
import type { Match } from '../types';
import { Seats } from './seats';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function markup(name: string, changes: Partial<Match> = {}): string {
    return renderToStaticMarkup(
        createElement(Seats, {
            ...saved(name, changes),
            onOpen: () => {},
        }),
    );
}

const names = (html: string) =>
    [...html.matchAll(/<button[^>]* aria-label="([^"]+)"/g)].map(
        ([, name]) => name,
    );

describe('the seats', () => {
    it('are a group with a button for each player, the own seat first', () => {
        const html = markup('start');

        expect(html).toContain('<section aria-label="Players"');
        expect(names(html)).toEqual([
            `You, Quarantine Specialist, in Göteborg. Cards: ${countsOf('start')}, 0 events`,
            expect.stringMatching(
                /^Ingrid \(bot\), Scientist, in Göteborg\. Cards: /,
            ),
            expect.stringMatching(
                /^Maximilian \(bot\), Operations Expert, in Göteborg\. Cards: /,
            ),
        ]);
    });

    it('have the symbol of the role last in the row of the name, before the time, and nothing new on a phone', () => {
        const html = renderToStaticMarkup(
            createElement(Seats, {
                ...saved('start', {
                    clock: { kind: 'turn', seat: 0, endsAt: '' },
                }),
                seconds: 65,
                onOpen: () => {},
            }),
        );
        const symbols = [
            ...html.matchAll(
                /<span class="([^"]*)">([^<]+)<\/span><svg[^>]* data-role="([^"]+)" class="([^"]*)"[^>]*>.*?<\/svg>(<span[^>]*>1:05<\/span>)?<\/span>/g,
            ),
        ];

        expect(
            symbols.map(([, , name, role, , time]) => [name, role, !!time]),
        ).toEqual([
            ['You', 'quarantine-specialist', true],
            ['Ingrid (bot)', 'scientist', false],
            ['Maximilian (bot)', 'operations-expert', false],
        ]);

        for (const [, name, , , symbol] of symbols) {
            expect(name).toContain('truncate');
            expect(symbol).toMatch(
                /shrink-0.* hidden .*four-fevers-wide:block/,
            );
        }
    });

    it('name the role in 14 px', () => {
        expect(markup('start')).toMatch(
            /<span class="[^"]*truncate text-small\/4 [^"]*">Quarantine Specialist</,
        );
    });

    it('count an event on the role card with those in the hand', () => {
        expect(names(markup('stored-event'))[0]).toMatch(/, 1 event$/);
    });

    it('mark the one that the table waits for, not only with a ring', () => {
        const html = markup('asked-to-move');

        // The bot has the turn, and the person is asked.
        expect([...html.matchAll(/aria-current/g)]).toHaveLength(1);
        expect(html.indexOf('aria-current')).toBeLessThan(
            html.indexOf('seat-1'),
        );
    });

    it('lie two by two beside the printed board, where an odd last one fills its row', () => {
        const html = markup('start');

        expect(html).toMatch(/<section[^>]*four-fevers-board:grid-cols-2/);
        expect([
            ...html.matchAll(
                /<button[^>]*four-fevers-board:last:odd:col-span-2/g,
            ),
        ]).toHaveLength(3);
    });

    it('are places for the lamp', () => {
        expect(
            [...markup('start').matchAll(/data-lamp="([^"]+)"/g)].map(
                ([, name]) => name,
            ),
        ).toEqual(['seat-0', 'seat-1', 'seat-2']);
    });
});

/** Read from the position, so that the test does not repeat the draw of the fevers. */
function countsOf(name: string): string {
    const { match, map } = saved(name);
    const held = match.seats[match.seat].cards.map(
        (card) =>
            match.fevers[map.cities.find(({ id }) => id === card)!.region],
    );

    return (['ember', 'glass', 'moss', 'static'] as const)
        .map(
            (fever) =>
                `${held.filter((one) => one === fever).length} ${fever[0].toUpperCase()}${fever.slice(1)}`,
        )
        .join(', ');
}
