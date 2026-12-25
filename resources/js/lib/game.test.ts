import { beforeAll, describe, expect, it } from 'vite-plus/test';
import type {
    GameData,
    GameEvent,
    GameMap,
    LegalAction,
    Phase,
    Route,
    Rules,
    VehicleType,
} from '../types/game';
import {
    canOnlyPass,
    claimedRoutes,
    describeEvent,
    drawnTypes,
    endsLabel,
    findKeepTripsAction,
    fitScale,
    groupHand,
    heldTrips,
    isChoosingTrips,
    isClosedForAll,
    isSamePayment,
    isStrayPress,
    isWaiting,
    listRoutes,
    markedTrips,
    middleOf,
    minimumTrips,
    newRouteIds,
    ordinal,
    parallelSide,
    paymentLabel,
    paymentsFor,
    recapEvent,
    routeLine,
    routePoints,
    routeStatus,
    routesNear,
    scoreOf,
    signed,
    statusOf,
    tripLetter,
    typeName,
    typeNameInSentence,
    unavailableReason,
} from './game';
import { setLocaleFrom } from './i18n';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

/** Not the numbers of the real game, so that a copy of those in the code fails. */
const rules: Rules = {
    routePoints: { 1: 2, 2: 5, 3: 9 },
    closedParallelSeats: 4,
    longestRouteBonus: 10,
    lastRoundCars: 5,
};

const map: GameMap = {
    stations: [
        { id: 'a', name: 'Alfa', x: 100, y: 100 },
        { id: 'b', name: 'Beta', x: 300, y: 100 },
        { id: 'c', name: 'Gamma', x: 300, y: 300 },
    ],
    routes: [
        route('a-b-a', { type: '3', length: 3, parallel: 'a-b-b' }),
        route('a-b-b', { type: null, length: 3, parallel: 'a-b-a' }),
        route('b-c', { from: 'b', to: 'c', type: 'ferry', length: 1 }),
    ],
    trips: [{ id: 't1', from: 'a', to: 'c', points: 7 }],
};

function route(id: string, overrides: Partial<Route> = {}): Route {
    return {
        id,
        from: 'a',
        to: 'b',
        length: 2,
        type: '1',
        parallel: null,
        ...overrides,
    };
}

function routeById(id: string): Route {
    return map.routes.find((candidate) => candidate.id === id)!;
}

function game(
    overrides: Partial<Omit<GameData, 'view'>> & {
        view?: Partial<GameData['view']>;
    } = {},
): GameData {
    const { view, ...rest } = overrides;

    return {
        id: 'game',
        channel: 'games.game',
        isRoom: false,
        version: 2,
        status: 'playing',
        deadline: null,
        serverTime: '2026-12-14T12:00:00.000000Z',
        missedTurns: 0,
        isAccountSeat: false,
        seats: [
            {
                name: 'You',
                avatar: null,
                botLevel: null,
                heldByBot: false,
                left: false,
            },
            {
                name: 'Birgitta',
                avatar: null,
                botLevel: 'easy',
                heldByBot: false,
                left: false,
            },
        ],
        legalActions: [],
        completedTripIds: [],
        events: [],
        results: null,
        flight: null,
        flightToken: null,
        ...rest,
        view: {
            seat: 0,
            phase: 'choose_action',
            activeSeat: 0,
            turnOrder: [1, 0],
            turnsLeft: null,
            faceUp: [],
            deckCount: 10,
            discardCount: 0,
            tripDeckCount: 10,
            cards: [],
            trips: [],
            offeredTrips: [],
            seats: [seat(), seat()],
            ...view,
        },
    };
}

function seat(
    overrides: Partial<GameData['view']['seats'][number]> = {},
): GameData['view']['seats'][number] {
    return {
        carsLeft: 45,
        score: 0,
        cardCount: 4,
        tripCount: 2,
        claims: [],
        ...overrides,
    };
}

function claim(routeId: string) {
    return { routeId, type: null, taxis: 0 };
}

const drawFirst: LegalAction = { kind: 'draw_blind' };

describe('groupHand', () => {
    it('counts every type in the fixed order, also the missing ones', () => {
        expect(groupHand(['taxi', 'bike', '3', 'bike'])).toEqual([
            { type: '1', count: 0 },
            { type: '2', count: 0 },
            { type: '3', count: 1 },
            { type: '4', count: 0 },
            { type: '5', count: 0 },
            { type: '8', count: 0 },
            { type: 'ferry', count: 0 },
            { type: 'bike', count: 2 },
            { type: 'taxi', count: 1 },
        ]);
    });
});

