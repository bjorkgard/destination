import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type {
    GameData,
    GameEvent,
    GameMap,
    LegalAction,
    SeatResult,
    VehicleType,
} from '@/types/game';
import {
    bestThing,
    bestThingText,
    completedTripsText,
    tableEffects,
} from './table-effects';

const DRAW: LegalAction[] = [
    { kind: 'draw_face_up', index: 0 },
    { kind: 'draw_face_up', index: 1 },
    { kind: 'draw_face_up', index: 2 },
    { kind: 'draw_blind' },
];

const map = {
    stations: [
        { id: 'a', name: 'Alfa' },
        { id: 'b', name: 'Beta' },
    ],
    routes: [],
    trips: [
        { id: 't1', from: 'a', to: 'b', points: 10 },
        { id: 't2', from: 'b', to: 'a', points: 1 },
        { id: 't3', from: 'a', to: 'b', points: 23 },
    ],
} as unknown as GameMap;

/** A game of you (seat 0) and two others, in which it is your turn. */
function game({
    view,
    ...rest
}: Partial<Omit<GameData, 'view'>> & {
    view?: Partial<GameData['view']>;
} = {}): GameData {
    return {
        version: 1,
        legalActions: DRAW,
        completedTripIds: [],
        events: [event(1, 'passed', { seat: 2 })],
        results: null,
        ...rest,
        view: {
            seat: 0,
            phase: 'choose_action',
            activeSeat: 0,
            faceUp: ['1', '2', '3', '4', '5'],
            trips: ['t1', 't2'],
            ...view,
        },
    } as unknown as GameData;
}

function event(sequence: number, type: string, data: object = {}): GameEvent {
    return { sequence, type, data } as unknown as GameEvent;
}

const took = (seat: number, type: VehicleType) =>
    ['face_up_card_drawn', { seat, type }] as const;
const drewBlind = (seat: number, type?: VehicleType) =>
    [
        'blind_card_drawn',
        type === undefined ? { seat } : { seat, type },
    ] as const;
const filled = (...faceUp: VehicleType[]) =>
    ['row_filled', { faceUp }] as const;
const replaced = (...faceUp: VehicleType[]) =>
    ['row_replaced', { faceUp }] as const;
const claimed = (seat: number, routeId: string, points: number) =>
    ['route_claimed', { seat, routeId, points, type: '1', taxis: 0 }] as const;
const lastRound = (seat: number) => ['last_round_started', { seat }] as const;

/** The position after these, the first of which has sequence 2. The one before them is listed too, as the page keeps it. */
function after(
    happened: (readonly [string, object])[],
    more: Parameters<typeof game>[0] = {},
): GameData {
    return game({
        version: 2,
        ...more,
        events: [
            event(1, 'route_claimed', { seat: 1, routeId: 'old', points: 4 }),
            ...happened.map(([type, data], index) =>
                event(index + 2, type, data),
            ),
        ],
    });
}

const annasTurn = {
    legalActions: [],
    view: { activeSeat: 1 },
} satisfies Parameters<typeof game>[0];

const results = (...completed: string[][]) =>
    completed.map((completedTripIds, seat) => ({
        seat,
        placement: seat + 1,
        completedTripIds,
        missedTripIds: [],
        longestRoute: { length: 0 },
    })) as unknown as SeatResult[];

describe('the turn', () => {
    it('goes to another player', () => {
        expect(tableEffects(game(), after([], annasTurn))).toMatchObject({
            turn: 1,
            isYourTurn: false,
        });
    });

    it('comes to you when you could not choose before', () => {
        expect(
            tableEffects(game(annasTurn), after([drewBlind(1)])),
        ).toMatchObject({ turn: 0, isYourTurn: true });
    });

    it('is a new one of yours when bots answered in the same position', () => {
        expect(
            tableEffects(game(), after([drewBlind(1), drewBlind(2)])),
        ).toMatchObject({ turn: 0, isYourTurn: true });
    });

    it('is the same after your first of two cards', () => {
        const second = after([took(0, '1')], {
            legalActions: [{ kind: 'draw_blind' }],
            view: { phase: 'choose_second_card' },
        });

        expect(tableEffects(game(), second, 0)).toMatchObject({
            turn: null,
            isYourTurn: false,
        });
    });

    it('is the same when nothing but the version is new', () => {
        expect(tableEffects(game(), after([])).turn).toBeNull();
        expect(tableEffects(game(annasTurn), after([], annasTurn)).turn).toBe(
            null,
        );
    });

    it('is a new one of another who plays again after others', () => {
        expect(
            tableEffects(game(annasTurn), after([drewBlind(2)], annasTurn)),
        ).toMatchObject({ turn: 1 });
    });

    it('is on your seat, but not yours to play, while a bot has it', () => {
        expect(
            tableEffects(
                game(annasTurn),
                after([drewBlind(1)], { legalActions: [] }),
            ),
        ).toMatchObject({ turn: 0, isYourTurn: false });
    });
});

