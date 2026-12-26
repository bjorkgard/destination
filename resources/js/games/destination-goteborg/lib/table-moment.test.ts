import { describe, expect, it } from 'vite-plus/test';
import { lampTarget } from '@/lib/lamp';
import { NO_BANNERS } from '@/lib/live';
import type { GameData, LegalAction } from '@/types/game';
import { tableMoment } from './table-moment';

type Knowledge = Parameters<typeof tableMoment>[0];

const DRAW: LegalAction = { kind: 'draw_blind' };
const DRAW_TRIPS: LegalAction = { kind: 'draw_trips' };
const CLAIM: LegalAction = {
    kind: 'claim_route',
    routeId: 'a-b',
    type: '1',
    taxis: 0,
};
const KEEP: LegalAction = { kind: 'keep_trips', tripIds: ['one'] };
const YOUR_TURN = [DRAW, CLAIM, DRAW_TRIPS];

/** A room game of you and two others, in which it is your turn. */
function game({
    view,
    ...rest
}: Partial<Omit<GameData, 'view'>> & {
    view?: Partial<GameData['view']>;
} = {}): GameData {
    return {
        isRoom: true,
        seats: [0, 1, 2].map(() => ({ heldByBot: false })),
        legalActions: YOUR_TURN,
        results: null,
        ...rest,
        view: {
            seat: 0,
            phase: 'choose_action',
            activeSeat: 0,
            seats: [0, 1, 2].map(() => ({ tripCount: 2 })),
            ...view,
        },
    } as unknown as GameData;
}

function moment(knowledge: Partial<Knowledge> = {}) {
    return tableMoment({
        game: game(),
        routeId: null,
        isDrawingTrips: false,
        banners: NO_BANNERS,
        isLost: false,
        isMovePending: false,
        isLastRoundLit: false,
        secondsLeft: null,
        isResultClosed: false,
        isWide: true,
        ...knowledge,
    });
}

const choosingTrips = game({
    legalActions: [KEEP],
    view: { phase: 'choose_trips' },
});
const onlyPass = game({ legalActions: [{ kind: 'pass' }] });
const annasTurn = game({ legalActions: [], view: { activeSeat: 1 } });
const heldByBot = game({
    legalActions: [],
    seats: [
        { heldByBot: true },
        { heldByBot: false },
        { heldByBot: false },
    ] as GameData['seats'],
    view: { activeSeat: 1 },
});
const over = game({
    legalActions: [],
    results: [],
    view: { phase: 'finished', activeSeat: null },
});
const failure = { kind: 'offline', action: 0 } as const;
const outdated = { failure: null, notice: 'outdated' } as const;

/** Starting trips, with the number that each seat has kept. */
const starting = (legalActions: LegalAction[], ...tripCounts: number[]) =>
    game({
        legalActions,
        view: {
            phase: 'starting_trips',
            activeSeat: null,
            seats: tripCounts.map((tripCount) => ({
                tripCount,
            })) as GameData['view']['seats'],
        },
    });

describe('the lamp of this game', () => {
    it.each<[string, Partial<Knowledge>, string, boolean]>([
        [
            'your first trips',
            { game: starting([KEEP], 0, 0, 0) },
            'offer',
            false,
        ],
        ['trips you drew', { game: choosingTrips }, 'offer', false],
        ['your turn', {}, 'hand', false],
        [
            'a picked route that you can claim',
            { routeId: 'a-b' },
            'route',
            true,
        ],
        [
            'a picked route that you cannot claim',
            { routeId: 'b-c' },
            'hand',
            false,
        ],
        ['the picked trips deck', { isDrawingTrips: true }, 'trips-deck', true],
        [
            'your second card',
            {
                game: game({
                    legalActions: [DRAW],
                    view: { phase: 'choose_second_card' },
                }),
            },
            'piles',
            false,
        ],
        ['a turn you can only pass', { game: onlyPass }, 'slip', false],
        ["another player's turn", { game: annasTurn }, 'seat-1', false],
        [
            "another player's turn in a game without a room",
            { game: { ...annasTurn, isRoom: false } },
            'seat-1',
            false,
        ],
        [
            'several others who choose trips',
            { game: starting([], 2, 0, 0) },
            'status',
            false,
        ],
        [
            'one other who chooses trips',
            { game: starting([], 2, 3, 0) },
            'seat-2',
            false,
        ],
        ['your last ten seconds', { secondsLeft: 10 }, 'clock', false],
        ['your last eleven seconds', { secondsLeft: 11 }, 'hand', false],
        [
            'the last ten seconds with a picked route',
            { secondsLeft: 10, routeId: 'a-b' },
            'route',
            true,
        ],
        [
            'the last ten seconds of another player',
            { secondsLeft: 10, game: annasTurn },
            'seat-1',
            false,
        ],
        [
            'a move that is being sent in the last ten seconds',
            { secondsLeft: 10, isMovePending: true },
            'hand',
            false,
        ],
        [
            'a claim that is being sent in the last ten seconds',
            { secondsLeft: 10, isMovePending: true, routeId: 'a-b' },
            'route',
            true,
        ],
        ['a lost connection', { isLost: true }, 'message', false],
        [
            'a move that was not confirmed',
            { banners: { failure, notice: null } },
            'message',
            false,
        ],
        ['a bot that has your seat', { game: heldByBot }, 'message', false],
        ['a notice, which is no problem', { banners: outdated }, 'hand', false],
        ['the end of the game', { game: over }, 'result', false],
    ])('shows %s', (_, knowledge, target, isDown) => {
        expect(lampTarget(moment(knowledge).lamp)).toMatchObject({
            target,
            isDown,
        });
    });

    it('is off when you look at the board after the end', () => {
        expect(
            lampTarget(moment({ game: over, isResultClosed: true }).lamp),
        ).toBeNull();
    });
});