describe('paymentsFor', () => {
    const legalActions: LegalAction[] = [
        drawFirst,
        { kind: 'claim_route', routeId: 'a-b-b', type: '1', taxis: 1 },
        { kind: 'claim_route', routeId: 'a-b-b', type: '3', taxis: 0 },
        { kind: 'claim_route', routeId: 'a-b-b', type: '4', taxis: 0 },
        { kind: 'claim_route', routeId: 'a-b-b', type: '2', taxis: 0 },
        { kind: 'claim_route', routeId: 'a-b-b', type: null, taxis: 3 },
        { kind: 'claim_route', routeId: 'b-c', type: 'ferry', taxis: 0 },
    ];
    const cards: VehicleType[] = ['4', '4', '4', '4', '3', '3', '3', '2', '2'];

    it('orders by fewest taxis, then most cards held, then type order, and keeps the action positions', () => {
        expect(
            paymentsFor(legalActions, 'a-b-b', [...cards, '2', '1', '1']),
        ).toEqual([
            { action: 3, type: '4', taxis: 0 },
            { action: 4, type: '2', taxis: 0 },
            { action: 2, type: '3', taxis: 0 },
            { action: 1, type: '1', taxis: 1 },
            { action: 5, type: null, taxis: 3 },
        ]);
    });

    it('has no payment for a route that cannot be claimed', () => {
        expect(paymentsFor(legalActions, 'a-b-a', cards)).toEqual([]);
    });
});

describe('paymentLabel', () => {
    it.each([
        ['3', 0, 3, '3 × Line 3'],
        ['bike', 1, 3, '2 × Bike + 1 taxi'],
        ['ferry', 2, 3, '1 × Ferry + 2 taxis'],
        [null, 3, 3, '3 taxis'],
        [null, 1, 1, '1 taxi'],
    ] as const)('%s with %i taxis', (type, taxis, length, label) => {
        expect(paymentLabel({ type, taxis }, length)).toBe(label);
    });
});

describe('describeEvent', () => {
    it.each<[Omit<GameEvent, 'sequence'>, string | null]>([
        [
            { type: 'game_started', data: { turnOrder: [0, 1] } },
            'The game started.',
        ],
        [
            { type: 'trips_kept', data: { seat: 1, count: 2 } },
            'Birgitta kept 2 trips.',
        ],
        [
            { type: 'trips_kept', data: { seat: 0, count: 1 } },
            'You kept 1 trip.',
        ],
        [
            { type: 'face_up_card_drawn', data: { seat: 1, type: 'ferry' } },
            'Birgitta took Ferry.',
        ],
        [
            { type: 'blind_card_drawn', data: { seat: 1 } },
            'Birgitta drew from the deck.',
        ],
        [
            { type: 'blind_card_drawn', data: { seat: 0, type: '8' } },
            'You drew Line 8 from the deck.',
        ],
        [
            { type: 'trips_offered', data: { seat: 1, count: 3 } },
            'Birgitta drew trips.',
        ],
        [
            {
                type: 'route_claimed',
                data: {
                    seat: 1,
                    routeId: 'a-b-a',
                    type: '3',
                    taxis: 0,
                    points: 4,
                },
            },
            'Birgitta claimed Alfa – Beta for 4 points.',
        ],
        [
            {
                type: 'route_claimed',
                data: {
                    seat: 0,
                    routeId: 'b-c',
                    type: null,
                    taxis: 1,
                    points: 1,
                },
            },
            'You claimed Beta – Gamma for 1 point.',
        ],
        [{ type: 'passed', data: { seat: 1 } }, 'Birgitta passed.'],
        [{ type: 'row_filled', data: { faceUp: [] } }, null],
        [
            { type: 'row_replaced', data: { faceUp: [] } },
            'Three taxis were face up, so the row was replaced.',
        ],
        [
            { type: 'deck_shuffled', data: { count: 20 } },
            'The used cards were shuffled into the deck.',
        ],
        [
            { type: 'last_round_started', data: { seat: 1 } },
            'Birgitta has 4 cars or fewer left. Everyone gets one last turn.',
        ],
        [
            { type: 'last_round_started', data: { seat: 0 } },
            'You have 4 cars or fewer left. Everyone gets one last turn.',
        ],
        [{ type: 'game_finished', data: [] }, 'The game is over.'],
    ] as [Omit<GameEvent, 'sequence'>, string | null][])(
        '%o',
        (event, text) => {
            expect(
                describeEvent(
                    { sequence: 1, ...event } as GameEvent,
                    game(),
                    map,
                    rules,
                ),
            ).toBe(text);
        },
    );
});

