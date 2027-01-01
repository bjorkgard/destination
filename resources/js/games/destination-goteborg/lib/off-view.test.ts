import { describe, expect, it } from 'vite-plus/test';
import { middleOf } from '@/lib/game';
import type { GameData, GameMap } from '@/types/game';
import {
    FRAME_EDGE,
    NO_EDGE,
    centreOf,
    routeScale,
    scrollTo,
} from './board-view';
import { besideButtons, claimOffView, watchClaims } from './off-view';

/** Level routes of 100 units with one step, so that the marker of each stands 50 to the right of its first station. */
const map = {
    stations: [
        ['middle', 550, 400],
        ['left', 50, 400],
        ['right', 1050, 400],
        ['above', 550, 100],
        ['below', 550, 700],
        ['corner', 1050, 700],
    ].flatMap(([id, x, y]) => [
        { id: `${id}-from`, name: '', x: Number(x), y: Number(y) },
        { id: `${id}-to`, name: '', x: Number(x) + 100, y: Number(y) },
    ]),
    routes: ['middle', 'left', 'right', 'above', 'below', 'corner'].map(
        (id) => ({
            id,
            from: `${id}-from`,
            to: `${id}-to`,
            length: 1,
            type: null,
            parallel: null,
        }),
    ),
    trips: [],
} satisfies GameMap;

/** A game in which each route in turn was claimed by a seat. The person has seat 0. */
function game(...claims: [string, number][]): GameData {
    return {
        view: {
            seat: 0,
            seats: [0, 1, 2].map((seat) => ({
                claims: claims
                    .filter(([, owner]) => owner === seat)
                    .map(([routeId]) => ({ routeId, type: '1', taxis: 0 })),
            })),
        },
        events: claims.map(([routeId, seat], index) => ({
            sequence: index + 1,
            type: 'route_claimed',
            data: { seat, points: 2, routeId, type: '1', taxis: 0 },
        })),
    } as unknown as GameData;
}

const nothing = { slip: null, message: null };

/** Shows 400 to 800 across and 300 to 500 down at scale 1. */
const picture = {
    scroll: { x: 400, y: 300 },
    view: { width: 400, height: 200 },
    scale: 1,
    edge: NO_EDGE,
};

describe('a claim outside the picture', () => {
    it.each([
        ['left', { x: 20, y: 100, angle: 180 }],
        ['right', { x: 380, y: 100, angle: 0 }],
        ['above', { x: 200, y: 20, angle: -90 }],
        ['below', { x: 200, y: 180, angle: 90 }],
    ])('is marked at the nearest edge when it lies %s', (routeId, point) => {
        expect(
            claimOffView({
                game: game([routeId, 2]),
                map,
                picture,
                ...nothing,
            }),
        ).toEqual({ routeId, seat: 2, ...point });
    });

    it('is marked in the corner when it lies past two edges', () => {
        expect(
            claimOffView({
                game: game(['corner', 1]),
                map,
                picture,
                ...nothing,
            }),
        ).toMatchObject({ x: 380, y: 180 });
    });

    it('is not marked when it is in the picture', () => {
        expect(
            claimOffView({
                game: game(['middle', 1]),
                map,
                picture,
                ...nothing,
            }),
        ).toBeNull();
    });

    it('counts the frame and the scale', () => {
        const scaled = { ...picture, scale: 1.5, edge: FRAME_EDGE };
        const marked = (left: number) =>
            claimOffView({
                game: game(['middle', 1]),
                map,
                picture: { ...scaled, scroll: { x: left, y: 542 } },
                ...nothing,
            });

        // Its marker is (600 + 28) x 1.5 = 942 px from the left of the board.
        expect(marked(942)).toBeNull();
        expect(marked(943)).toMatchObject({ x: 20, angle: 180 });
        expect(marked(542)).toBeNull();
        expect(marked(541)).toMatchObject({ x: 380, angle: 0 });
    });

    it('counts the empty table beside a board that is narrower than the picture', () => {
        expect(
            claimOffView({
                game: game(['below', 1]),
                map,
                picture: {
                    ...picture,
                    scroll: { x: 0, y: 0 },
                    view: { width: 1600, height: 200 },
                },
                ...nothing,
            }),
        ).toMatchObject({ x: 800, y: 180, angle: 90 });
    });

    it('is only the newest one of the others', () => {
        const marked = (position: GameData) =>
            claimOffView({ game: position, map, picture, ...nothing })?.routeId;

        expect(marked(game(['left', 1], ['right', 2]))).toBe('right');
        expect(marked(game(['left', 1], ['middle', 2]))).toBeUndefined();
        expect(marked(game(['left', 1], ['right', 0]))).toBe('left');
        expect(marked(game())).toBeUndefined();
    });

    it.each([
        ['something is picked', { slip: 'route', message: null }],
        ['a message shows', { slip: null, message: { kind: 'lost' } }],
    ] as const)('is not marked while %s', (_, moment) => {
        expect(
            claimOffView({ game: game(['left', 1]), map, picture, ...moment }),
        ).toBeNull();
    });

    it('is not marked in the overview', () => {
        expect(
            claimOffView({
                game: game(['left', 1]),
                map,
                picture: { ...picture, scale: 0.74 },
                ...nothing,
            }),
        ).toBeNull();
    });
});

