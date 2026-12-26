import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import type { GameData, GameEvent, GameMap, Rules } from '../types/game';
import {
    PATIENCE,
    bannersAfter,
    bannersAfterPick,
    clockDifference,
    gameNews,
    hasMovedOn,
    hasOtherMoves,
    haveClocksParted,
    inTime,
    isLeaveUnknown,
    joinGames,
    lastSecondsLine,
    mustPollAfter,
    positionNews,
    secondsLeft,
    timeAnnouncement,
    timeLabel,
    unconfirmedTakeBack,
} from './live';
import type { Banners, SocketNews } from './live';

const rules: Rules = {
    routePoints: { 1: 2 },
    closedParallelSeats: 3,
    longestRouteBonus: 10,
    lastRoundCars: 3,
};

const map: GameMap = {
    stations: [
        { id: 'a', name: 'Alfa', x: 0, y: 0 },
        { id: 'b', name: 'Beta', x: 1, y: 0 },
    ],
    routes: [
        { id: 'a-b', from: 'a', to: 'b', length: 1, type: '1', parallel: null },
    ],
    trips: [],
};

const NOBODY_HELD = { heldByBot: false, left: false };
const DRAW = { kind: 'draw_blind' } as const;
const DEADLINE = '2026-12-14T12:01:30.000000Z';

/** A room game of you, Anna and a bot, in which Anna is to act. */
function game(
    overrides: Partial<Omit<GameData, 'view'>> & {
        view?: Partial<GameData['view']>;
    } = {},
): GameData {
    const { view, ...rest } = overrides;
    const seat = {
        carsLeft: 45,
        score: 0,
        cardCount: 4,
        tripCount: 2,
        claims: [],
    };

    return {
        id: 'game',
        channel: 'games.game',
        isRoom: true,
        version: 5,
        status: 'playing',
        deadline: DEADLINE,
        serverTime: '2026-12-14T12:00:00.000000Z',
        missedTurns: 0,
        isAccountSeat: false,
        seats: [
            { name: 'You', avatar: null, botLevel: null, ...NOBODY_HELD },
            { name: 'Anna', avatar: null, botLevel: null, ...NOBODY_HELD },
            {
                name: 'Birgitta',
                avatar: null,
                botLevel: 'easy',
                ...NOBODY_HELD,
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
            activeSeat: 1,
            turnOrder: [0, 1, 2],
            turnsLeft: null,
            faceUp: [],
            deckCount: 10,
            discardCount: 0,
            tripDeckCount: 10,
            cards: [],
            trips: [],
            offeredTrips: [],
            seats: [seat, seat, seat],
            ...view,
        },
    };
}

function passed(sequence: number): GameEvent {
    return { sequence, type: 'passed', data: { seat: 1 } };
}

function claimed(sequence: number, seat: number): GameEvent {
    return {
        sequence,
        type: 'route_claimed',
        data: { seat, points: 2, routeId: 'a-b', type: '1', taxis: 0 },
    };
}

function results(): NonNullable<GameData['results']> {
    return [1, 2, 3].map((placement, seat) => ({
        seat,
        score: 0,
        placement,
        completedTripIds: [],
        missedTripIds: [],
        longestRoute: { length: 0 },
    }));
}

describe('the countdown', () => {
    const noon = Date.parse('2026-12-14T12:00:00.000Z');

    it('knows how far the clock of the server is ahead', () => {
        expect(clockDifference('2026-12-14T12:00:00.250000Z', noon)).toBe(250);
        expect(clockDifference('2026-12-14T11:59:00.000000Z', noon)).toBe(
            -60_000,
        );
    });

    it.each([
        ['a whole second', 30_000, 30],
        ['just over', 29_001, 30],
        ['the last moment', 1, 1],
        ['time is up', 0, 0],
        ['long ago', -5000, 0],
    ])('rounds up and stops at zero: %s', (_, left, seconds) => {
        expect(secondsLeft(noon + left, noon)).toBe(seconds);
    });

    it.each([
        [90, '1:30'],
        [60, '1:00'],
        [9, '0:09'],
        [0, '0:00'],
    ])('shows %i seconds as %s', (seconds, label) => {
        expect(timeLabel(seconds)).toBe(label);
    });

    it.each([
        ['nothing yet', 32, 31, null],
        ['30 seconds', 31, 30, '30 seconds left.'],
        ['30 only once', 30, 29, null],
        ['10 seconds', 11, 10, '10 seconds left.'],
        ['nothing at the end', 1, 0, null],
        ['the true number after a pause', 40, 6, '6 seconds left.'],
        ['nothing when the pause was too long', 40, 0, null],
    ])('announces %s', (_, before, now, text) => {
        expect(timeAnnouncement(before, now)).toBe(text);
    });

    it.each([
        ['starting_trips', 'Trips A and B are kept when time is up.'],
        ['choose_action', 'A bot plays your turn when time is up.'],
        ['choose_second_card', 'A bot draws your card when time is up.'],
        ['choose_trips', 'A bot chooses for you when time is up.'],
    ] as const)('says what happens at the end of %s', (phase, line) => {
        expect(lastSecondsLine(phase)).toBe(line);
    });
});

describe('inTime', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('gives the answer and cancels nothing', async () => {
        const cancel = vi.fn();

        const answer = inTime((onCancelToken) => {
            onCancelToken({ cancel });

            return Promise.resolve('position');
        });

        await expect(answer).resolves.toBe('position');
        vi.advanceTimersByTime(PATIENCE);
        expect(cancel).not.toHaveBeenCalled();
    });

    it('cancels a request without an answer after 10 seconds', async () => {
        const cancel = vi.fn();

        const answer = inTime((onCancelToken) => {
            onCancelToken({ cancel });

            return new Promise(() => {});
        });

        vi.advanceTimersByTime(9999);
        expect(cancel).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(cancel).toHaveBeenCalledOnce();
        await expect(answer).resolves.toBeNull();
    });
});

