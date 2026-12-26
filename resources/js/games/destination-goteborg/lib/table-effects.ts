import { endsLabel, findTrip, heldTrips, tripPoints } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import type {
    GameData,
    GameEvent,
    GameMap,
    LegalAction,
    SeatResult,
    Trip,
    VehicleType,
} from '@/types/game';

/** Something that moves, in the order it happened. */
export type EffectStep =
    /** Another player drew a card, from a place in the row that you saw or, with null, from the deck. */
    | { kind: 'card'; seat: number; place: number | null }
    | { kind: 'claim'; seat: number; routeId: string; points: number };

export type TableEffects = {
    steps: EffectStep[];
    /** The seat that the turn went to, or null when it went nowhere. */
    turn: number | null;
    /** The turn came to you, and you can choose an action. */
    isYourTurn: boolean;
    /** Your trips that were completed. */
    tripIds: string[];
    /** The one big moment, the most important first. */
    moment: 'result' | 'last_round' | 'trip' | null;
};

/** What happened between the position that shows and a newer one. The action is your own move, when that is what led there. */
export function tableEffects(
    before: GameData,
    after: GameData,
    action: number | null = null,
): TableEffects {
    if (after.version <= before.version) {
        return {
            steps: [],
            turn: null,
            isYourTurn: false,
            tripIds: [],
            moment: null,
        };
    }

    const last = before.events.at(-1)?.sequence ?? 0;
    const events = after.events.filter(({ sequence }) => sequence > last);
    const turn = newTurn(before, after, events);
    const tripIds = newTripIds(before, after);

    return {
        steps: stepsOf(
            events,
            before,
            action === null ? undefined : before.legalActions[action],
            // Without your own last moves the server sends only what came after them.
            events.length > 0 && events[0].sequence !== last + 1,
        ),
        turn,
        isYourTurn: turn === after.view.seat && canChoose(after),
        tripIds,
        moment:
            after.results !== null
                ? 'result'
                : events.some(({ type }) => type === 'last_round_started')
                  ? 'last_round'
                  : tripIds.length > 0
                    ? 'trip'
                    : null,
    };
}

function canChoose({ view, legalActions }: GameData): boolean {
    return view.phase === 'choose_action' && legalActions.length > 0;
}

/** Against bots your move and all of theirs come in one position, so the active seat alone does not tell. */
function newTurn(
    before: GameData,
    after: GameData,
    events: GameEvent[],
): number | null {
    const { activeSeat, seat } = after.view;
    const isNew =
        activeSeat !== before.view.activeSeat ||
        (activeSeat === seat && canChoose(after) && !canChoose(before)) ||
        events.some(({ data }) => 'seat' in data && data.seat !== activeSeat);

    return isNew ? activeSeat : null;
}

/** After the end the list holds the trips of everyone, so your own result is read. */
function newTripIds(before: GameData, after: GameData): string[] {
    const completed =
        after.results?.[after.view.seat].completedTripIds ??
        after.completedTripIds;

    return completed.filter((id) => !before.completedTripIds.includes(id));
}

type Row = { type: VehicleType; place: number | null }[];

/**
 * Follows the row event by event, since a card can only leave a place that still holds a card you saw. A new card has no
 * place. Two alike can lie in the row, so all rows that the events allow are followed, and a card flies only when they
 * agree on its place. With events missing nobody knows the row, and no card of others flies.
 */
function stepsOf(
    events: GameEvent[],
    { view }: GameData,
    ownMove: LegalAction | undefined,
    hasGap: boolean,
): EffectStep[] {
    let rows: Row[] = [view.faceUp.map((type, place) => ({ type, place }))];
    let ownPlace = ownMove?.kind === 'draw_face_up' ? ownMove.index : null;

    /** Takes a card of this type out of the row, and tells where it lay if that is certain. */
    function take(
        type: VehicleType,
        known: number | null,
        index: number,
    ): number | null {
        const left = rowAfter(events, index);
        const taken = rows
            .flatMap((row) =>
                row.map((card, at) => ({ card, rest: row.toSpliced(at, 1) })),
            )
            .filter(
                ({ card, rest }) =>
                    card.type === type &&
                    (known === null || card.place === known) &&
                    (left === null ||
                        rest.every((one, at) => one.type === left[at])),
            );
        const places = new Set(taken.map(({ card }) => card.place));

        // Without the equal ones they stay few, however long the answer is.
        rows = [
            ...new Map(
                taken.map(({ rest }) => [JSON.stringify(rest), rest]),
            ).values(),
        ];

        return places.size === 1 ? [...places][0] : null;
    }

    return events.flatMap((event, index): EffectStep[] => {
        switch (event.type) {
            case 'route_claimed': {
                const { seat, routeId, points } = event.data;

                return [{ kind: 'claim', seat, routeId, points }];
            }
            case 'blind_card_drawn':
                return event.data.seat === view.seat || hasGap
                    ? []
                    : [{ kind: 'card', seat: event.data.seat, place: null }];
            case 'face_up_card_drawn': {
                const { seat, type } = event.data;
                const isOwn = seat === view.seat;
                const place = take(type, isOwn ? ownPlace : null, index);

                if (isOwn) {
                    ownPlace = null;
                }

                return isOwn || place === null || hasGap
                    ? []
                    : [{ kind: 'card', seat, place }];
            }
            case 'row_filled':
                rows = rows.map((row) => [
                    ...row,
                    ...event.data.faceUp.slice(row.length).map(withoutPlace),
                ]);

                return [];
            case 'row_replaced':
                rows = [event.data.faceUp.map(withoutPlace)];

                return [];
            default:
                return [];
        }
    });
}

