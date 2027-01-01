import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
    RAISED,
    isMotionReduced,
    milliseconds,
    settle,
    startsInTurn,
} from '@/lib/motion';
import type { InTurn } from '@/lib/motion';
import { contentsOf, showsEachPiece } from '../lib/city-picture';
import { placeOnBoard } from '../lib/map-view';
import type { Box } from '../lib/map-view';
import {
    EIGHTH,
    headingOf,
    inPicture,
    sizeOf,
    tripsOf,
    withOffsets,
} from '../lib/trips';
import type { Carrier, Trip } from '../lib/trips';
import { FEVERS } from '../types';
import type { Fever, Match, Table } from '../types';
import type { News } from '../use-match';
import type { MapView } from './use-map-view';

/** How many pieces of one fever left a city, and how many new ones it got. In a city that counts both are its one object. */
export type PieceMove = {
    cityId: string;
    fever: Fever;
    left: number;
    placed: number;
};

/** The pieces that dissolve, and the position that they lay in. */
export type Leaving = { before: Match; pieces: PieceMove[] };

const ABOVE: Keyframe = { translate: RAISED, opacity: 0 };

/** How small a thing is when it comes or goes on its place, as a share of its size. */
const SMALL = 0.3;

/** A shadow grows where the piece will stand, while that comes nearer. */
const FAINT: Keyframe = { scale: SMALL, opacity: 0 };

const LANDS: InTurn = { moves: '--time-settle' };

/** New pieces wait until the old ones are gone. */
const FOLLOWS: InTurn = { waits: '--time-move', moves: '--time-settle' };

/** What each part does while pieces dissolve. All of it is unseen from the start, and again when the movement is over. */
const DISSOLVES: Record<string, PropertyIndexedKeyframes> = {
    shrinks: { opacity: [1, 0], scale: [1, SMALL] },
    fades: { opacity: [1, 0] },
};

/** How long a vehicle takes, and two trips of one pawn together, in milliseconds. */
const TRIP_TIME = 700;

/** How far the shadow of a helicopter lies from it, in units of the sheet. That of a plane stays on the map under its arc. */
const SHADOW_AWAY: Partial<Record<Carrier, { x: number; y: number }>> = {
    helicopter: { x: 6, y: 13 },
};

/** The trips of a new position. It counts only for that position and scale. */
type Travel = {
    version: number;
    scale: number;
    /** The position whose pieces show until all of them have arrived. */
    before: Match;
    trips: Trip[];
    /** Null while they are under way. */
    arrival: {
        /** The seats whose pawns land. One that stepped is just there. */
        landing: number[];
        /** How long it took, in milliseconds. */
        taken: number;
    } | null;
};

/**
 * Moves what an answer to a move brought: first the pawns that travelled, and then the pieces that came and left. It gives
 * what the map has to draw for that: the trips, the pieces that dissolve until they are gone, and the position, which has
 * the pieces of the one before while anyone travels.
 *
 * The shadow of each thing moves with it, and so does the number of an object that has one. It compares positions and not
 * elements, so nothing moves when the page opens, or for a position without news. The next position and a zoom end all of
 * it at once. The map can also zoom by itself for a new position. All of the movement then plays after that, at the new
 * scale. A press ends the trips and what waits for them.
 */