describe('haveClocksParted', () => {
    it.each([
        ['the clock was set forward', 600_000, true],
        ['the clock was set back', -600_000, true],
        ['the clock is corrected little by little', 3, false],
    ])('%s', (_, change, expected) => {
        expect(haveClocksParted(5000, 5000 + change)).toBe(expected);
    });
});

describe('mustPollAfter', () => {
    it.each<[string, SocketNews[], boolean]>([
        ['the socket is still opening', ['connecting'], true],
        ['the socket is open but the channel is not', ['connected'], true],
        ['the channel is open', ['connected', 'subscribed'], false],
        [
            'an open connection is told twice',
            ['connected', 'subscribed', 'connected'],
            false,
        ],
        [
            'the connection was lost',
            ['connected', 'subscribed', 'disconnected'],
            true,
        ],
        [
            'the connection is back but the channel is not',
            ['connected', 'subscribed', 'connecting', 'connected'],
            true,
        ],
        [
            'the channel is back too',
            ['connected', 'subscribed', 'failed', 'connected', 'subscribed'],
            false,
        ],
    ])('%s', (_, news, expected) => {
        expect(
            news.reduce(
                (mustPoll, next) => mustPollAfter(next, mustPoll),
                true,
            ),
        ).toBe(expected);
    });
});

describe('joinGames', () => {
    const shown = game({ version: 5, events: [passed(8), passed(9)] });

    it('keeps the shown position when the other is older or the same', () => {
        expect(joinGames(shown, game({ version: 4 }))).toBe(shown);
        expect(joinGames(shown, game({ version: 5 }))).toBe(shown);
    });

    it('takes a newer position and adds its events to the list', () => {
        const joined = joinGames(
            shown,
            game({ version: 6, events: [passed(10)] }),
        );

        expect(joined.version).toBe(6);
        expect(joined.events.map(({ sequence }) => sequence)).toEqual([
            8, 9, 10,
        ]);
    });

    it('never lists an event twice, nor one from before the list began', () => {
        const joined = joinGames(
            shown,
            game({
                version: 7,
                events: [passed(6), passed(9), passed(10)],
            }),
        );

        expect(joined.events.map(({ sequence }) => sequence)).toEqual([
            8, 9, 10,
        ]);
    });
});

describe('hasOtherMoves', () => {
    it('is true only when a control for a move comes, goes or changes', () => {
        expect(hasOtherMoves(game(), game({ legalActions: [DRAW] }))).toBe(
            true,
        );
        expect(hasOtherMoves(game({ legalActions: [DRAW] }), game())).toBe(
            true,
        );
        expect(
            hasOtherMoves(
                game({ legalActions: [DRAW] }),
                game({ version: 6, legalActions: [DRAW] }),
            ),
        ).toBe(false);
    });
});

