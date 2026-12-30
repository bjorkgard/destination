import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { Match, Table } from '../types';
import { NO_PAUSE, tableMoment } from './moment';
import {
    hasOwnTime,
    isBotPlaying,
    isTimed,
    seatNews,
    timeNote,
} from './room-match';
import { SENT_AT, inRoom, seenBy } from './room-match.test-helper';
import { event, saved } from './saved.test-helper';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

const moment = (
    match: Match,
    others: Partial<Parameters<typeof tableMoment>[0]> = {},
) =>
    tableMoment({
        match,
        events: [],
        picked: null,
        pause: NO_PAUSE,
        isSheetOpen: false,
        isMovePending: false,
        hasMessage: false,
        isTabHidden: false,
        ending: 'new',
        ...others,
    });

describe('going on by itself in a room', () => {
    const own = inRoom('second-epidemic').match;

    it('takes a second for each own step', () => {
        expect(moment(own).goesOn).toEqual({ after: 1_000, isStill: false });
    });

    it('never does while someone else can play an event', () => {
        const held = { ...own, holders: [1] };

        expect(moment(held).goesOn).toBeNull();
        expect(moment(held).slip).toBe('epidemic');
    });

    it('never does in the turn of another, where the server counts', () => {
        const { match } = inRoom('turn-of-bot', {
            holders: [0],
            canWait: true,
            clock: { kind: 'pause', seat: null, seconds: 20 },
        });

        expect(moment(match)).toMatchObject({ slip: 'pause', goesOn: null });
    });
});

describe('the slip for whom the match waits', () => {
    it.each([
        ['answer', 'asked-to-move'],
        ['forecast', 'forecast-of-three'],
        ['discard', 'over-the-limit'],
        ['event', 'turn-of-bot'],
    ] as const)(
        'of kind %s shows to the others, with the lamp on that seat',
        (kind, name) => {
            const { match } = seenBy(
                inRoom(name, { clock: { kind, seat: 0 } }),
                1,
            );

            expect(moment(match)).toMatchObject({
                slip: 'waiting',
                lamp: { target: 'seat-0' },
            });
        },
    );

    it('gives way to a city that the person looks at', () => {
        const { match } = seenBy(
            inRoom('asked-to-move', { clock: { kind: 'answer', seat: 0 } }),
            1,
        );

        expect(
            moment(match, {
                picked: { kind: 'city', cityId: 'riga', pawn: null },
            }).slip,
        ).toBe('city');
    });
});

describe('the offer to play an event', () => {
    const { match } = inRoom('turn-of-bot', {
        holders: [0],
        canWait: true,
        clock: { kind: 'pause', seat: null },
    });

    it('is not made to whoever has said "Do not play"', () => {
        expect(moment(match).slip).toBe('pause');
        expect(moment({ ...match, hasPassed: true }).slip).toBeNull();
    });

    it('is gone while its slip is folded', () => {
        expect(
            moment(match, { pause: { heldVersion: null, foldedSeat: 1 } }).slip,
        ).toBeNull();
    });
});

it('puts the lamp on the own seat when ten seconds are left and nothing is picked', () => {
    const { match } = inRoom('scientist');

    expect(moment(match).lamp?.target).toBe('hand');
    expect(moment(match, { isLastSeconds: true }).lamp?.target).toBe('seat-0');
});

describe('whose time it is', () => {
    it('is that of everyone who can press "Wait" at a pause, and else of the one waited for', () => {
        const pause = inRoom('start', {
            activeSeat: 2,
            holders: [0, 1],
            clock: { kind: 'pause', seat: null },
        }).match;
        const turn = inRoom('start').match;
        const timed = (match: Match) =>
            [0, 1, 2].filter((seat) => isTimed(match, seat));

        expect(timed(pause)).toEqual([0, 1]);
        expect(timed(turn)).toEqual([0]);
        expect(hasOwnTime(pause)).toBe(true);
        expect(hasOwnTime({ ...pause, hasPassed: true })).toBe(false);
        expect(timed(saved('start').match)).toEqual([]);
    });
});