describe('the slip', () => {
    it.each<[string, Partial<Knowledge>, string | null]>([
        ['nothing is picked', {}, null],
        ['you choose trips', { game: choosingTrips }, 'keep_trips'],
        ['a route is picked', { routeId: 'a-b' }, 'route'],
        [
            'a route is picked that you cannot claim',
            { routeId: 'b-c' },
            'route',
        ],
        [
            "a route is picked in another player's turn",
            { game: annasTurn, routeId: 'a-b' },
            'route',
        ],
        ['the trips deck is picked', { isDrawingTrips: true }, 'draw_trips'],
        [
            'the turn ended while the trips deck was picked',
            { isDrawingTrips: true, game: annasTurn },
            null,
        ],
        ['you can only pass', { game: onlyPass }, 'pass'],
        [
            'you choose trips and a route is picked',
            { game: choosingTrips, routeId: 'a-b' },
            'keep_trips',
        ],
        [
            'a route and the trips deck are picked',
            { routeId: 'a-b', isDrawingTrips: true },
            'route',
        ],
        [
            'you can only pass and a route is picked',
            { game: onlyPass, routeId: 'a-b' },
            'route',
        ],
        [
            'a claim is being sent',
            { routeId: 'a-b', isMovePending: true },
            'route',
        ],
    ])('when %s', (_, knowledge, slip) => {
        expect(moment(knowledge).slip).toBe(slip);
    });
});

describe('the message', () => {
    it.each<[string, Partial<Knowledge>, object | null]>([
        ['nothing', {}, null],
        [
            'a failure before all else',
            {
                game: heldByBot,
                banners: { failure, notice: 'outdated' },
                isLost: true,
            },
            { kind: 'failure', failure },
        ],
        [
            'a lost connection before a seat that a bot has',
            { game: heldByBot, banners: outdated, isLost: true },
            { kind: 'lost' },
        ],
        [
            'a seat that a bot has before a notice',
            { game: heldByBot, banners: outdated },
            { kind: 'seat_held' },
        ],
        [
            'a notice before the end',
            { game: over, banners: outdated, isResultClosed: true },
            { kind: 'notice', notice: 'outdated' },
        ],
        [
            'the end when the result is closed',
            { game: over, isResultClosed: true },
            { kind: 'over' },
        ],
        ['nothing over the result', { game: over }, null],
        [
            'a notice beside the result',
            { game: over, banners: outdated, isWide: true },
            { kind: 'notice', notice: 'outdated' },
        ],
        [
            'nothing where the result would cover it',
            { game: over, banners: { failure, notice: null }, isWide: false },
            null,
        ],
        [
            'a notice in a narrow window when the result is closed',
            {
                game: over,
                banners: outdated,
                isResultClosed: true,
                isWide: false,
            },
            { kind: 'notice', notice: 'outdated' },
        ],
        [
            'no seat that a bot has after the end',
            { game: { ...over, seats: heldByBot.seats } },
            null,
        ],
    ])('tells of %s', (_, knowledge, message) => {
        expect(moment(knowledge).message).toEqual(message);
    });

    it('lies on the open slip and takes the lamp', () => {
        const { slip, message, lamp } = moment({
            routeId: 'a-b',
            banners: { failure, notice: null },
        });

        expect(slip).toBe('route');
        expect(message).toEqual({ kind: 'failure', failure });
        expect(lampTarget(lamp)?.target).toBe('message');
    });
});

describe('the light of the last round', () => {
    const lit = (knowledge: Partial<Knowledge> = {}) =>
        lampTarget(moment({ isLastRoundLit: true, ...knowledge }).lamp);

    it('takes in the whole table, on your turn and on that of another', () => {
        const onTable = { target: 'board', pool: 'page', isDown: false };

        expect(lit()).toEqual(onTable);
        expect(lit({ game: annasTurn })).toEqual(onTable);
    });

    it.each<[string, Partial<Knowledge>, string]>([
        ['a problem', { banners: { failure, notice: null } }, 'message'],
        ['a picked route', { routeId: 'a-b' }, 'route'],
        ['your last ten seconds', { secondsLeft: 10 }, 'clock'],
    ])('gives way to %s', (_, knowledge, target) => {
        expect(lit(knowledge)?.target).toBe(target);
    });
});