describe('the cards of others', () => {
    const cards = (
        before: GameData,
        next: GameData,
        action: number | null = null,
    ) => tableEffects(before, next, action).steps;

    it('leave the place that you saw them in, or the deck', () => {
        expect(cards(game(), after([took(1, '3'), drewBlind(1)]))).toEqual([
            { kind: 'card', seat: 1, place: 2 },
            { kind: 'card', seat: 1, place: null },
        ]);
    });

    it('leave the deck also when their type is known', () => {
        expect(cards(game(), after([drewBlind(1, '3')]))).toEqual([
            { kind: 'card', seat: 1, place: null },
        ]);
    });

    it('do not include your own', () => {
        expect(cards(game(), after([took(0, '1')]), 0)).toEqual([]);
        expect(cards(game(), after([drewBlind(0, '1')]), 3)).toEqual([]);
        expect(cards(game(), after([took(0, '1')]))).toEqual([]);
    });

    it('leave two places when the same type lay in both', () => {
        const before = game({ view: { faceUp: ['5', '1', '5', '2', '3'] } });

        expect(
            cards(
                before,
                after([
                    took(1, '5'),
                    filled('1', '5', '2', '3', '4'),
                    took(2, '5'),
                ]),
            ),
        ).toEqual([
            { kind: 'card', seat: 1, place: 0 },
            { kind: 'card', seat: 2, place: 2 },
        ]);
    });

    it('leave the last of two alike when the row is filled around the first', () => {
        expect(
            cards(
                game({ view: { faceUp: ['3', 'taxi', 'bike', '3', 'ferry'] } }),
                after([
                    took(1, '3'),
                    filled('3', 'taxi', 'bike', 'ferry', 'taxi'),
                    took(2, '3'),
                ]),
            ),
        ).toEqual([
            { kind: 'card', seat: 1, place: 3 },
            { kind: 'card', seat: 2, place: 0 },
        ]);
    });

    it('do not fly when two alike lay side by side, but later ones do', () => {
        expect(
            cards(
                game({ view: { faceUp: ['5', '5', '1', '2', '3'] } }),
                after([
                    took(1, '5'),
                    filled('5', '1', '2', '3', '4'),
                    took(1, '5'),
                    filled('1', '2', '3', '4', '8'),
                    took(2, '2'),
                ]),
            ),
        ).toEqual([{ kind: 'card', seat: 2, place: 3 }]);
    });

    it('do not fly when nothing fills the row to tell which of two alike went, but others do', () => {
        expect(
            cards(
                game({ view: { faceUp: ['5', '1', '5', '2', '3'] } }),
                after([took(1, '5'), took(1, '5'), took(2, '2')]),
            ),
        ).toEqual([{ kind: 'card', seat: 2, place: 3 }]);
    });

    it('do not fly when events are missing before the first new one', () => {
        const next = after([
            took(1, '3'),
            drewBlind(1),
            claimed(1, 'a-b', 7),
            lastRound(1),
        ]);
        const late = {
            ...next,
            completedTripIds: ['t1'],
            events: next.events.slice(1).map((one) => ({
                ...one,
                sequence: one.sequence + 1,
            })),
        };

        expect(tableEffects(game(), late)).toMatchObject({
            steps: [{ kind: 'claim', routeId: 'a-b', points: 7 }],
            isYourTurn: true,
            tripIds: ['t1'],
            moment: 'last_round',
        });
    });

    it('never leave the place that you took yours from', () => {
        // Side by side, so only your own action tells which of them you took.
        const before = game({ view: { faceUp: ['1', '5', '5', '2', '3'] } });
        const both = after([
            took(0, '5'),
            filled('1', '5', '2', '3', '4'),
            took(1, '5'),
        ]);

        expect(cards(before, both, 1)).toEqual([
            { kind: 'card', seat: 1, place: 2 },
        ]);
        expect(cards(before, both, 2)).toEqual([
            { kind: 'card', seat: 1, place: 1 },
        ]);
        expect(
            cards(
                game(),
                after([
                    took(0, '1'),
                    filled('2', '3', '4', '5', '1'),
                    took(1, '1'),
                ]),
                0,
            ),
        ).toEqual([]);
    });

    it('leave the place that you saw, and not that of a new card of the same type', () => {
        expect(
            cards(
                game(),
                after([
                    took(1, '1'),
                    filled('2', '3', '4', '5', '2'),
                    // The new one.
                    took(1, '2'),
                    filled('2', '3', '4', '5', '8'),
                    // The one that you saw.
                    took(2, '2'),
                    filled('3', '4', '5', '8', '8'),
                    took(2, '4'),
                ]),
            ),
        ).toEqual([
            { kind: 'card', seat: 1, place: 0 },
            { kind: 'card', seat: 2, place: 1 },
            { kind: 'card', seat: 2, place: 3 },
        ]);
    });

    it('do not fly from a row that three taxis have replaced', () => {
        expect(
            cards(
                game({ view: { faceUp: ['taxi', 'taxi', '3', '4', '5'] } }),
                after([
                    took(1, '3'),
                    filled('taxi', 'taxi', '4', '5', 'taxi'),
                    replaced('4', '1', '1', '2', '2'),
                    took(1, '4'),
                    took(2, '5'),
                ]),
            ),
        ).toEqual([{ kind: 'card', seat: 1, place: 2 }]);
    });

    it('fly also after your second card, whose place your action does not tell', () => {
        // Two positions can be played as one, and another tab can have drawn the second card.
        expect(
            cards(
                game(),
                after([
                    took(0, '1'),
                    filled('2', '3', '4', '5', '8'),
                    took(0, '2'),
                    filled('3', '4', '5', '8', '8'),
                    took(1, '3'),
                ]),
                0,
            ),
        ).toEqual([{ kind: 'card', seat: 1, place: 2 }]);
    });

    it('fly when several are taken before the row is filled', () => {
        expect(
            cards(
                game(),
                after([
                    took(1, '1'),
                    took(1, '2'),
                    claimed(2, 'a-b', 2),
                    filled('3', '4', '5', '8', '8'),
                ]),
            ),
        ).toEqual([
            { kind: 'card', seat: 1, place: 0 },
            { kind: 'card', seat: 1, place: 1 },
            { kind: 'claim', seat: 2, routeId: 'a-b', points: 2 },
        ]);
    });

    it('take little work to follow through a long answer, however many alike there are', () => {
        let reads = 0;
        const counted = (faceUp: VehicleType[]) =>
            new Proxy(faceUp, {
                get(row, key) {
                    reads += 1;

                    // Without this it would go on for years when the work doubles with each draw.
                    if (reads > 100_000) {
                        throw new Error('Too much work');
                    }

                    return Reflect.get(row, key);
                },
            });
        let row: VehicleType[] = ['5', '5', '5', '5', '8'];
        const before = game({ view: { faceUp: row } });
        const moves = Array.from({ length: 120 }, () => {
            row = [...row.toSpliced(row.indexOf('5'), 1), '5'];

            return [
                took(1, '5'),
                ['row_filled', { faceUp: counted(row) }] as const,
            ];
        }).flat();

        expect(cards(before, after([...moves, took(2, '8')]))).toEqual([
            { kind: 'card', seat: 2, place: 4 },
        ]);
        expect(reads).toBeGreaterThan(0);
    });

    it('do not fly when you never saw them in the row', () => {
        expect(cards(game(), after([took(1, 'ferry')]))).toEqual([]);
    });
});

