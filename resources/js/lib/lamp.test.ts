import { describe, expect, it } from 'vite-plus/test';
import { lampTarget } from './lamp';
import type { LampAim, LampState } from './lamp';

/** A table where nothing has happened yet. */
const quiet: LampState<string> = {
    problem: null,
    deciding: null,
    picked: null,
    lastEvent: null,
    moment: null,
    actingSeats: [],
    isMovePending: false,
    isOver: false,
    secondsLeft: null,
    names: { status: 'status', clock: 'clock', result: 'result' },
};

const yourTurn = { ...quiet, deciding: 'hand', actingSeats: ['seat-0'] };
const picked = { ...yourTurn, picked: 'route' };
const sent = { ...picked, isMovePending: true };

const onHand: LampAim = { target: 'hand', pool: 'area', isDown: false };
const onRoute: LampAim = { target: 'route', pool: 'object', isDown: true };
const onAnna: LampAim = { target: 'seat-1', pool: 'object', isDown: false };
const onResult: LampAim = { target: 'result', pool: 'page', isDown: false };

describe('the lamp through a game', () => {
    it.each<[string, LampState<string>, LampAim]>([
        [
            'everyone picks their first trips',
            {
                ...quiet,
                deciding: 'trips',
                actingSeats: ['seat-0', 'seat-1', 'seat-2'],
            },
            { target: 'trips', pool: 'area', isDown: false },
        ],
        ['your turn opens', yourTurn, onHand],
        ['you pick a route', picked, onRoute],
        [
            'you may draw another card',
            { ...yourTurn, deciding: 'piles' },
            { target: 'piles', pool: 'area', isDown: false },
        ],
        ['the server has not answered a picked move', sent, onRoute],
        [
            'the server has not answered a move without a choice',
            { ...yourTurn, deciding: 'piles', isMovePending: true },
            { target: 'piles', pool: 'area', isDown: false },
        ],
        ["Anna's turn", { ...quiet, actingSeats: ['seat-1'] }, onAnna],
        [
            'several others still choose',
            { ...quiet, actingSeats: ['seat-1', 'seat-2', 'seat-3'] },
            { target: 'status', pool: 'object', isDown: false },
        ],
        [
            'ten seconds left and nothing picked',
            { ...yourTurn, secondsLeft: 10 },
            { target: 'clock', pool: 'object', isDown: false },
        ],
        [
            'ten seconds left and something picked',
            { ...picked, secondsLeft: 10 },
            onRoute,
        ],
        [
            'the connection is lost',
            { ...yourTurn, problem: 'message' },
            { target: 'message', pool: 'object', isDown: false },
        ],
        ['the game is over', { ...quiet, isOver: true }, onResult],
    ])('%s', (_, state, answer) => {
        expect(lampTarget(state)).toEqual(answer);
    });
});

it('stays on the hand until the last ten seconds', () => {
    expect(lampTarget({ ...yourTurn, secondsLeft: 11 })).toEqual(onHand);
});

it('stays on the clock when the time is up', () => {
    expect(lampTarget({ ...yourTurn, secondsLeft: 0 })?.target).toBe('clock');
});

it.each([
    ['a picked move', sent, onRoute],
    ['a move without a choice', { ...yourTurn, isMovePending: true }, onHand],
])('ignores the deadline while %s waits for the server', (_, state, answer) => {
    expect(lampTarget({ ...state, secondsLeft: 3 })).toEqual(answer);
});

it("ignores the seconds left of someone else's turn", () => {
    expect(
        lampTarget({ ...quiet, actingSeats: ['seat-1'], secondsLeft: 3 }),
    ).toEqual(onAnna);
});

it('shows the last event when nobody is acting', () => {
    expect(lampTarget({ ...quiet, lastEvent: 'route-7' })).toEqual({
        target: 'route-7',
        pool: 'object',
        isDown: false,
    });
});

it('shows the result rather than the event that ended the game', () => {
    expect(
        lampTarget({ ...quiet, lastEvent: 'route-7', isOver: true }),
    ).toEqual(onResult);
});

it('goes to a problem during a pending move, stays down, and goes back', () => {
    expect(lampTarget({ ...sent, problem: 'message' })).toEqual({
        target: 'message',
        pool: 'object',
        isDown: true,
    });
    expect(lampTarget({ ...sent, problem: null })).toEqual(onRoute);
});

it('stands on the problem of a pending move that ended without an answer', () => {
    expect(lampTarget({ ...yourTurn, problem: 'unconfirmed' })).toEqual({
        target: 'unconfirmed',
        pool: 'object',
        isDown: false,
    });
});

it('stays on a pending move when the game ends, until the server has answered', () => {
    expect(lampTarget({ ...sent, isOver: true })).toEqual(onRoute);
    expect(lampTarget({ ...quiet, isOver: true })).toEqual(onResult);
});

it('goes from a sent move straight to the next player', () => {
    expect(lampTarget(sent)).toEqual(onRoute);
    expect(
        lampTarget({ ...quiet, lastEvent: 'route', actingSeats: ['seat-1'] }),
    ).toEqual(onAnna);
});

it('leaves your trips for the status line while others still choose', () => {
    const others = ['seat-1', 'seat-2'];

    expect(
        lampTarget({
            ...quiet,
            deciding: 'trips',
            actingSeats: ['seat-0', ...others],
        })?.target,
    ).toBe('trips');
    expect(lampTarget({ ...quiet, actingSeats: others })?.target).toBe(
        'status',
    );
});

it('needs no history when a page opens in the middle of a turn', () => {
    expect(
        lampTarget({ ...yourTurn, lastEvent: 'route-7', secondsLeft: 42 }),
    ).toEqual(onHand);
});

it('is off when nothing at all has happened', () => {
    expect(lampTarget(quiet)).toBeNull();
});

describe('a moment that takes in the whole table', () => {
    const lit = { ...yourTurn, moment: 'board' };
    const onTable: LampAim = { target: 'board', pool: 'page', isDown: false };

    it.each([
        ['your own turn', lit],
        ["another player's turn", { ...lit, deciding: null }],
        ['more than ten seconds of your own time', { ...lit, secondsLeft: 11 }],
        [
            'the last seconds of another',
            { ...lit, deciding: null, secondsLeft: 3 },
        ],
        ['the result', { ...quiet, moment: 'board', isOver: true }],
    ])('comes before %s', (_, state) => {
        expect(lampTarget(state)).toEqual(onTable);
    });

    it.each([
        ['a problem', { ...lit, problem: 'message' }, 'message'],
        ['a picked route', { ...lit, picked: 'route' }, 'route'],
        ['your own last ten seconds', { ...lit, secondsLeft: 10 }, 'clock'],
    ])('gives way to %s', (_, state, target) => {
        expect(lampTarget(state)?.target).toBe(target);
    });
});
