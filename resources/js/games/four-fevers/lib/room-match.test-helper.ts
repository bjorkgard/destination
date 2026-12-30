import type { Clock, Match, RoomFields, Table } from '../types';
import { saved } from './saved.test-helper';

/** The time of the server when the position was sent. */
export const SENT_AT = Date.parse('2026-12-30T12:00:00Z');

type Options = Omit<Partial<Match>, 'clock'> & {
    clock?: Partial<Clock> & { seconds?: number };
};

/** What only a room has. Without anything else it is the turn of whoever has it, with 2 minutes left. */
export function roomFields(
    match: Match,
    { seconds = 120, ...clock }: NonNullable<Options['clock']> = {},
): RoomFields {
    return {
        channel: 'private-games.m',
        serverTime: new Date(SENT_AT).toISOString(),
        clock: {
            seat: match.activeSeat,
            kind: 'turn',
            endsAt: new Date(SENT_AT + seconds * 1000).toISOString(),
            ...clock,
        },
        holders: [],
        canWait: false,
        forecastDraft: null,
        missedTurns: 0,
        actedVersion: 0,
        hasPassed: false,
        botTurn: null,
    };
}

/** A saved position of a solo match as a room gets it: the bots are people, and only a solo match can "go on" for others. */
export function inRoom(name: string, options: Options = {}): Table {
    const { clock, ...changes } = options;
    const table = saved(name);
    const seats = table.match.seats.map((seat) => ({
        ...seat,
        botLevel: null,
        heldByBot: false,
    }));
    const base: Match = {
        ...table.match,
        seats,
        legalActions: table.match.legalActions.filter(
            ({ kind }) =>
                kind !== 'go_on' || table.match.activeSeat === table.match.seat,
        ),
    };

    return {
        ...table,
        match: { ...base, ...roomFields(base, clock), ...changes },
    };
}

/** The same table for the one in another seat, who can do nothing now. */
export function seenBy(table: Table, seat: number): Table {
    const { match } = table;
    const names = match.seats.map(({ name }, index) =>
        index === match.seat ? 'Anna' : name,
    );

    return {
        ...table,
        match: {
            ...match,
            seat,
            legalActions: [],
            seats: match.seats.map((one, index) => ({
                ...one,
                name: index === seat ? 'You' : names[index],
            })),
        },
    };
}