describe('gameNews', () => {
    const ownTurn = {
        legalActions: [DRAW],
        view: { activeSeat: 0 },
    };

    it.each<[string, GameData, GameData, string]>([
        [
            'another person is to act',
            game({ view: { activeSeat: 2 }, deadline: null }),
            game({ version: 6 }),
            'Anna is choosing.',
        ],
        ['the same person is still to act', game(), game({ version: 6 }), ''],
        [
            'a bot is to act',
            game(),
            game({ version: 6, deadline: null, view: { activeSeat: 2 } }),
            '',
        ],
        [
            'a bot plays for the person who is to act',
            game({ view: { activeSeat: 2 }, deadline: null }),
            game({
                version: 6,
                deadline: null,
                seats: game().seats.with(1, {
                    name: 'Anna',
                    avatar: null,
                    botLevel: null,
                    heldByBot: true,
                    left: false,
                }),
            }),
            'A bot now plays for Anna.',
        ],
        [
            'the own turn comes, with claims since the own last move',
            game({ events: [claimed(1, 1)] }),
            game({ version: 6, events: [passed(2)], ...ownTurn }),
            'Your turn. Draw cards. 1 new route claimed.',
        ],
        [
            'claims, the last round and the turn, in that order',
            game({ view: { activeSeat: 2 } }),
            game({
                version: 6,
                events: [
                    {
                        sequence: 4,
                        type: 'last_round_started',
                        data: { seat: 1 },
                    },
                    claimed(3, 1),
                ],
                view: { turnsLeft: 3 },
            }),
            'Anna claimed Alfa – Beta for 2 points. Anna has 2 cars or fewer left. Everyone gets one last turn. Anna is choosing.',
        ],
        [
            'the own move starts the last round',
            game({ legalActions: [DRAW], view: { activeSeat: 0 } }),
            game({
                version: 6,
                events: [
                    claimed(3, 0),
                    {
                        sequence: 4,
                        type: 'last_round_started',
                        data: { seat: 0 },
                    },
                ],
                view: { turnsLeft: 3 },
            }),
            'You have 2 cars or fewer left. Everyone gets one last turn. Anna is choosing.',
        ],
        [
            'the end',
            game(),
            game({
                version: 6,
                results: results(),
                view: { phase: 'finished', activeSeat: null },
            }),
            'Game over. You won.',
        ],
    ])('%s', (_, before, after, news) => {
        expect(gameNews(before, joinGames(before, after), map, rules)).toBe(
            news,
        );
    });

    it.each([
        [
            { heldByBot: false },
            { heldByBot: true },
            'A bot now plays for Anna.',
        ],
        [
            { heldByBot: false },
            { heldByBot: true, left: true },
            'Anna left. A bot plays for them.',
        ],
        [
            { heldByBot: true },
            { heldByBot: true, left: true },
            'Anna left. A bot plays for them.',
        ],
        [{ heldByBot: true }, { heldByBot: false }, 'Anna is back.'],
    ])('tells who plays a seat: %o to %o', (before, after, news) => {
        const withAnna = (version: number, anna: object) =>
            game({
                version,
                deadline: null,
                view: { activeSeat: 2 },
                seats: game().seats.with(1, {
                    ...game().seats[1],
                    ...anna,
                }),
            });

        expect(
            gameNews(withAnna(5, before), withAnna(6, after), map, rules),
        ).toBe(news);
    });

    it('leaves the own seat to the banner', () => {
        const held = game().seats.with(0, {
            ...game().seats[0],
            heldByBot: true,
        });

        expect(
            gameNews(game(), game({ version: 6, seats: held }), map, rules),
        ).toBe('');
    });
});

describe('positionNews', () => {
    it.each<[string, GameData, string]>([
        [
            'the second card',
            game({
                legalActions: [DRAW],
                view: { activeSeat: 0, phase: 'choose_second_card' },
            }),
            'Draw one more card. Choose a card or draw from the deck.',
        ],
        [
            'own starting trips chosen',
            game({
                view: {
                    phase: 'starting_trips',
                    activeSeat: null,
                    seats: game().view.seats.with(1, {
                        ...game().view.seats[1],
                        tripCount: 0,
                    }),
                },
            }),
            'Waiting for the others. Anna is choosing trips.',
        ],
        ['a person next', game(), 'Anna is choosing.'],
        ['a bot next', game({ view: { activeSeat: 2 } }), ''],
    ])('%s', (_, position, news) => {
        expect(positionNews(position)).toBe(news);
    });
});