describe('recapEvent', () => {
    const own = {
        sequence: 1,
        type: 'passed',
        data: { seat: 0 },
    } as GameEvent;
    const botClaim = {
        sequence: 2,
        type: 'route_claimed',
        data: { seat: 1, points: 1, ...claim('b-c') },
    } as GameEvent;
    const botDraw = {
        sequence: 3,
        type: 'blind_card_drawn',
        data: { seat: 1 },
    } as GameEvent;

    it('prefers the latest claim by a bot, then its latest event, then anything listed', () => {
        expect(recapEvent([own, botClaim, botDraw], 0)).toBe(botClaim);
        expect(recapEvent([own, botDraw], 0)).toBe(botDraw);
        expect(recapEvent([own], 0)).toBe(own);
        expect(
            recapEvent(
                [{ sequence: 1, type: 'row_filled', data: { faceUp: [] } }],
                0,
            ),
        ).toBeUndefined();
    });
});

describe('drawnTypes', () => {
    it("finds only the person's own cards", () => {
        expect(
            drawnTypes(
                [
                    {
                        sequence: 1,
                        type: 'blind_card_drawn',
                        data: { seat: 0, type: '8' },
                    },
                    {
                        sequence: 2,
                        type: 'face_up_card_drawn',
                        data: { seat: 1, type: 'taxi' },
                    },
                ],
                0,
            ),
        ).toEqual(['8']);
    });
});

describe('statusOf', () => {
    const claimAction: LegalAction = {
        kind: 'claim_route',
        ...claim('b-c'),
    };

    it.each<[string, Phase, LegalAction[], number | null, string, string]>([
        [
            'all kinds of action',
            'choose_action',
            [drawFirst, claimAction, { kind: 'draw_trips' }],
            null,
            'Your turn',
            'Draw cards, claim a route or draw trips.',
        ],
        [
            'no claimable route',
            'choose_action',
            [drawFirst, { kind: 'draw_trips' }],
            null,
            'Your turn',
            'Draw cards or draw trips.',
        ],
        [
            'one kind of action',
            'choose_action',
            [claimAction],
            null,
            'Your turn',
            'Claim a route.',
        ],
        [
            'only pass',
            'choose_action',
            [{ kind: 'pass' }],
            null,
            'No moves left',
            'You can only pass this turn.',
        ],
        [
            'second card',
            'choose_second_card',
            [drawFirst],
            null,
            'Draw one more card',
            'Choose a card or draw from the deck.',
        ],
        [
            'last round',
            'choose_second_card',
            [drawFirst],
            1,
            'Your last turn',
            'Choose a card or draw from the deck.',
        ],
        [
            'starting trips',
            'starting_trips',
            [
                { kind: 'keep_trips', tripIds: ['x', 'y', 'z'] },
                { kind: 'keep_trips', tripIds: ['x', 'y'] },
            ],
            null,
            'Choose your trips',
            'Keep at least 2.',
        ],
        [
            'drawn trips',
            'choose_trips',
            [{ kind: 'keep_trips', tripIds: ['x'] }],
            null,
            'Choose trips to keep',
            'Keep at least 1.',
        ],
    ])('%s', (_, phase, legalActions, turnsLeft, title, line) => {
        expect(
            statusOf(game({ legalActions, view: { phase, turnsLeft } })),
        ).toEqual({ title, line });
    });

    it.each([
        [[1, 2], 'You won.'],
        [[2, 1], 'You came 2nd.'],
        [[1, 1], 'You share first place.'],
        [[3, 3], 'You share 3rd place.'],
    ])('finished with placements %o', (placements, line) => {
        const results = placements.map((placement, index) => ({
            seat: index,
            score: 0,
            placement,
            completedTripIds: [],
            missedTripIds: [],
            longestRoute: { length: 0 },
        }));

        expect(
            statusOf(game({ results, view: { phase: 'finished' } })),
        ).toEqual({ title: 'Game over', line });
    });
});

