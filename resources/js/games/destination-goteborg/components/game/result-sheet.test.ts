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
const map: GameMap = { stations: [], routes: [], trips: [] };

function markup(isRoom: boolean): string {
    const result = (seat: number, placement: number, score: number) =>
        ({
            seat,
            placement,
            score,
            completedTripIds: [],
            missedTripIds: [],
            longestRoute: { length: 0, routeIds: [] },
        }) as unknown as SeatResult;
    const results = [result(0, 2, 40), result(1, 1, 60)];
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
        view: { seat: 0, seats: [{ score: 40 }, { score: 60 }] },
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

    it('ends with a new game, against the same bots or in another room', () => {
        expect(markup(false)).toContain('Play again');
        expect(markup(false)).toContain('Change opponents');
        expect(markup(true)).toContain('New game');
        expect(markup(true)).not.toContain('Play again');
    });
});