describe('bannersAfter', () => {
    const none: Banners = { failure: null, notice: null };
    const offline: Banners = {
        failure: { kind: 'offline', action: 3 },
        notice: null,
    };
    const choosing = (version: number, serverTime?: string) =>
        game({
            version,
            ...(serverTime === undefined ? {} : { serverTime }),
            legalActions: [{ kind: 'keep_trips', tripIds: ['x', 'y'] }],
            view: {
                phase: 'starting_trips',
                activeSeat: null,
                offeredTrips: ['x', 'y', 'z'],
            },
        });
    const ownSeat = (heldByBot: boolean) =>
        game().seats.with(0, { ...game().seats[0], heldByBot });

    it.each([
        ['the same version', game(), game(), false],
        ['a newer version', game(), game({ version: 6 }), true],
        ['starting trips still to choose', choosing(5), choosing(6), false],
        ['starting trips chosen', choosing(5), game({ version: 6 }), true],
    ])(
        'knows whether a move without an answer can be tried again: %s',
        (_, before, after, expected) => {
            expect(hasMovedOn(before, after)).toBe(expected);
        },
    );

    it('never keeps a move for a newer list of actions', () => {
        expect(bannersAfter(offline, game(), game({ version: 6 }))).toEqual({
            failure: null,
            notice: 'outdated',
        });
    });

    it('keeps a failed choice of starting trips while they are still to choose', () => {
        expect(bannersAfter(offline, choosing(5), choosing(6))).toEqual(
            offline,
        );
        expect(
            bannersAfter(offline, choosing(5), game({ version: 6 })),
        ).toEqual({ failure: null, notice: 'outdated' });
    });

    it('tells that the starting trips were kept when time ran out', () => {
        const after = game({
            version: 6,
            serverTime: '2026-12-14T12:01:31.000000Z',
        });

        expect(bannersAfter(none, choosing(5), after).notice).toBe(
            'kept_trips',
        );
    });

    it('does not blame the time when the trips were chosen in another window', () => {
        expect(
            bannersAfter(none, choosing(5), game({ version: 6 })).notice,
        ).toBeNull();
    });

    it('tells of the first missed turn once', () => {
        const missed = game({ version: 6, missedTurns: 1 });

        expect(bannersAfter(none, game(), missed).notice).toBe('missed_turn');
        expect(
            bannersAfter(none, missed, game({ version: 7, missedTurns: 1 }))
                .notice,
        ).toBeNull();
    });

    it('drops the warning when a bot has the seat', () => {
        expect(
            bannersAfter(
                { failure: null, notice: 'missed_turn' },
                game({ missedTurns: 1 }),
                game({ version: 6, missedTurns: 2, seats: ownSeat(true) }),
            ),
        ).toEqual(none);
    });

    it('forgets a failed take-back when there is nothing to take back', () => {
        const failed: Banners = {
            failure: { kind: 'take_back_offline' },
            notice: null,
        };
        const held = game({ seats: ownSeat(true) });

        expect(bannersAfter(failed, held, { ...held, version: 6 })).toEqual(
            failed,
        );
        expect(bannersAfter(failed, held, game({ version: 6 }))).toEqual(none);
    });

    it('removes the good news of a seat taken back when the own turn comes', () => {
        const takenBack: Banners = { failure: null, notice: 'taken_back' };

        expect(bannersAfter(takenBack, game(), game({ version: 6 }))).toEqual(
            takenBack,
        );
        expect(
            bannersAfter(
                takenBack,
                game(),
                game({ version: 6, legalActions: [DRAW] }),
            ),
        ).toEqual(none);
    });

    it('clears warnings about turns when the game ends', () => {
        expect(
            bannersAfter(
                { failure: null, notice: 'missed_turn' },
                game({ missedTurns: 1 }),
                game({ version: 6, missedTurns: 1, results: results() }),
            ),
        ).toEqual(none);
    });
});

describe('bannersAfterPick', () => {
    it('takes away the offer to send the old choice again', () => {
        expect(
            bannersAfterPick({
                failure: { kind: 'server', action: 3 },
                notice: null,
            }),
        ).toEqual({ failure: null, notice: null });
    });

    it('keeps what is still to be found out or done', () => {
        const others: Banners[] = [
            { failure: { kind: 'offline', action: 3 }, notice: null },
            { failure: { kind: 'expired' }, notice: null },
            { failure: { kind: 'take_back_server' }, notice: null },
            { failure: null, notice: 'missed_turn' },
        ];

        for (const banners of others) {
            expect(bannersAfterPick(banners)).toEqual(banners);
        }
    });
});

describe('isLeaveUnknown', () => {
    it('keeps the wish to leave only when the server may have done it', () => {
        expect(isLeaveUnknown({ kind: 'unconfirmed' })).toBe(true);

        for (const kind of ['offline', 'server', 'outdated'] as const) {
            expect(isLeaveUnknown({ kind })).toBe(false);
        }
    });
});

describe('unconfirmedTakeBack', () => {
    const ownSeat = (heldByBot: boolean) =>
        game().seats.with(0, { ...game().seats[0], heldByBot });

    it('does not say that a bot still has the seat when nothing is known', () => {
        expect(unconfirmedTakeBack(null)).toEqual({
            kind: 'take_back_unconfirmed',
        });
        expect(unconfirmedTakeBack(game({ seats: ownSeat(true) }))).toEqual({
            kind: 'take_back_offline',
        });
    });

    it('is forgotten with the next position that decides', () => {
        const unknown = unconfirmedTakeBack(null);
        const held = game({ seats: ownSeat(true) });

        expect(
            bannersAfter({ failure: unknown, notice: null }, held, {
                ...held,
                version: 6,
            }).failure,
        ).toEqual(unknown);
        expect(
            bannersAfter(
                { failure: unknown, notice: null },
                held,
                game({ version: 6 }),
            ).failure,
        ).toBeNull();
    });
});
