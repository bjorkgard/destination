import type { Match, MoveWay } from '../types';
import {
    buildHere,
    cityMarks,
    discards,
    eventCities,
    grantIn,
    placeOf,
    waysTo,
} from './choices';
import type { Decision } from './choices';
import type { Picked } from './moment';

type Goals = Map<string, 'free' | 'card'>;

/** The cities that a choice asks for, with the mark of each. Null while a press on the map can mean any city. */
export function cityGoals(match: Match, picked: Picked | null): Goals | null {
    switch (picked?.kind) {
        case 'cities':
            return cityGoals(match, picked.before);
        case 'build':
            return stationsOf(buildHere(match));
        case 'role':
            if (picked.pawn !== undefined) {
                return goalsOfPawn(match, picked.pawn);
            }

            return match.seats[match.seat].role === 'operations-expert'
                ? goalsBy(match, 'station-flight')
                : null;
        case 'event':
            if (picked.event === 'airlift') {
                return picked.pawn === undefined
                    ? null
                    : allFree(eventCities(match, 'airlift', picked.pawn));
            }

            if (picked.event !== 'government-grant') {
                return null;
            }

            return picked.cityId === null
                ? allFree(eventCities(match, 'government-grant'))
                : stationsOf(grantIn(match, picked.cityId));
        default:
            return null;
    }
}

/**
 * What a press on a city does: something else is picked, or the station that moves is chosen. Null when the choice that
 * is open does not ask for this city, and when cards must be thrown away first.
 */
export function pressCity(
    match: Match,
    picked: Picked | null,
    cityId: string,
): { picked: Picked } | { choice: string } | null {
    const before = picked?.kind === 'cities' ? picked.before : picked;
    const goals = cityGoals(match, before);

    if (goals === null) {
        if (discards(match).length > 0) {
            return null;
        }

        const isOwn = match.seats[match.seat].cityId === cityId;

        // A press on the own city opens what can be done there.
        return {
            picked:
                isOwn && placeOf(match, 'pass') !== null
                    ? { kind: 'actions' }
                    : { kind: 'city', cityId, pawn: null },
        };
    }

    if (!goals.has(cityId)) {
        return null;
    }

    if (before?.kind === 'role') {
        return {
            picked:
                before.pawn === undefined
                    ? {
                          kind: 'city',
                          cityId,
                          pawn: null,
                          way: 'station-flight',
                      }
                    : { kind: 'city', cityId, pawn: before.pawn },
        };
    }

    return before?.kind === 'event' && before.cityId === null
        ? { picked: { ...before, cityId } }
        : { choice: cityId };
}

/** Everywhere the pawn can go. Without a card counts as free, also to another pawn. */
function goalsOfPawn(match: Match, pawn: number): Goals {
    const marks = cityMarks(match, pawn);

    return new Map(
        citiesOfMoves(match, (move) => move.pawn === pawn).map((id) => [
            id,
            marks.get(id) ??
                (waysTo(match, id, pawn).some(({ way }) => way === 'to-pawn')
                    ? 'free'
                    : 'card'),
        ]),
    );
}

function goalsBy(match: Match, way: MoveWay): Goals {
    return new Map(
        citiesOfMoves(match, (move) => move.way === way).map((id) => [
            id,
            'card',
        ]),
    );
}

function citiesOfMoves(
    { legalActions }: Match,
    isMeant: (move: { way: MoveWay; pawn: number | null }) => boolean,
): string[] {
    return legalActions.flatMap((action) =>
        action.kind === 'move' && isMeant(action) ? [action.cityId] : [],
    );
}

/** Only while a station has to move. */
function stationsOf(decision: Decision | null): Goals | null {
    return decision === null || decision.options === null
        ? null
        : allFree(decision.options.map(({ id }) => id));
}

function allFree(ids: string[]): Goals {
    return new Map(ids.map((id) => [id, 'free']));
}