describe('waiting in a room game', () => {
    const person = {
        avatar: null,
        botLevel: null,
        heldByBot: false,
        left: false,
    };
    const seats = ['You', 'Anna', 'Bo'].map((name) => ({ name, ...person }));
    const room = (
        view: Partial<GameData['view']>,
        rest: Partial<Omit<GameData, 'view'>> = {},
    ) =>
        game({
            isRoom: true,
            seats,
            ...rest,
            view: {
                turnOrder: [2, 0, 1],
                seats: [seat(), seat(), seat()],
                ...view,
            },
        });

    it.each<[string, GameData, string, string]>([
        ['next', room({ activeSeat: 2 }), 'Bo is choosing', 'You are next.'],
        [
            'two turns away, across the end of the order',
            room({ activeSeat: 1 }),
            'Anna is choosing',
            '2 turns until yours.',
        ],
        [
            'last round, own turn to come',
            room({ activeSeat: 2, turnsLeft: 2 }),
            'Bo is choosing',
            'You are next.',
        ],
        [
            'last round, own turn over',
            room({ activeSeat: 1, turnsLeft: 2 }),
            'Anna is choosing',
            'You have no more turns.',
        ],
        [
            'the second card of another',
            room({ activeSeat: 1, phase: 'choose_second_card' }),
            'Anna is choosing',
            '2 turns until yours.',
        ],
        [
            'one person chooses starting trips',
            room({
                activeSeat: null,
                phase: 'starting_trips',
                seats: [seat(), seat(), seat({ tripCount: 0 })],
            }),
            'Waiting for the others',
            'Bo is choosing trips.',
        ],
        [
            'two people choose starting trips',
            room({
                activeSeat: null,
                phase: 'starting_trips',
                seats: [seat(), seat({ tripCount: 0 }), seat({ tripCount: 0 })],
            }),
            'Waiting for the others',
            '2 players are choosing trips.',
        ],
        [
            'a bot holds the seat',
            room(
                { activeSeat: 0 },
                { seats: seats.with(0, { ...seats[0], heldByBot: true }) },
            ),
            'A bot has your seat',
            'Take it back to play from your next turn.',
        ],
        [
            'a bot finishes the turn after the seat was taken back',
            room({ activeSeat: 0 }),
            'A bot is playing your turn',
            'You play from your next turn.',
        ],
    ])('%s', (_, position, title, line) => {
        expect(statusOf(position)).toEqual({ title, line });
    });

    it('is waiting without actions, but not at the end or against bots only', () => {
        expect(isWaiting(room({}))).toBe(true);
        expect(isWaiting(room({}, { legalActions: [drawFirst] }))).toBe(false);
        expect(isWaiting(room({}, { results: [] }))).toBe(false);
        expect(isWaiting(game())).toBe(false);
    });

    it.each<[string, Partial<GameData['view']>, string]>([
        [
            'what it costs',
            { activeSeat: 1, cards: ['3', '3', '3', '3', 'taxi'] },
            'Not your turn. You need 3 Line 3 cards. You have 4, plus 1 taxi.',
        ],
        [
            'the same during the second card of another',
            { activeSeat: 1, phase: 'choose_second_card' },
            'Not your turn. You need 3 Line 3 cards. You have 0, plus 0 taxis.',
        ],
        [
            'too few cars, which no turn changes',
            { activeSeat: 1, seats: [seat({ carsLeft: 2 }), seat(), seat()] },
            'You need 3 cars and have 2 left.',
        ],
    ])('tells why a route cannot be claimed: %s', (_, view, reason) => {
        expect(unavailableReason(routeById('a-b-a'), room(view), rules)).toBe(
            reason,
        );
    });

    it('finds a chosen payment again by what is paid, not by its number', () => {
        const chosen = { action: 4, type: '1', taxis: 1 } as const;

        expect(isSamePayment(chosen, { ...chosen, action: 9 })).toBe(true);
        expect(isSamePayment(chosen, { ...chosen, taxis: 0 })).toBe(false);
        expect(isSamePayment(chosen, { ...chosen, type: '2' })).toBe(false);
    });
});