describe('the claims', () => {
    it('are those of everyone with their points, in the order of the events', () => {
        expect(
            tableEffects(
                game(),
                after([
                    claimed(0, 'a-b', 7),
                    drewBlind(1),
                    claimed(2, 'b-c', 2),
                ]),
                0,
            ).steps,
        ).toEqual([
            { kind: 'claim', seat: 0, routeId: 'a-b', points: 7 },
            { kind: 'card', seat: 1, place: null },
            { kind: 'claim', seat: 2, routeId: 'b-c', points: 2 },
        ]);
    });
});

describe('the completed trips', () => {
    it('are those that are new, also several at once', () => {
        const before = game({ completedTripIds: ['t1'] });

        expect(
            tableEffects(game(), after([], { completedTripIds: ['t1', 't2'] })),
        ).toMatchObject({ tripIds: ['t1', 't2'], moment: 'trip' });
        expect(
            tableEffects(before, after([], { completedTripIds: ['t1', 't2'] }))
                .tripIds,
        ).toEqual(['t2']);
        expect(
            tableEffects(before, after([], { completedTripIds: ['t1'] })),
        ).toMatchObject({ tripIds: [], moment: null });
    });

    it('are only yours when the end reveals those of everyone', () => {
        const over = after([claimed(0, 'a-b', 7), ['game_finished', []]], {
            legalActions: [],
            completedTripIds: ['t1', 't3'],
            results: results(['t1'], ['t3']),
            view: { phase: 'finished', activeSeat: null },
        });

        expect(tableEffects(game(), over, 0)).toMatchObject({
            tripIds: ['t1'],
            turn: null,
            moment: 'result',
        });
    });
});

