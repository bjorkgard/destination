import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { findRoute, routeLine } from '@/lib/game';
import type { GameData, GameMap } from '@/types/game';
import { PARALLEL_SHIFT } from '../../lib/board-view';
import { dropPieces, routesToDrop } from './use-piece-drop';

const { settleInTurn } = vi.hoisted(() => ({ settleInTurn: vi.fn() }));

vi.mock('@/lib/motion', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    settleInTurn,
}));

const map: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

/** A game where you are the second player. The claims of the others since your last move are given in their order. */
function game(claims: string[][], sinceYourMove: [number, string][]): GameData {
    return {
        view: {
            seat: 1,
            seats: claims.map((ids) => ({
                claims: ids.map((routeId) => ({ routeId })),
            })),
        },
        events: sinceYourMove.map(([seat, routeId]) => ({
            type: 'route_claimed',
            data: { seat, routeId },
        })),
    } as unknown as GameData;
}

describe('the routes whose pieces drop', () => {
    const position = game(
        [['a', 'b'], ['c'], ['d']],
        [
            [2, 'd'],
            [0, 'b'],
        ],
    );

    it('are none at the first drawing', () => {
        expect(routesToDrop(null, position)).toEqual([]);
    });

    it('are none when nothing was claimed since the last drawing', () => {
        expect(routesToDrop(['a', 'b', 'c', 'd'], position)).toEqual([]);
    });

    it('are the new ones only, yours first and then those of the others as they were claimed', () => {
        expect(routesToDrop(['a'], position)).toEqual(['c', 'd', 'b']);
        expect(routesToDrop(['a', 'c', 'd'], position)).toEqual(['b']);
    });
});

describe('the fall', () => {
    /** Finds two pieces on every route. */
    const board = {
        querySelectorAll: (selector: string) => [
            `${selector} 1`,
            `${selector} 2`,
        ],
    } as unknown as Element;

    beforeEach(() => settleInTurn.mockClear());

    it.each([0.3, 1, 1.5])(
        'is 18 px straight down on the screen for every route at scale %d',
        (scale) => {
            const ids = map.routes.map(({ id }) => id);

            dropPieces(board, ids, map, scale);

            const [drops] = settleInTurn.mock.calls[0];

            expect(drops).toHaveLength(2 * 86);

            ids.forEach((id, index) => {
                const { element, from } = drops[2 * index];
                const { angle } = routeLine(
                    findRoute(map, id),
                    map,
                    PARALLEL_SHIFT,
                );
                const radians = (angle * Math.PI) / 180;
                const [x, y] = from.translate.split(' ').map(parseFloat);

                expect(element).toBe(`[data-route="${id}"] [data-piece] 1`);
                expect(from.opacity).toBe(0);
                expect(
                    x * Math.cos(radians) - y * Math.sin(radians),
                ).toBeCloseTo(0);
                expect(
                    (x * Math.sin(radians) + y * Math.cos(radians)) * scale,
                ).toBeCloseTo(-18);
            });
        },
    );
});
