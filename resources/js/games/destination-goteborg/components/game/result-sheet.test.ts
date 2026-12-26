import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { GameData, GameMap, Rules, SeatResult } from '@/types/game';
import { ResultSheet } from './result-sheet';

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    Link: ({ children }: { children: ReactNode }) =>
        createElement('a', null, children),
    usePage: () => ({ url: '/', props: { auth: { user: null } } }),
}));

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const rules = { longestRouteBonus: 10 } as Rules;
const map = {
    stations: [
        { id: 'a', name: 'Alfa' },
        { id: 'b', name: 'Beta' },
    ],
    routes: [],
    trips: [{ id: 't1', from: 'a', to: 'b', points: 23 }],
} as unknown as GameMap;

const result = (
    seat: number,
    placement: number,
    score: number,
    more: object = {},
) =>
    ({
        seat,
        placement,
        score,
        completedTripIds: [],
        missedTripIds: [],
        longestRoute: { length: 0, routeIds: [] },
        ...more,
    }) as unknown as SeatResult;

function markup(
    isRoom: boolean,
    results = [result(0, 2, 40), result(1, 1, 60)],
    routeCount = 0,
): string {
    const game = {
        id: 'game',
        isRoom,
        isAccountSeat: false,
        flight: null,
        flightToken: null,
        results,
        seats: [
            { name: 'You', heldByBot: false, botLevel: null },
            { name: 'Anna', heldByBot: false, botLevel: 'easy' },
        ],
        view: {
            seat: 0,
            seats: [40, 60].map((score) => ({
                score,
                claims: Array(routeCount).fill({}),
            })),
        },
    } as unknown as GameData;

    return renderToStaticMarkup(
        createElement(ResultSheet, {
            game,
            results,
            map,
            rules,
            onLookAtBoard: () => {},
            onFlightToken: () => {},
        }),
    );
}

describe('the result', () => {
    it('lies on the table under the lamp, and can be put away', () => {
        const html = markup(false);

        expect(html.match(/data-lamp="result"/g)).toHaveLength(1);
        expect(html).not.toContain('role="dialog"');
        expect(html).toContain('Look at the board');
    });

    it('has the winner first', () => {
        const html = markup(false);

        expect(html.indexOf('Anna')).toBeLessThan(html.indexOf('You<'));
    });

    it('has the final scores from the start', () => {
        const scores = [
            ...markup(false).matchAll(/data-total=""[^>]*>([^<]+)</g),
        ].map(([, score]) => score);

        expect(scores).toEqual(['60 points', '40 points']);
    });

    it('has brass on the winner, and on everyone who shares the first place', () => {
        const brassOf = (html: string) =>
            [...html.matchAll(/data-brass=""[^>]*>([^<]+)</g)].map(
                ([, place]) => place,
            );

        expect(brassOf(markup(false))).toEqual(['1st']);
        expect(
            brassOf(markup(false, [result(0, 1, 60), result(1, 1, 60)])),
        ).toEqual(['1st', '1st']);
    });

    it('marks the points of trips and the bonus that go into a score, and no zeros', () => {
        const pointsIn = (html: string) =>
            [...html.matchAll(/data-points="([^"]*)"/g)].map(
                ([, points]) => points,
            );

        expect(pointsIn(markup(false))).toEqual([]);
        expect(
            pointsIn(
                markup(false, [
                    result(0, 2, 40, { completedTripIds: ['t1'] }),
                    result(1, 1, 60, { longestRoute: { length: 5 } }),
                ]),
            ),
        ).toEqual(['10', '23']);
    });

    it('tells everyone who did not win their best thing, if they have one', () => {
        const trips = [
            result(0, 2, 40, { completedTripIds: ['t1'] }),
            result(1, 1, 60),
        ];

        expect(markup(false, trips)).toContain('Most points for trips: 23');
        expect(
            markup(false, undefined, 3).match(/Most routes: 3/g),
        ).toHaveLength(1);
        expect(markup(false)).not.toMatch(
            /Most points|Longest route of all|Most routes|Best trip|claimed/,
        );
    });

    it('ends with a new game, against the same bots or in another room', () => {
        expect(markup(false)).toContain('Play again');
        expect(markup(false)).toContain('Change opponents');
        expect(markup(true)).toContain('New game');
        expect(markup(true)).not.toContain('Play again');
    });
});
