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
        case 'event': {
            const cities = citiesOfEvent(match, picked);
            const stations =
                picked.event === 'government-grant' && picked.cityId !== null
                    ? stationsOf(grantIn(match, picked.cityId))
                    : null;

            return stations ?? (cities.length === 0 ? null : allFree(cities));
        }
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

    // Also when it has a city. None of them is a station that can move instead.
    if (
        before?.kind === 'event' &&
        citiesOfEvent(match, before).includes(cityId)
    ) {
        return { picked: { ...before, cityId } };
    }

    if (goals === null) {
        if (discards(match).length > 0) {
            return null;
        }

        // The Dispatcher's pawn and the flight of a role stay chosen where they can also go there.
        if (
            before?.kind === 'city' &&
            waysTo(match, cityId, before.pawn).some(
                ({ way }) =>
                    before.pawn !== null ||
                    (way === 'station-flight' && way === before.way),
            )
        ) {
            return {
                picked: {
                    ...before,
                    cityId,
                    // Another pawn gets the cheapest way there, as the own one does.
                    way: before.pawn === null ? before.way : undefined,
                },
            };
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

    return { choice: cityId };
}

/** Where the event can be played. None before Airlift has its pawn, and for an event without a city. */
function citiesOfEvent(
    match: Match,
    { event, pawn }: Extract<Picked, { kind: 'event' }>,
): string[] {
    switch (event) {
        case 'airlift':
            return pawn === undefined ? [] : eventCities(match, event, pawn);
        case 'government-grant':
            return eventCities(match, event);
        default:
            return [];
    }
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