export function useMapMoves(
    board: RefObject<Element | null>,
    { scroller, scale, part }: Pick<MapView, 'scroller' | 'scale' | 'part'>,
    news: News | null,
    { match, map: world }: Table,
): { leaving: Leaving | null; trips: Trip[]; match: Match } {
    /** The last position on the map, and whether a zoom still starts its movement afresh. Null without a map. */
    const drawn = useRef<{ version: number; isNew: boolean }>(null);
    const [leaving, setLeaving] = useState<Leaving | null>(null);
    const [latest, setTravel] = useState<Travel | null>(null);
    const travel =
        latest?.version === match.version && latest.scale === scale
            ? latest
            : null;
    const isUnderWay = travel !== null && travel.arrival === null;

    /** Gives what ends it. */
    const start = useEffectEvent((): (() => void)[] => {
        const { current: map } = board;
        const { current: earlier } = drawn;

        const isNew =
            news !== null &&
            earlier !== null &&
            (earlier.version === match.version
                ? earlier.isNew
                : earlier.version === news.before.version) &&
            !document.hidden &&
            !isMotionReduced();

        drawn.current = map && { version: match.version, isNew };

        if (map === null || !isNew) {
            return [];
        }

        const trips = tripsOf(news.events, world, scale);

        if (trips.length > 0) {
            setTravel({
                version: match.version,
                scale,
                before: news.before,
                trips,
                arrival: null,
            });
        }

        // In the second frame, since a slip that changed its size is measured after the callbacks of the first.
        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => {
                drawn.current = { version: match.version, isNew: false };
            });
        });

        return [
            () => cancelAnimationFrame(frame),
            ...(trips.length > 0 ? [] : movePieces(map)),
        ];
    });

    /** Gives what ends it: each new piece lands at once. `taken` is how much of the moment is over, in milliseconds. */
    function movePieces(map: Element, taken = 0): (() => void)[] {
        const moves = pieceMoves(news!, match, scale);
        const pieces = moves.filter(({ left }) => left > 0);
        const landing = moves.flatMap(({ cityId, fever, placed }) => {
            // Each lies in a layer of its own, in the same order.
            const [objects, shadows, numbers] = [
                'piece',
                'shadow',
                'number',
            ].map((part) => [
                ...map.querySelectorAll(
                    `[data-city="${cityId}"] [data-${part}="${fever}"]`,
                ),
            ]);

            return objects.slice(0, placed).map((object, index) => ({
                // Only in a city that counts is there a number.
                falling: [object, ...numbers.slice(index, index + 1)],
                shadow: shadows[index],
            }));
        });
        const starts = startsInTurn(
            map,
            landing.map(() => (pieces.length > 0 ? FOLLOWS : LANDS)),
            taken,
        );

        if (pieces.length > 0) {
            setLeaving({ before: news!.before, pieces });
        }

        return landing.flatMap(({ falling, shadow }, index) => [
            ...falling.map((part) => settle(part, ABOVE, starts[index])),
            settle(shadow, FAINT, starts[index]),
        ]);
    }

    // Before the browser shows the new position, so that no piece is seen in its place first.
    useLayoutEffect(() => {
        const ends = start();

        return () => {
            ends.forEach((end) => end());
            setLeaving(null);
            setTravel(null);
        };
    }, [match.version, scale]);

    /** Sends off all that shows, and gives what ends it. After a new position the map has scrolled by now. */
    const depart = useEffectEvent((now: Travel): (() => void)[] => {
        const map = board.current!;
        const trips = now.trips.flatMap(
            (trip) => inPicture(trip, shownBox(map), scale) ?? [],
        );
        const times = timesOf(
            trips,
            milliseconds(map, '--time-move'),
            timeToTravel(map, pieceMoves(news!, match, scale)),
        );
        const taken = Math.max(0, ...times.map(({ end }) => end));
        const lastTripOfEachSeat = trips.filter(
            ({ seat }, index) => trips[index + 1]?.seat !== seat,
        );
        const landing = lastTripOfEachSeat
            .filter(({ carrier }) => carrier !== 'pawn')
            .map(({ seat }) => seat);
        const markArrived = () =>
            setTravel({ ...now, arrival: { landing, taken } });

        if (trips.length === 0) {
            markArrived();

            return [];
        }

        const moving = [
            ...trips.flatMap((trip, index) =>
                sendOff(map, trip, scale, times[index]),
            ),
            ...lastTripOfEachSeat.flatMap((trip) =>
                pawnParts(map, trip.seat).map((part) =>
                    part.animate(
                        { opacity: [0, 0] },
                        {
                            duration: landing.includes(trip.seat)
                                ? // It is ended when it lands, which can be a little late.
                                  taken + milliseconds(map, '--time-settle')
                                : times[trips.indexOf(trip)].end,
                        },
                    ),
                ),
            ),
        ];
        const timer = setTimeout(markArrived, taken);
        const skip = () => setTravel(null);
        const presses = ['pointerdown', 'keydown', 'click'] as const;

        // Before what is pressed hears it, and also when that keeps it to itself.
        presses.forEach((press) =>
            document.addEventListener(press, skip, { capture: true }),
        );

        return [
            () => clearTimeout(timer),
            () =>
                presses.forEach((press) =>
                    document.removeEventListener(press, skip, {
                        capture: true,
                    }),
                ),
            ...moving.map((animation) => () => animation.finish()),
        ];
    });

    /** What of the board shows, in board units. */
    function shownBox(map: Element): Box {
        const corner = map.getBoundingClientRect();
        const frame = scroller.current!.getBoundingClientRect();
        const [start, end] = [
            { x: frame.left, y: frame.top },
            { x: frame.right, y: frame.bottom },
        ].map(({ x, y }) =>
            placeOnBoard({ x: x - corner.x, y: y - corner.y }, scale, part),
        );

        return { left: start.x, top: start.y, right: end.x, bottom: end.y };
    }

    const arrive = useEffectEvent(
        ({ landing, taken }: NonNullable<Travel['arrival']>) => {
            const map = board.current!;

            return [
                ...landing.flatMap((seat) =>
                    pawnParts(map, seat).map((part, index) =>
                        settle(part, index === 0 ? ABOVE : FAINT),
                    ),
                ),
                ...movePieces(map, taken),
            ];
        },
    );

    useLayoutEffect(() => {
        if (travel === null) {
            return;
        }

        const ends =
            travel.arrival === null ? depart(travel) : arrive(travel.arrival);

        return () => ends.forEach((end) => end());
    }, [travel]);

    useLayoutEffect(() => {
        if (leaving === null) {
            return;
        }

        const map = board.current!;

        map.querySelectorAll('[data-leaving]').forEach((part) =>
            part.animate(DISSOLVES[part.getAttribute('data-leaving')!], {
                duration: milliseconds(map, '--time-move'),
                easing: 'ease-in-out',
            }),
        );

        // Later than the movement, which can start late. Not when it finishes: a press draws the city anew, and then it never does.
        const timer = setTimeout(
            () => setLeaving(null),
            milliseconds(map, '--time-settle'),
        );

        return () => clearTimeout(timer);
    }, [board, leaving]);

    return {
        leaving,
        trips: isUnderWay ? travel.trips : [],
        match: isUnderWay
            ? {
                  ...match,
                  pieces: travel.before.pieces,
                  cured: travel.before.cured,
              }
            : match,
    };
}