describe('trip choice', () => {
    const legalActions: LegalAction[] = [
        { kind: 'keep_trips', tripIds: ['x', 'y'] },
        { kind: 'keep_trips', tripIds: ['x', 'z'] },
        { kind: 'keep_trips', tripIds: ['x', 'y', 'z'] },
    ];

    it('finds the smallest number to keep', () => {
        expect(minimumTrips(legalActions)).toBe(2);
    });

    it('finds the action for a selection in any order', () => {
        expect(findKeepTripsAction(legalActions, ['z', 'x'])).toBe(1);
        expect(findKeepTripsAction(legalActions, ['x'])).toBe(-1);
    });
});

describe('routeStatus', () => {
    it.each<[string, number, string[], string[], string, boolean]>([
        ['open', 2, [], [], 'open', false],
        ['claimed', 5, [], ['a-b-a'], 'claimed', false],
        ['closed at the limit', 4, [], ['a-b-b'], 'closed', true],
        ['still open above it', 5, [], ['a-b-b'], 'open', false],
        ['own parallel at it', 4, ['a-b-b'], [], 'own_parallel', true],
        ['own parallel above it', 5, ['a-b-b'], [], 'own_parallel', false],
    ])('%s', (_, seatCount, own, others, status, closedForAll) => {
        const seats = Array.from({ length: seatCount }, () => seat());
        seats[0].claims = own.map(claim);
        seats[1].claims = others.map(claim);
        const current = game({ view: { seats } });
        const owners = claimedRoutes(current);

        expect([
            routeStatus(routeById('a-b-a'), owners, current, rules),
            isClosedForAll(routeById('a-b-a'), owners, current, rules),
        ]).toEqual([status, closedForAll]);
    });
});

describe('unavailableReason', () => {
    it.each<[string, Parameters<typeof game>[0], string, string]>([
        [
            'finished',
            { view: { phase: 'finished' } },
            'a-b-a',
            'The game is over.',
        ],
        [
            'claimed',
            { view: { seats: [seat(), seat({ claims: [claim('a-b-a')] })] } },
            'a-b-a',
            'Claimed by Birgitta.',
        ],
        [
            'own parallel',
            { view: { seats: [seat({ claims: [claim('a-b-b')] }), seat()] } },
            'a-b-a',
            'You already have the parallel route.',
        ],
        [
            'closed',
            { view: { seats: [seat(), seat({ claims: [claim('a-b-b')] })] } },
            'a-b-a',
            'Closed because Birgitta has the parallel route.',
        ],
        [
            'choosing trips',
            { view: { phase: 'starting_trips' } },
            'a-b-a',
            'Choose your trips first.',
        ],
        [
            'second card',
            { view: { phase: 'choose_second_card' } },
            'a-b-a',
            'Draw your second card first.',
        ],
        [
            'too few cars',
            { view: { seats: [seat({ carsLeft: 1 }), seat()] } },
            'a-b-a',
            'You need 3 cars and have 1 left.',
        ],
        [
            'typed route',
            { view: { cards: ['3', 'taxi'] } },
            'a-b-a',
            'You need 3 Line 3 cards. You have 1, plus 1 taxi.',
        ],
        [
            'one card',
            { view: { cards: [] } },
            'b-c',
            'You need 1 Ferry card. You have 0, plus 0 taxis.',
        ],
        [
            'any type',
            { view: { cards: ['1'] } },
            'a-b-b',
            'You need 3 cards of one type. Taxis can replace any of them.',
        ],
    ])('%s', (_, overrides, routeId, reason) => {
        expect(
            unavailableReason(routeById(routeId), game(overrides), rules),
        ).toBe(reason);
    });
});

describe('listRoutes', () => {
    it.each([
        ['most points first', [], ['a-b-a', 'a-b-b', 'b-c']],
        ['claimable first', ['b-c'], ['b-c', 'a-b-a', 'a-b-b']],
    ])('%s', (_, claimable, ids) => {
        expect(
            listRoutes([...map.routes].reverse(), new Set(claimable), map).map(
                ({ id }) => id,
            ),
        ).toEqual(ids);
    });
});