/** The row that is filled after this draw, if it is before the next one: the cards that were left, in order, and then the new ones. */
function rowAfter(events: GameEvent[], index: number): VehicleType[] | null {
    const next = events
        .slice(index + 1)
        .find(
            ({ type }) =>
                type === 'row_filled' || type === 'face_up_card_drawn',
        );

    return next?.type === 'row_filled' ? next.data.faceUp : null;
}

function withoutPlace(type: VehicleType) {
    return { type, place: null };
}

export type BestThing =
    | { kind: 'most_trip_points'; points: number }
    | { kind: 'longest'; length: number }
    | { kind: 'most_routes'; count: number }
    | { kind: 'best_trip'; trip: Trip }
    | { kind: 'routes'; count: number };

/** What a player who did not win did best, the first that applies. Null for a winner, and for a player with nothing. */
export function bestThing(
    results: SeatResult[],
    seat: number,
    /** How many routes each seat has. */
    routeCounts: number[],
    map: GameMap,
): BestThing | null {
    const { placement, completedTripIds } = results[seat];

    if (placement === 1) {
        return null;
    }

    const completedPoints = results.map((result) =>
        tripPoints(map, result.completedTripIds),
    );
    const lengths = results.map(({ longestRoute }) => longestRoute.length);
    const isMost = (counts: number[]) =>
        counts[seat] > 0 && counts[seat] === Math.max(...counts);

    if (isMost(completedPoints)) {
        return { kind: 'most_trip_points', points: completedPoints[seat] };
    }

    if (isMost(lengths)) {
        return { kind: 'longest', length: lengths[seat] };
    }

    if (isMost(routeCounts)) {
        return { kind: 'most_routes', count: routeCounts[seat] };
    }

    const [trip] = completedTripIds
        .map((id) => findTrip(map, id))
        .toSorted((a, b) => b.points - a.points);

    if (trip !== undefined) {
        return { kind: 'best_trip', trip };
    }

    return routeCounts[seat] > 0
        ? { kind: 'routes', count: routeCounts[seat] }
        : null;
}

export function bestThingText(best: BestThing, map: GameMap): string {
    switch (best.kind) {
        case 'most_trip_points':
            return t('Most points for trips: :points', {
                points: best.points,
            });
        case 'longest':
            return tc(
                'Longest route of all: :count car|Longest route of all: :count cars',
                best.length,
            );
        case 'most_routes':
            return t('Most routes: :count', { count: best.count });
        case 'best_trip':
            return tc(
                'Best trip: :trip, :count point|Best trip: :trip, :count points',
                best.trip.points,
                { trip: endsLabel(best.trip, map) },
            );
        case 'routes':
            return tc(':count route claimed|:count routes claimed', best.count);
    }
}

/** One line for each trip. The points count when the game is over. */
export function completedTripsText(
    game: GameData,
    map: GameMap,
    tripIds: string[],
): string {
    return heldTrips(game, map)
        .filter(({ trip }) => tripIds.includes(trip.id))
        .map(({ trip: { points }, letter }) =>
            game.results === null
                ? tc(
                      'Trip :letter completed. :count point when the game ends|Trip :letter completed. :count points when the game ends',
                      points,
                      { letter },
                  )
                : tc(
                      'Trip :letter completed. :count point|Trip :letter completed. :count points',
                      points,
                      { letter },
                  ),
        )
        .join('\n');
}