describe('which claim was seen', () => {
    const unseen = { seenId: null, offView: null };
    const watch = (
        before: Parameters<typeof watchClaims>[0],
        position: GameData,
        seen: Partial<Parameters<typeof watchClaims>[1]> = {},
    ) =>
        watchClaims(before, {
            game: position,
            map,
            picture,
            ...nothing,
            ...seen,
        });

    it('marks a claim outside the picture until the person looks there', () => {
        const marked = watch(unseen, game(['left', 1]));

        expect(marked).toMatchObject({
            seenId: null,
            offView: { routeId: 'left' },
        });

        const there = watch(marked, game(['left', 1]), {
            picture: { ...picture, scroll: { x: 0, y: 300 } },
        });

        expect(there).toEqual({ seenId: 'left', offView: null });
        // Back where the claim is outside.
        expect(watch(there, game(['left', 1]))).toEqual(there);
    });

    it('marks no claim that was in the picture when it was made, also in the overview', () => {
        const whole = {
            scroll: { x: 0, y: 0 },
            view: { width: 360, height: 240 },
            scale: 0.3,
            edge: NO_EDGE,
        };
        const seen = watch(unseen, game(['left', 1]), { picture: whole });

        expect(watch(seen, game(['left', 1])).offView).toBeNull();
        expect(
            watch(unseen, game(['left', 1]), {
                picture: { ...whole, scale: 0.6, scroll: { x: 200, y: 0 } },
            }),
        ).toEqual(unseen);
    });

    it('marks a newer claim after one that was seen', () => {
        expect(
            watch(
                { seenId: 'left', offView: null },
                game(['left', 1], ['right', 2]),
            ).offView,
        ).toMatchObject({ routeId: 'right', seat: 2 });
    });

    it('does not count a claim as seen while a slip lies on the board', () => {
        expect(watch(unseen, game(['middle', 1]), { slip: 'route' })).toEqual(
            unseen,
        );
        expect(
            watch(watch(unseen, game(['left', 1])), game(['left', 1]), {
                slip: 'route',
            }),
        ).toEqual(unseen);
    });
});

it('goes to the claim and back to the same place and scale', () => {
    const [from, to] = ['left-from', 'left-to'].map((id) =>
        map.stations.find((station) => station.id === id)!,
    );
    const { scroll, view, scale, edge } = {
        ...picture,
        scroll: { x: 713, y: 331 },
        scale: 1.5,
    };
    const place = centreOf(scroll, view, scale, edge);
    const there = scrollTo(
        middleOf([from, to]),
        view,
        routeScale([from, to], scale, view),
        edge,
    );

    expect(
        claimOffView({
            game: game(['left', 1]),
            map,
            picture: {
                scroll: { x: Math.max(0, there.left), y: there.top },
                view,
                scale: routeScale([from, to], scale, view),
                edge,
            },
            ...nothing,
        }),
    ).toBeNull();
    expect(scrollTo(place, view, scale, edge)).toEqual({
        left: 713,
        top: 331,
    });
});

describe('the marker beside the buttons of the board', () => {
    const view = { width: 360, height: 368 };

    it.each([
        ['the corner', { x: 20, y: 20 }, { x: 20, y: 72 }],
        ['the top edge over them', { x: 100, y: 20 }, { x: 100, y: 72 }],
        ['the left edge beside them', { x: 20, y: 50 }, { x: 20, y: 72 }],
        ['"Show move"', { x: 180, y: 348 }, { x: 180, y: 296 }],
    ])('steps past them from %s', (_, at, free) => {
        expect(besideButtons(at, view, 2)).toEqual(free);
    });

    it('counts the printed frame that the buttons stand inside', () => {
        const wide = { width: 962, height: 537 };

        expect(
            besideButtons({ x: 190, y: 20 }, wide, 3, { x: 21, y: 21 }),
        ).toEqual({
            x: 190,
            y: 93,
        });
        expect(besideButtons({ x: 190, y: 20 }, wide, 3)).toEqual({
            x: 190,
            y: 20,
        });
    });

    it.each([
        ['along the top', { x: 130, y: 20 }],
        ['further down', { x: 20, y: 200 }],
        ['in the lower corner', { x: 20, y: 348 }],
        ['at the right edge', { x: 340, y: 20 }],
    ])('stays %s', (_, at) => {
        expect(besideButtons(at, view, 2)).toEqual(at);
    });
});