describe('board geometry', () => {
    it('shifts -a to the left and -b to the right of the direction of travel', () => {
        expect(routeLine(routeById('a-b-a'), map, 7)).toEqual({
            x: 100,
            y: 93,
            angle: 0,
            length: 200,
        });
        expect(routeLine(routeById('a-b-b'), map, 7).y).toBe(107);
        expect(routeLine(routeById('b-c'), map, 7)).toEqual({
            x: 300,
            y: 100,
            angle: 90,
            length: 200,
        });
    });

    it('knows the side of a parallel route', () => {
        expect(map.routes.map(parallelSide)).toEqual([-1, 1, 0]);
    });

    it('finds the middle of the box around some points', () => {
        expect(
            middleOf([
                { x: 0, y: 40 },
                { x: 10, y: 0 },
                { x: 100, y: 20 },
            ]),
        ).toEqual({ x: 50, y: 20 });
    });

    it('finds every route within the distance of a point', () => {
        const ids = (x: number, y: number) =>
            routesNear({ x, y }, 22, map, 7).map(({ id }) => id);

        expect(ids(200, 110)).toEqual(['a-b-a', 'a-b-b']);
        expect(ids(200, 125)).toEqual(['a-b-b']);
        expect(ids(300, 200)).toEqual(['b-c']);
        expect(ids(300, 340)).toEqual([]);
    });

    it('keeps the scale when the points fit and otherwise uses the largest that does', () => {
        const points = [
            { x: 100, y: 100 },
            { x: 300, y: 200 },
        ];

        expect(fitScale(points, 1, 0.2, { width: 272, height: 272 })).toBe(1);
        expect(fitScale(points, 1.5, 0.2, { width: 272, height: 272 })).toBe(1);
        expect(fitScale(points, 0.3, 0.3, { width: 375, height: 247 })).toBe(
            0.3,
        );
    });

    it('never goes below the scale that shows the whole map, also on a low or unmeasured board', () => {
        const points = [
            { x: 100, y: 100 },
            { x: 300, y: 700 },
        ];

        expect(fitScale(points, 1, 0.13, { width: 375, height: 107 })).toBe(
            0.13,
        );
        expect(fitScale(points, 0, 0, { width: 0, height: 0 })).toBe(0);
    });
});

describe('isStrayPress', () => {
    it.each([
        ['at once', 1000, true],
        ['just within 400 ms', 1399, true],
        ['after 400 ms', 1400, false],
    ])('%s', (_, now, isStray) => {
        expect(isStrayPress(now, 1000)).toBe(isStray);
    });

    it('accepts the first press of all', () => {
        expect(isStrayPress(0, -Infinity)).toBe(false);
    });
});

describe('newRouteIds', () => {
    it('finds the claims by others only', () => {
        const claimBy = (seat: number, routeId: string) =>
            ({
                sequence: 1,
                type: 'route_claimed',
                data: { seat, points: 1, ...claim(routeId) },
            }) as GameEvent;

        expect(
            newRouteIds(
                game({
                    events: [
                        claimBy(0, 'a-b-a'),
                        claimBy(1, 'b-c'),
                        { sequence: 2, type: 'passed', data: { seat: 1 } },
                    ],
                }),
            ),
        ).toEqual(['b-c']);
    });
});

describe('scoreOf', () => {
    it('uses the running score until there are results', () => {
        const view = { seats: [seat({ score: 12 }), seat({ score: 3 })] };
        const results = [20, -5].map((score, index) => ({
            seat: index,
            score,
            placement: index + 1,
            completedTripIds: [],
            missedTripIds: [],
            longestRoute: { length: 0 },
        }));

        expect(scoreOf(game({ view }), 1)).toBe(3);
        expect(scoreOf(game({ view, results }), 1)).toBe(-5);
    });
});

describe('phases and actions', () => {
    it('knows the phases in which trips are chosen', () => {
        const phases: Phase[] = [
            'starting_trips',
            'choose_action',
            'choose_second_card',
            'choose_trips',
            'finished',
        ];

        expect(phases.filter(isChoosingTrips)).toEqual([
            'starting_trips',
            'choose_trips',
        ]);
    });

    it('knows when passing is all that is left', () => {
        expect(canOnlyPass([{ kind: 'pass' }])).toBe(true);
        expect(canOnlyPass([drawFirst])).toBe(false);
        expect(canOnlyPass([])).toBe(false);
    });
});

