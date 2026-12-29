import { describe, expect, it } from 'vite-plus/test';
import type { Match } from '../types';
import {
    EVENT_PAUSE,
    NO_PAUSE,
    STEP_PAUSE,
    fold,
    hold,
    pauseAfter,
    tableMoment,
    unfold,
} from './moment';
import type { Picked } from './moment';
import { event, saved } from './saved.test-helper';

type Knowledge = Parameters<typeof tableMoment>[0];

function moment(
    position: string | Match,
    knowledge: Partial<Omit<Knowledge, 'match'>> = {},
) {
    const match =
        typeof position === 'string' ? saved(position).match : position;

    return tableMoment({
        match,
        events: match.events,
        picked: null,
        pause: NO_PAUSE,
        isSheetOpen: false,
        isMovePending: false,
        hasMessage: false,
        isTabHidden: false,
        ending: 'new',
        ...knowledge,
    });
}

const airlift: Picked = { kind: 'event', event: 'airlift', cityId: null };

describe('the match goes on by itself', () => {
    it.each(['second-epidemic'])(
        'after a second when nothing else can be done: %s',
        (name) => {
            expect(moment(name).goesOn).toEqual({
                after: STEP_PAUSE,
                isStill: false,
            });
        },
    );

    it.each([
        ['the draw is a press', 'draw'],
        ['the person has actions', 'operations-expert'],
        ['the person holds an event on the own turn', 'chain-of-outbreaks'],
        ['a question waits', 'asked-to-move'],
        ['a Forecast waits', 'forecast-of-three'],
        ['the hand is over the limit', 'over-the-limit'],
        ['the match is over', 'won'],
    ])('never when %s', (_, name) => {
        expect(moment(name).goesOn).toBeNull();
    });

    it.each(['turn-of-bot', 'epidemic-in-turn-of-bot'])(
        "after 20 seconds in a bot's turn when an event fits: %s",
        (name) => {
            expect(EVENT_PAUSE).toBe(20_000);
            expect(moment(name).goesOn).toEqual({
                after: EVENT_PAUSE,
                isStill: false,
            });
        },
    );

    it.each([
        ['a sheet is open', { isSheetOpen: true }],
        ['a move is being sent', { isMovePending: true }],
        ['a message shows', { hasMessage: true }],
        ['the tab is hidden', { isTabHidden: true }],
        [
            'a city is looked at',
            { picked: { kind: 'city', cityId: 'riga', pawn: null } },
        ],
    ] satisfies [string, Partial<Knowledge>][])(
        'but the clock stands still while %s',
        (_, knowledge) => {
            for (const name of ['second-epidemic', 'turn-of-bot']) {
                expect(moment(name, knowledge).goesOn?.isStill).toBe(true);
            }
        },
    );

    it('not at a pause that is held, and again at the next one', () => {
        const { match } = saved('turn-of-bot');
        const pause = hold(match);

        expect(moment(match, { pause }).goesOn).toBeNull();
        expect(
            moment(match, { pause, picked: airlift }).goesOn,
            'also while the pawn or the city is chosen',
        ).toBeNull();

        const next = { ...match, version: match.version + 1 };

        expect(
            moment(next, { pause: pauseAfter(pause, next) }).goesOn?.after,
        ).toBe(EVENT_PAUSE);
    });

    it('not once the person has begun to play an event', () => {
        expect(moment('turn-of-bot', { picked: airlift }).goesOn).toBeNull();
    });
});

describe('a folded slip', () => {
    const { match } = saved('turn-of-bot');
    const next = { ...match, version: match.version + 1 };

    it('lets the steps of that turn go on after a second each', () => {
        const pause = pauseAfter(fold(match), next);

        for (const position of [match, next]) {
            expect(moment(position, { pause })).toMatchObject({
                slip: null,
                goesOn: { after: STEP_PAUSE },
            });
        }
    });

    it('opens again when the card is pressed', () => {
        expect(moment(match, { pause: unfold(fold(match)) })).toMatchObject({
            slip: 'pause',
            goesOn: { after: EVENT_PAUSE },
        });
    });

    it('opens for a question, and is folded again when it is answered', () => {
        const asked = saved('asked-to-move').match;
        const pause = pauseAfter(fold(match), asked);

        expect(moment(asked, { pause })).toMatchObject({
            slip: 'question',
            goesOn: null,
        });
        expect(moment(next, { pause: pauseAfter(pause, next) }).slip).toBe(
            null,
        );
    });

    it('is open on the next turn of a bot, also of the same one', () => {
        const ownTurn = saved('operations-expert').match;
        const seatTwo = { ...next, activeSeat: 2 };
        const folded = fold(match);

        expect(
            moment(seatTwo, { pause: pauseAfter(folded, seatTwo) }).slip,
        ).toBe('pause');
        expect(
            moment(next, {
                pause: pauseAfter(pauseAfter(folded, ownTurn), next),
            }).slip,
        ).toBe('pause');
    });
});