describe('the big moment', () => {
    it('is the last round rather than a completed trip', () => {
        expect(
            tableEffects(
                game(),
                after([claimed(0, 'a-b', 7), lastRound(0)], {
                    completedTripIds: ['t1'],
                }),
                0,
            ),
        ).toMatchObject({ moment: 'last_round', tripIds: ['t1'] });
    });

    it('is the result rather than the last round', () => {
        expect(
            tableEffects(
                game(),
                after([lastRound(1)], { results: results([], []) }),
            ).moment,
        ).toBe('result');
    });

    it('is the last round only when it begins', () => {
        const before = game({ events: [event(1, 'last_round_started')] });

        expect(tableEffects(before, after([drewBlind(1)])).moment).toBeNull();
    });
});

it.each([
    ['the same', 2],
    ['an older', 1],
])('finds nothing in %s version', (_, version) => {
    const before = game({ version: 2, legalActions: [] });
    const next = after([drewBlind(1), lastRound(1)], {
        version,
        completedTripIds: ['t1'],
    });

    expect(tableEffects(before, next)).toEqual({
        steps: [],
        turn: null,
        isYourTurn: false,
        tripIds: [],
        moment: null,
    });
});

describe('the best thing of a player', () => {
    /** The completed trips, the longest route and the number of routes of each player. The first one won. */
    function bestOf(
        seat: number,
        players: [string[], number, number][],
        placements = players.map((_, index) => index + 1),
    ) {
        return bestThing(
            players.map(([completedTripIds, length], index) => ({
                ...results([])[0],
                seat: index,
                placement: placements[index],
                completedTripIds,
                longestRoute: { length },
            })),
            seat,
            players.map(([, , count]) => count),
            map,
        );
    }

    it.each([
        [
            'most points for trips',
            [['t3'], 5, 5],
            { kind: 'most_trip_points', points: 23 },
        ],
        ['the longest route', [['t2'], 9, 5], { kind: 'longest', length: 9 }],
        ['most routes', [['t2'], 5, 9], { kind: 'most_routes', count: 9 }],
        [
            'their best trip',
            [['t2'], 5, 5],
            { kind: 'best_trip', trip: map.trips[1] },
        ],
        ['their routes', [[], 5, 5], { kind: 'routes', count: 5 }],
    ] as [string, [string[], number, number], object][])(
        'is %s',
        (_, player, best) => {
            expect(bestOf(1, [[['t1'], 8, 8], player])).toEqual(best);
        },
    );

    it('is also one that is shared, and the first that applies', () => {
        expect(
            bestOf(1, [
                [['t1'], 8, 8],
                [['t1'], 8, 8],
            ]),
        ).toEqual({ kind: 'most_trip_points', points: 10 });
    });

    it('is nothing for everyone who won, and for a player with nothing', () => {
        const players: [string[], number, number][] = [
            [['t1'], 8, 8],
            [['t1'], 8, 8],
            [[], 0, 0],
        ];

        expect(bestOf(0, players, [1, 1, 3])).toBeNull();
        expect(bestOf(1, players, [1, 1, 3])).toBeNull();
        expect(bestOf(2, players, [1, 1, 3])).toBeNull();
        expect(bestOf(1, [players[2], players[2]])).toBeNull();
    });
});

describe('the texts', () => {
    beforeAll(() =>
        setLocaleFrom({
            locale: 'en',
            translations: { locale: 'en', texts: {} },
        }),
    );

    it('name each completed trip by its letter and say what it is worth', () => {
        expect(completedTripsText(game(), map, ['t1'])).toBe(
            'Trip A completed. 10 points when the game ends',
        );
        expect(completedTripsText(game(), map, ['t1', 't2'])).toBe(
            'Trip A completed. 10 points when the game ends\nTrip B completed. 1 point when the game ends',
        );
        expect(
            completedTripsText(game({ results: results([]) }), map, ['t1']),
        ).toBe('Trip A completed. 10 points');
    });

    it('say what a player did best', () => {
        expect(
            [
                { kind: 'most_trip_points', points: 23 } as const,
                { kind: 'longest', length: 9 } as const,
                { kind: 'most_routes', count: 9 } as const,
                { kind: 'best_trip', trip: map.trips[0] } as const,
                { kind: 'routes', count: 1 } as const,
            ].map((best) => bestThingText(best, map)),
        ).toEqual([
            'Most points for trips: 23',
            'Longest route of all: 9 cars',
            'Most routes: 9',
            'Best trip: Alfa – Beta, 10 points',
            '1 route claimed',
        ]);
    });
});