/** The pawn of a seat where it now stands, and its shadow. */
function pawnParts(map: Element, seat: number): Element[] {
    return [`[data-pawn="${seat}"]`, `[data-shadow="pawn-${seat}"]`].flatMap(
        (part) => [...map.querySelectorAll(part)],
    );
}

/**
 * How long the trips can take, so that the pieces after them have landed within one moment. Many pieces come closer
 * together before the trips get less than a step.
 */
function timeToTravel(map: Element, moves: PieceMove[]): number {
    const hasLeft = moves.some(({ left }) => left > 0);
    const drops = moves.reduce((sum, { placed }) => sum + placed, 0);
    const start = startsInTurn(
        map,
        Array(drops).fill(hasLeft ? FOLLOWS : LANDS),
    ).at(-1);
    const dissolving = hasLeft ? milliseconds(map, '--time-move') : 0;
    const pieces =
        start === undefined
            ? dissolving
            : start + milliseconds(map, '--time-settle');

    return Math.min(
        TRIP_TIME,
        Math.max(
            milliseconds(map, '--time-move'),
            milliseconds(map, '--time-moment') - pieces,
        ),
    );
}

/** When each trip starts and ends, in milliseconds. Pawns travel at the same time, and the trips of one share the most. */
function timesOf(
    trips: Trip[],
    step: number,
    most: number,
): { start: number; end: number }[] {
    const timeOf = ({ carrier }: Trip) => (carrier === 'pawn' ? step : most);
    const sum = (some: Trip[]) =>
        some.reduce((time, trip) => time + timeOf(trip), 0);

    return trips.map((trip, index) => {
        const own = trips.filter(({ seat }) => seat === trip.seat);
        const share = Math.min(1, most / sum(own));
        const start =
            share *
            sum(trips.slice(0, index).filter(({ seat }) => seat === trip.seat));

        return { start, end: start + share * timeOf(trip) };
    });
}