describe('labels', () => {
    it('reads the points of a route from the rules', () => {
        expect(routePoints(routeById('a-b-a'), rules)).toBe(9);
        expect(routePoints(routeById('b-c'), rules)).toBe(2);
    });

    it('names placements, types and ends', () => {
        expect([1, 2, 3, 4, 5].map(ordinal)).toEqual([
            '1st',
            '2nd',
            '3rd',
            '4th',
            '5th',
        ]);
        expect([typeName('8'), typeName('ferry'), typeName(null)]).toEqual([
            'Line 8',
            'Ferry',
            'Any type',
        ]);
        expect(endsLabel(map.trips[0], map)).toBe('Alfa – Gamma');
        expect(endsLabel(map.trips[0], map, 'to')).toBe('Alfa to Gamma');
    });
});

describe('signed', () => {
    it('uses a real minus sign', () => {
        expect([signed(-3), signed(0), signed(4)]).toEqual(['−3', '0', '4']);
    });
});

describe('typeNameInSentence', () => {
    it('writes the name in lower case in Swedish only', () => {
        setLocaleFrom({
            locale: 'sv',
            translations: { locale: 'sv', texts: { Bike: 'Cykel' } },
        });

        expect(typeNameInSentence('bike')).toBe('cykel');

        setLocaleFrom({
            locale: 'en',
            translations: { locale: 'en', texts: {} },
        });

        expect(typeNameInSentence('bike')).toBe('Bike');
    });
});

describe('the letters of the trips', () => {
    const places = ['t1', 't2', 't3', 't4', 't5'];
    const tripMap: GameMap = {
        ...map,
        trips: places.map((id) => ({ id, from: 'a', to: 'c', points: 5 })),
    };

    function holding(
        trips: string[],
        extra: {
            completed?: string[];
            offered?: string[];
            isOver?: boolean;
        } = {},
    ): GameData {
        return {
            completedTripIds: extra.completed ?? [],
            results: extra.isOver ? [] : null,
            view: { trips, offeredTrips: extra.offered ?? [] },
        } as unknown as GameData;
    }

    const held = (game: GameData) =>
        heldTrips(game, tripMap).map(({ trip, letter }) => trip.id + letter);

    const marked = (
        game: GameData,
        selected: string[] = [],
        shown: string | null = null,
    ) =>
        markedTrips(game, tripMap, selected, shown).map(
            ({ trip, letter, hasLine }) =>
                trip.id + letter + (hasLine ? ' line' : ''),
        );

    it('go from A to Z, and then on with A1', () => {
        expect([0, 1, 25, 26, 27, 37].map(tripLetter)).toEqual([
            'A',
            'B',
            'Z',
            'A1',
            'B1',
            'L1',
        ]);
        expect(
            new Set(Array.from({ length: 38 }, (_, place) => tripLetter(place)))
                .size,
        ).toBe(38);
    });

    it('stay when more trips come, and when one is completed', () => {
        expect(held(holding(['t3', 't1']))).toEqual(['t3A', 't1B']);
        expect(held(holding(['t3', 't1', 't2']))).toEqual([
            't3A',
            't1B',
            't2C',
        ]);
        expect(
            held(holding(['t3', 't1', 't2'], { completed: ['t3'] })),
        ).toEqual(['t3A', 't1B', 't2C']);
    });

    it('stand on the board for every trip that is not completed', () => {
        expect(marked(holding(['t3', 't1'], { completed: ['t3'] }))).toEqual([
            't1B',
        ]);
    });

    it('stand there for a completed trip only while you show it, once, and with its line', () => {
        const game = holding(['t3', 't1'], { completed: ['t3'] });

        expect(marked(game, [], 't3')).toEqual(['t3A line', 't1B']);
        expect(marked(game, [], 't1')).toEqual(['t1B line']);
    });

    it('of the offered trips are the next ones', () => {
        expect(marked(holding([], { offered: ['t1', 't2'] }), ['t2'])).toEqual([
            't1A',
            't2B line',
        ]);
        expect(
            marked(holding(['t5', 't4'], { offered: ['t1', 't2'] }), ['t1']),
        ).toEqual(['t5A', 't4B', 't1C line', 't2D']);
    });

    it('leave the board when the game is over, except for the trip you show', () => {
        const game = holding(['t3', 't1'], { isOver: true });

        expect(marked(game)).toEqual([]);
        expect(marked(game, [], 't1')).toEqual(['t1B line']);
    });
});