describe('a seat that a bot plays', () => {
    it.each<[string, Match, boolean]>([
        ['is held', inRoom('start').match, false],
        [
            'has a turn that a bot finishes',
            inRoom('start', {
                botTurn: 0,
                clock: { kind: 'bot', endsAt: null },
            }).match,
            true,
        ],
        [
            'has such a turn, while another has pressed "Wait"',
            inRoom('start', { botTurn: 0, clock: { kind: 'event', seat: 1 } })
                .match,
            true,
        ],
    ])('%s', (_, match, expected) => {
        expect(isBotPlaying(match, 0)).toBe(expected);
        expect(
            isBotPlaying(
                {
                    ...match,
                    seats: match.seats.map((seat) => ({
                        ...seat,
                        heldByBot: true,
                    })),
                },
                0,
            ),
        ).toBe(true);
    });

    it('is told when that changes, but not for the own seat', () => {
        const before = inRoom('start').match;
        const held = {
            ...before,
            seats: before.seats.map((seat, index) => ({
                ...seat,
                heldByBot: index < 2,
            })),
        };

        expect(seatNews(before, held)).toEqual(['A bot now plays for Ingrid.']);
        expect(seatNews(held, before)).toEqual(['Ingrid is back.']);
    });
});

describe('what a time that ran out led to', () => {
    const late = (seconds: number) => ({
        serverTime: new Date(SENT_AT + seconds * 1000).toISOString(),
    });
    const over = inRoom('over-the-limit', {
        clock: { kind: 'discard', seat: 0, seconds: 60 },
    });
    const thrown = (card: string) => event('card_discarded', { seat: 0, card });

    it('names the cards that the game discarded', () => {
        expect(
            timeNote(
                over.match,
                { ...over.match, ...late(61) },
                [thrown('salvador'), thrown('kathmandu')],
                over,
            ),
        ).toBe('Time is up. The game discarded Salvador and Kathmandu.');
        // In another tab of the same person.
        expect(
            timeNote(
                over.match,
                { ...over.match, ...late(20) },
                [thrown('salvador')],
                over,
            ),
        ).toBeNull();
    });

    it('says that a bot finishes the turn, the first time', () => {
        const { match, map } = inRoom('start');
        const missed = { ...match, missedTurns: 1 };

        expect(timeNote(match, missed, [], { map })).toBe(
            'Time is up. A bot finishes your turn. If you miss the next one too, a bot keeps your seat.',
        );
        expect(timeNote(missed, missed, [], { map })).toBeNull();
    });

    it.each<[string, Table, Partial<Match>, string]>([
        ['a discard', over, {}, 'Time is up. The game discarded Salvador.'],
        [
            'the order of a Forecast',
            inRoom('forecast-of-three', {
                clock: { kind: 'forecast', seat: 0, seconds: 60 },
            }),
            {},
            'Time is up. The infection cards lie as they did before.',
        ],
        [
            'a turn',
            inRoom('start'),
            { missedTurns: 1 },
            'Time is up. A bot finishes your turn. If you miss the next one too, a bot keeps your seat.',
        ],
    ])(
        'is not said about %s when the own move was the one that counted',
        (_, table, changes, text) => {
            const { match } = table;
            const next = { ...match, ...late(200), ...changes };
            const note = (actedVersion: number) =>
                timeNote(
                    match,
                    { ...next, actedVersion },
                    [thrown('salvador')],
                    table,
                );

            expect(note(match.version - 1)).toBe(text);
            expect(note(match.version)).toBeNull();
        },
    );

    it('is said when a bot finishes the turn in which the own move counted', () => {
        const { match, map } = inRoom('start');

        expect(
            timeNote(
                match,
                {
                    ...match,
                    missedTurns: 1,
                    actedVersion: match.version,
                    botTurn: 0,
                },
                [],
                { map },
            ),
        ).toContain('A bot finishes your turn.');
    });
});
