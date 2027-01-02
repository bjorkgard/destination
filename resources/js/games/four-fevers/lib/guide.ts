import { returnPath } from '@/lib/guide';
import type { Sheet } from '../components/sheets';
import type { LegalAction, Match } from '../types';
import type { Place, RowName } from './choices';
import type { Picked } from './moment';

/**
 * The guided match, which the server has played. `steps` is in order: the place in `legalActions` of the position before
 * that it waits for, or null for "Next", and the position that it leads to. The first position has version 1, and each
 * step makes the next one.
 */
export type GuideScript = {
    start: Match;
    steps: { action: Place | null; position: Match }[];
};

export const GUIDE_STEPS = 12;

/** What the strip says at each version of the match. Two steps are one text to read, which changes nothing, and then a move. */
const STEPS_BY_VERSION = [
    [1, 2],
    [3],
    [4],
    [5],
    [6],
    [7],
    [7],
    [8],
    [9],
    [10, 11],
    [12],
];

/** The row in the list of actions for each move that begins there. */
const ROWS: Partial<Record<LegalAction['kind'], RowName>> = {
    treat: 'treat',
    share_knowledge: 'share',
    find_cure: 'cure',
};

/** The step of the strip. `readVersion` is the version whose text to read was ended with "Next". */
export function guideStep({ version }: Match, readVersion: number): number {
    const [first, second = first] = STEPS_BY_VERSION[version - 1];

    return readVersion === version ? second : first;
}

function isToRead(match: Match, readVersion: number): boolean {
    return STEPS_BY_VERSION[match.version - 1].length > 1
        ? readVersion !== match.version
        : false;
}

/** The place that the step waits for, or null while it waits for "Next" or for nothing. */
export function expectedPlace(
    { steps }: GuideScript,
    match: Match,
    readVersion: number,
): Place | null {
    return isToRead(match, readVersion)
        ? null
        : (steps[match.version - 1]?.action ?? null);
}

/** The position that a press leads to. Null is "Next". Null as the answer when the step asks for something else. */
export function scriptedAnswer(
    { steps }: GuideScript,
    match: Match,
    readVersion: number,
    place: Place | null,
): Match | null {
    const step = steps[match.version - 1];

    return step?.action === place && !isToRead(match, readVersion)
        ? step.position
        : null;
}

/** A selector for what to press next. The first of these that is open decides: a sheet, a slip, the table. */
export function pointerSelector(
    match: Match,
    expected: Place | null,
    {
        sheet,
        picked,
        cards,
    }: { sheet: Sheet | null; picked: Picked | null; cards: string[] },
): string {
    const action = expected === null ? null : match.legalActions[expected];
    const cityId = action?.kind === 'move' ? action.cityId : null;
    const closeSlip = '[data-slip] [data-close]';

    if (sheet !== null) {
        return sheet.kind === 'cities' && cityId !== null && picked === null
            ? `[role="dialog"] [data-city-row="${cityId}"]`
            : '[role="dialog"] [data-close]';
    }

    if (action === null) {
        return '';
    }

    const send = `[data-place="${expected}"]`;
    const row = ROWS[action.kind];

    if (picked === null) {
        // The map draws its own mark.
        return cityId !== null
            ? '[data-cities]'
            : row !== undefined
              ? `[data-actions], [data-row="${row}"]`
              : send;
    }

    if (action.kind === 'move') {
        if (
            picked.kind === 'cities' &&
            picked.cityIds.includes(action.cityId)
        ) {
            return `[data-slip] [data-city-row="${action.cityId}"]`;
        }

        return picked.kind === 'city' &&
            picked.cityId === action.cityId &&
            picked.pawn === null
            ? send
            : closeSlip;
    }

    if (row !== undefined && picked.kind === 'actions') {
        return `[data-row="${row}"]`;
    }

    if (picked.kind !== row) {
        return closeSlip;
    }

    const wrong =
        action.kind === 'find_cure'
            ? [
                  ...action.cards.filter((card) => !cards.includes(card)),
                  ...cards.filter((card) => !action.cards.includes(card)),
              ]
            : [];

    return wrong.length === 0
        ? send
        : wrong.map((card) => `[data-hand-card="${card}"]`).join(', ');
}

/** What the address of a page of the guide says about the way back, for the next page of it. Nothing when that leads to another site. */
export function wayBack(url: string): { from?: string; room?: string } {
    const from = returnPath(url, '');
    const room = new URL(url, 'http://localhost').searchParams.get('room');

    return from === '' ? {} : { from, ...(room !== null && { room }) };
}