describe('the slip', () => {
    it.each([
        ['asked-for-card', 'question'],
        ['forecast-of-three', 'forecast'],
        ['over-the-limit', 'discard'],
        ['epidemic-in-turn-of-bot', 'epidemic'],
        ['second-epidemic', 'epidemic'],
        ['turn-of-bot', 'pause'],
        ['quiet-night', null],
        ['chain-of-outbreaks', 'spread'],
        ['draw', null],
        ['operations-expert', null],
        ['lost-by-outbreaks', 'loss'],
        ['won', null],
    ])('for %s is %s', (name, slip) => {
        expect(moment(name).slip).toBe(slip);
    });

    it('is what the person picked, but never over a question', () => {
        const picked: Picked = { kind: 'treat' };

        expect(moment('operations-expert', { picked }).slip).toBe('treat');
        expect(moment('asked-to-move', { picked }).slip).toBe('question');
    });

    it('can be an event in place of a discard, but nothing else', () => {
        expect(
            moment('over-the-limit', {
                picked: {
                    kind: 'event',
                    event: 'one-quiet-night',
                    cityId: null,
                },
            }).slip,
        ).toBe('event');
        expect(
            moment('over-the-limit', { picked: { kind: 'actions' } }).slip,
        ).toBe('discard');
    });

    it('asks which of several cities an event means, also over the hand limit', () => {
        const near = (before: Picked | null) =>
            moment('over-the-limit', {
                picked: { kind: 'cities', cityIds: ['riga', 'prague'], before },
            }).slip;

        expect(near({ ...airlift, pawn: null })).toBe('cities');
        expect(near(null)).toBe('discard');
    });

    it('tells a loss before the result, and a win goes straight to it', () => {
        expect(moment('won').isResultOpen).toBe(true);
        expect(moment('lost-by-cards').isResultOpen).toBe(false);
        expect(moment('lost-by-cards', { ending: 'result' })).toMatchObject({
            slip: null,
            isResultOpen: true,
        });
        expect(moment('won', { ending: 'board' })).toMatchObject({
            slip: 'over',
            isResultOpen: false,
        });
    });
});

describe('the lamp', () => {
    const on = (
        target: string,
        pool: 'object' | 'area' | 'page' = 'object',
        isDown = false,
    ) => ({ target, pool, isDown });

    it.each([
        ['operations-expert', on('hand', 'area')],
        ['over-the-limit', on('hand', 'area')],
        ['asked-to-move', on('slip')],
        ['turn-of-bot', on('hand', 'area')],
        ['epidemic-in-turn-of-bot', on('city-perth')],
        ['second-epidemic', on('city-perth')],
        ['chain-of-outbreaks', on('city-krakow')],
        ['lost-by-outbreaks', on('city-hanoi')],
        ['lost-by-pieces', on('city-dakar')],
        ['lost-by-cards', on('player-cards')],
        ['won', on('result', 'page')],
    ])('for %s is on %o', (name, lamp) => {
        expect(moment(name).lamp).toEqual(lamp);
    });

    it.each([
        [{ kind: 'actions' }, on('hand', 'area')],
        [
            { kind: 'city', cityId: 'cebu', pawn: null },
            on('city-cebu', 'object', true),
        ],
        // The own city cannot be travelled to, so there is nothing to confirm.
        [{ kind: 'city', cityId: 'goteborg', pawn: null }, on('hand', 'area')],
        [{ kind: 'treat' }, on('city-goteborg', 'object', true)],
        [{ kind: 'share' }, on('city-goteborg', 'object', true)],
        [{ kind: 'build' }, on('city-goteborg', 'object', true)],
        [{ kind: 'cure' }, on('hand', 'area', true)],
        [{ kind: 'stop' }, on('slip', 'object', true)],
        [
            { kind: 'event', event: 'airlift', cityId: 'cebu' },
            on('city-cebu', 'object', true),
        ],
    ] satisfies [Picked, object][])('for %o is on %o', (picked, lamp) => {
        expect(moment('operations-expert', { picked }).lamp).toEqual(lamp);
    });

    it('is on the role card when the event lies there', () => {
        const { match } = saved('stored-event');

        expect(
            moment({
                ...match,
                activeSeat: 1,
                seatToAct: 1,
                seats: match.seats.map((seat) => ({ ...seat, cards: [] })),
                legalActions: [
                    ...match.legalActions.filter(
                        ({ kind }) => kind === 'play_event',
                    ),
                    { kind: 'go_on' },
                ],
            }).lamp,
        ).toEqual(on('role-card'));
    });

    it('is on the seat of the bot while the slip is folded', () => {
        const { match } = saved('turn-of-bot');

        expect(moment(match, { pause: fold(match) }).lamp).toEqual(
            on('seat-1'),
        );
    });

    it('is on a message before everything else', () => {
        expect(
            moment('operations-expert', {
                hasMessage: true,
                picked: { kind: 'treat' },
            }).lamp,
        ).toEqual(on('message'));
    });

    it('does not stay on the city of an earlier turn', () => {
        const { match } = saved('chain-of-outbreaks');

        expect(
            moment(match, {
                events: [
                    ...match.events,
                    event('spread_started', { cards: 2 }),
                ],
            }).lamp,
        ).toEqual(on('hand', 'area'));
    });
});

describe('while something is chosen in a list', () => {
    it.each([
        [
            'one of the cities near a press',
            { kind: 'cities', cityIds: ['riga', 'prague'], before: null },
            'cities',
            'hand',
        ],
        ['one of several events', { kind: 'events' }, 'events', 'slip'],
    ] satisfies [string, Picked, string, string][])(
        'shows %s, and lets no time run',
        (_, picked, slip, target) => {
            expect(moment('operations-expert', { picked })).toMatchObject({
                slip,
                lamp: { target },
            });
            expect(moment('turn-of-bot', { picked }).goesOn?.isStill).toBe(
                true,
            );
        },
    );

    it('keeps the offer to play an event instead of a discard', () => {
        expect(
            moment('over-the-limit', { picked: { kind: 'events' } }).slip,
        ).toBe('events');
    });
});