/** Moves what travels and its shadow along the way. Both are unseen before and after. */
function sendOff(
    map: Element,
    { id, carrier, lines, headings }: Trip,
    scale: number,
    { start, end }: { start: number; end: number },
): Animation[] {
    const points = withOffsets(lines);
    const size = sizeOf(scale);
    const away = SHADOW_AWAY[carrier] ?? { x: 0, y: 0 };
    const timing = {
        duration: end - start,
        delay: start,
        easing: 'ease-in-out',
    };
    const glide = (name: string, isShadow: boolean) =>
        [...map.querySelectorAll(`[${name}="${id}"]`)].map((part) =>
            part.animate(
                points.map(({ x, y, lift, opacity, offset }) => ({
                    translate: isShadow
                        ? `${x * scale + away.x * size}px ${y * scale + away.y * size}px`
                        : `${x * scale}px ${(y - lift) * scale}px`,
                    opacity,
                    offset,
                })),
                timing,
            ),
        );
    const turned = headings.flatMap((heading) =>
        ['data-trip', 'data-trip-shadow'].flatMap((name) =>
            [
                ...map.querySelectorAll(
                    `[${name}="${id}"] [data-heading="${heading}"]`,
                ),
            ].flatMap((picture) => [
                picture.animate(
                    points.map(({ angle, offset }) => ({
                        rotate: `${angle - heading * EIGHTH}deg`,
                        offset,
                    })),
                    timing,
                ),
                picture.animate(
                    points.map(({ angle, offset }) => ({
                        opacity: Number(headingOf(angle) === heading),
                        offset,
                        // The next picture takes its place at once.
                        easing: 'step-end',
                    })),
                    timing,
                ),
            ]),
        ),
    );

    return [
        ...glide('data-trip', false),
        ...glide('data-trip-shadow', true),
        ...turned,
    ];
}

/**
 * What came and went between two positions. The counts alone do not tell of a piece that was treated and replaced in the
 * same answer, so the events do. A piece that was both placed and taken since then never showed. A city that goes over
 * between single pieces and numbers changes at once.
 */
function pieceMoves(
    { before, events }: News,
    now: Match,
    scale: number,
): PieceMove[] {
    if (events.some(({ type }) => type === 'action_taken_back')) {
        return [];
    }

    const cityIds = new Set(
        [before, now].flatMap(({ pieces }) => Object.keys(pieces)),
    );

    return [...cityIds].flatMap((cityId) => {
        // Without pieces a city is neither.
        const [isNear, ...others] = [before, now]
            .filter(({ pieces }) => cityId in pieces)
            .map((match) => showsEachPiece(contentsOf(match, cityId), scale));

        if (others.some((other) => other !== isNear)) {
            return [];
        }

        return FEVERS.map((fever) => {
            const [had, has] = [before, now].map(
                ({ pieces }) => pieces[cityId]?.[fever] ?? 0,
            );

            if (!isNear) {
                return {
                    cityId,
                    fever,
                    left: Number(had > 0 && has === 0),
                    placed: Number(has > had),
                };
            }

            const left = Math.max(
                had - has,
                Math.min(had, takenAway(events, cityId, fever)),
            );

            return { cityId, fever, left, placed: has - had + left };
        });
    });
}

function takenAway(events: News['events'], cityId: string, fever: Fever) {
    return events.reduce(
        (sum, { type, data }) =>
            (type === 'fever_treated' || type === 'medic_cleared') &&
            data.cityId === cityId &&
            data.fever === fever
                ? sum + data.pieces
                : sum,
        0,
    );
}
