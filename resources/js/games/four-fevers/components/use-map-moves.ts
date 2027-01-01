import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
    RAISED,
    RAISED_BY,
    isMotionReduced,
    milliseconds,
    settle,
    startsInTurn,
} from '@/lib/motion';
import type { InTurn } from '@/lib/motion';
import {
    OUTBREAK_TIME,
    cardMoves,
    chainTime,
    countsOf,
    numbersOf,
    stagesOf,
    travellersOf,
} from '../lib/chain';
import type { BoardChange, Numbers, Shown, Traveller } from '../lib/chain';
import { contentsOf, showsEachPiece } from '../lib/city-picture';
import { BOARD, placeOnBoard } from '../lib/map-view';
import type { Box } from '../lib/map-view';
import {
    EIGHTH,
    distance,
    headingOf,
    inPicture,
    sizeOf,
    tripsOf,
    withOffsets,
} from '../lib/trips';
import type { Carrier, Trip } from '../lib/trips';
import { feverStatus } from '../lib/world';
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

/** The pieces of one fever in a city that turn pale when it is cured. */
export type Paling = {
    cityId: string;
    fever: Fever;
    /** When their turn comes, from 0 in the city where the cure was found to 1 in the farthest one with such pieces. */
    turn: number;
    /** How many of them are new, and come as they are. */
    placed: number;
};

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

/** When the pieces of an outbreak go out, how long they travel, and when they land, in milliseconds of its time. */
const SPREAD = { leaves: 60, travels: 360, lands: 420 };

/** What the map shows for a while, before the next of them. */
type Act = Shown & {
    /** What came and left since the act before. */
    moves: PieceMove[];
    leaving: Leaving | null;
    /** What keeps its old look over the new one until its turn comes. */
    paling: Paling[];
    /** The pawns that travel. Nothing else moves meanwhile. */
    trips: Trip[];
    /** The pieces of an outbreak that travel. They land in the next act. */
    travellers: Traveller[];
    /** What moves in the places round the map. The two acts of an outbreak have the same. */
    change: BoardChange | null;
    /** In a chain: how long it takes, in milliseconds, and the share of its time that each thing in it gets. */
    beat: { time: number; share: number } | null;
    /** The team wins in it. It takes all of one moment, also when little or nothing turns pale, and the result waits. */
    isWin: boolean;
};

/** What a new position plays, or the chain once more. It counts only for that position and scale. */
type Play = {
    version: number;
    scale: number;
    acts: Act[];
    /** The act that shows. */
    at: number;
    /** After the trips: the seats whose pawns land. One that stepped is just there. */
    landing: number[];
    /** After the trips: how long they took, in milliseconds. */
    taken: number;
};

/** What plays on the map: what a new position brought, or its chain of outbreaks once more. Null is nothing. */
export type Playing = 'news' | 'again' | null;

const NO_NUMBERS: Numbers = new Map();

/**
 * Moves what an answer to a move brought: first the pawns that travelled, then the pieces that came and left, each outbreak
 * by itself, and a cure. It gives what the map has to draw for that: the trips, the pieces that travel, the pieces
 * that dissolve until they are gone or turn pale, the numbers of the outbreaks, and the position, which is an earlier one until all of
 * it has played. For each position it tells `onPlay` what plays, before the browser shows it, and again when that is over.
 *
 * The shadow of each thing moves with it, and so does the number of an object that has one. It compares positions and not
 * elements, so nothing moves when the page opens, or for a position without news. The next position and a zoom end all of
 * it at once. The map can also zoom by itself for a new position. All of the movement then plays after that, at the new
 * scale. A press ends the trips, a chain and what waits for them. When `replays` rises, the chain plays once more.
 */
export function useMapMoves(
    board: RefObject<Element | null>,
    { scroller, scale, part }: Pick<MapView, 'scroller' | 'scale' | 'part'>,
    news: News | null,
    table: Table,
    replays: number,
    onPlay: (playing: Playing) => void,
): Shown & Pick<Act, 'leaving' | 'paling' | 'trips' | 'travellers' | 'change'> {
    const { match, map: world } = table;
    /** The last position on the map, and whether a zoom still starts its movement afresh. Null without a map. */
    const drawn = useRef<{ version: number; isNew: boolean }>(null);
    const replayed = useRef(replays);
    const [latest, setPlay] = useState<Play | null>(null);
    const play =
        latest?.version === match.version && latest.scale === scale
            ? latest
            : null;

    /** Gives what ends it. */
    const start = useEffectEvent((): (() => void) => {
        const { current: map } = board;
        const { current: earlier } = drawn;
        const isAgain =
            replayed.current !== replays && earlier?.version === match.version;

        const isNew =
            news !== null &&
            earlier !== null &&
            (earlier.version === match.version
                ? earlier.isNew || isAgain
                : earlier.version === news.before.version) &&
            !document.hidden &&
            !isMotionReduced();

        replayed.current = replays;
        drawn.current = map && {
            version: match.version,
            isNew: isNew && !isAgain,
        };

        if (map === null || !isNew) {
            onPlay(null);

            return () => {};
        }

        const acts = actsOf(
            news,
            table,
            isAgain ? null : tripsOf(news.events, world, scale),
            scale,
            part === BOARD,
        );

        const plays =
            acts.length > 1 ||
            acts[0].moves.length > 0 ||
            acts[0].paling.length > 0 ||
            acts[0].change !== null ||
            acts[0].isWin;

        onPlay(!plays ? null : isAgain ? 'again' : 'news');

        if (plays) {
            setPlay({
                version: match.version,
                scale,
                acts,
                at: 0,
                landing: [],
                taken: 0,
            });
        }

        // In the second frame, since a slip that changed its size is measured after the callbacks of the first.
        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => {
                drawn.current = { version: match.version, isNew: false };
            });
        });

        return () => cancelAnimationFrame(frame);
    });

    // Before the browser shows the new position, so that no piece is seen in its place first.
    useLayoutEffect(() => {
        const end = start();

        return () => {
            end();
            setPlay(null);
        };
    }, [match.version, scale, replays]);

    /** Starts all that moves in an act, and gives what ends it. After a new position the map has scrolled by now. */
    const perform = useEffectEvent((now: Play): (() => void)[] => {
        const map = board.current!;
        const act = now.acts[now.at];
        const isLast = now.at === now.acts.length - 1;
        const { ends, time, landing } =
            act.trips.length > 0
                ? sendPawns(map, act.trips, now.acts[now.at + 1].moves)
                : { ...movePieces(map, now), landing: [] };
        const end = () => {
            setPlay(null);
            onPlay(null);
        };
        const goOn = isLast
            ? end
            : () =>
                  setPlay({
                      ...now,
                      at: now.at + 1,
                      landing,
                      taken: act.trips.length > 0 ? time : 0,
                  });

        if (time === 0) {
            goOn();

            return ends;
        }

        const timer = setTimeout(goOn, time);

        return [
            () => clearTimeout(timer),
            // What moves in the last act ends by itself. Only a cure takes long, and only the end of a match waits for it.
            ...(isLast && act.paling.length === 0 && match.status === 'playing'
                ? []
                : [onPress(end)]),
            ...ends,
        ];
    });

    /** Sends off all pawns that show. `after` is what moves when they are there. */
    function sendPawns(map: Element, all: Trip[], after: PieceMove[]) {
        const trips = all.flatMap(
            (trip) => inPicture(trip, shownBox(map), scale) ?? [],
        );
        const times = timesOf(
            trips,
            milliseconds(map, '--time-move'),
            timeToTravel(map, after),
        );
        const time = Math.max(0, ...times.map(({ end }) => end));
        const lastTripOfEachSeat = trips.filter(
            ({ seat }, index) => trips[index + 1]?.seat !== seat,
        );
        const landing = lastTripOfEachSeat
            .filter(({ carrier }) => carrier !== 'pawn')
            .map(({ seat }) => seat);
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
                                  time + milliseconds(map, '--time-settle')
                                : times[trips.indexOf(trip)].end,
                        },
                    ),
                ),
            ),
        ];

        return {
            ends: moving.map((animation) => () => animation.finish()),
            time,
            landing,
        };
    }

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

    /** Lands the pawns that have come, and moves the pieces. In a chain what moves does so together, and else in turn. */
    function movePieces(map: Element, { acts, at, landing, taken }: Play) {
        const {
            moves,
            leaving,
            paling,
            travellers,
            beat,
            numbers,
            change,
            isWin,
        } = acts[at];
        const arrived = acts[at - 1]?.travellers ?? [];
        const partsOf = (cityId: string, part: string) =>
            map.querySelectorAll(`[data-city="${cityId}"] [data-${part}]`);
        const share = beat?.share ?? 1;
        const settling = milliseconds(map, '--time-settle');
        const fading = milliseconds(map, '--time-move');
        const pieces = moves.flatMap(({ cityId, fever, placed }) => {
            // Each lies in a layer of its own, in the same order.
            const [objects, shadows, counts] = [
                'piece',
                'shadow',
                'number',
            ].map((part) => [...partsOf(cityId, `${part}="${fever}"`)]);

            const from = comesFrom(
                arrived.find((traveller) => traveller.cityId === cityId),
            );

            return objects.slice(0, placed).map((object, index) => ({
                object,
                // Only in a city that counts is there a number.
                counts: counts.slice(index, index + 1),
                shadow: shadows[index],
                from,
            }));
        });
        // What is left of the one moment that all of it has, after the trips.
        const left = milliseconds(map, '--time-moment') - taken;
        const pales = paling.map((one) => ({
            ...one,
            start: one.turn * (left - fading),
        }));
        const starts =
            beat === null
                ? startsInTurn(
                      map,
                      pieces.map(() => (leaving === null ? LANDS : FOLLOWS)),
                      taken,
                  )
                : pieces.map(() => 0);
        const land = (part: Element, from: Keyframe, start = 0) =>
            settle(part, from, start, share * settling);
        const ends = [
            ...landing.flatMap((seat) =>
                pawnParts(map, seat).map((part, index) =>
                    land(part, index === 0 ? ABOVE : FAINT),
                ),
            ),
            ...pieces.flatMap(({ object, counts, shadow, from }, index) => [
                land(object, from.object, starts[index]),
                ...counts.map((part) => land(part, ABOVE, starts[index])),
                land(shadow, from.shadow, starts[index]),
            ]),
            ...(beat === null
                ? []
                : newNumbers(map, numbers, acts[at - 1]?.numbers).map((part) =>
                      land(part, ABOVE),
                  )),
            ...spreadPieces(map, travellers, scale, share),
            ...pales.flatMap(({ cityId, fever, placed, start }) =>
                [
                    ...[...partsOf(cityId, `paling="${fever}"`)].slice(placed),
                    ...(placed === 0
                        ? partsOf(cityId, `paling-ground="${fever}"`)
                        : []),
                ].map((part) => {
                    const fade = part.animate(
                        { opacity: [1, 0] },
                        {
                            delay: start,
                            duration: fading,
                            easing: 'ease-in-out',
                            fill: 'backwards',
                        },
                    );

                    return () => fade.finish();
                }),
            ),
        ];

        map.querySelectorAll('[data-leaving]').forEach((part) =>
            part.animate(DISSOLVES[part.getAttribute('data-leaving')!], {
                duration: share * fading,
                easing: 'ease-in-out',
            }),
        );

        return {
            ends,
            time:
                beat?.time ??
                Math.max(
                    ...starts.map((start) => start + settling),
                    ...pales.map(({ start }) => start + fading),
                    isWin ? left : 0,
                    leaving === null && landing.length === 0 && change === null
                        ? 0
                        : settling,
                ),
        };
    }

    useLayoutEffect(() => {
        if (play === null) {
            return;
        }

        const ends = perform(play);

        return () => ends.forEach((end) => end());
    }, [play]);

    return (
        play?.acts[play.at] ?? {
            match,
            numbers: numbersOf(news?.events ?? []),
            leaving: null,
            paling: [],
            trips: [],
            travellers: [],
            change: null,
        }
    );
}

/** All that an answer plays, in order. Without `trips` it is its chain once more, from the first outbreak. */
function actsOf(
    news: News,
    table: Table,
    trips: Trip[] | null,
    scale: number,
    /** Whether the tracks, the decks and the fevers lie round the map. */
    hasPlaces: boolean,
): Act[] {
    const { match, map: world } = table;
    const { before, events } = news;
    const stages = stagesOf(before, events, match);
    const share =
        stages.length === 0
            ? 1
            : chainTime(events) / (stages.length * OUTBREAK_TIME);
    const actOf = (
        shown: Shown,
        since: News,
        more: Partial<
            Pick<Act, 'moves' | 'trips' | 'travellers' | 'beat' | 'change'>
        > = {},
    ): Act => {
        const moves = pieceMoves(since, shown.match, scale);
        const pieces = moves.filter(({ left }) => left > 0);

        return {
            ...shown,
            moves,
            leaving:
                pieces.length > 0 ? { before: since.before, pieces } : null,
            paling: [],
            trips: [],
            travellers: [],
            change: null,
            beat: null,
            isWin: false,
            ...more,
        };
    };
    const beatOf = (time: number) => ({ time: share * time, share });
    const changeTo = (now: Match, since: News, share = 1) =>
        hasPlaces ? changeOf(since, now, table.rules, share) : null;
    const acts: Act[] = [];

    if (trips !== null && trips.length > 0) {
        acts.push(
            actOf(
                {
                    match: { ...match, ...countsOf(before) },
                    numbers: NO_NUMBERS,
                },
                { before, events: [] },
                { trips },
            ),
        );
    }

    /** What came before the next outbreak, when it has not shown yet. */
    let since: News = { before, events: stages[0]?.events ?? [] };

    if (stages.length > 0) {
        const [{ start, outbreak }] = stages;
        // The marker waits for the number on the city.
        const shown = { ...start.match, outbreaks: outbreak.number - 1 };
        const lead = actOf({ match: shown, numbers: NO_NUMBERS }, since, {
            change: changeTo(shown, since),
        });

        if (trips !== null && lead.moves.length > 0) {
            acts.push(lead);
        }

        if (trips === null || lead.moves.length > 0) {
            since = { before: shown, events: [] };
        }
    }

    stages.forEach((stage, index) => {
        const { outbreak, start, end } = stage;
        // It goes on while the pieces land.
        const change = changeTo(start.match, since, share);

        acts.push(
            actOf(start, since, {
                travellers: travellersOf(stage, world, scale),
                change,
                beat: beatOf(SPREAD.lands),
            }),
            actOf(
                end,
                { before: start.match, events: [] },
                {
                    change,
                    // Also in a city that goes over to numbers, where else nothing moves.
                    moves: outbreak.infected.map((cityId) => ({
                        cityId,
                        fever: outbreak.fever,
                        left: 0,
                        placed: 1,
                    })),
                    beat: beatOf(OUTBREAK_TIME - SPREAD.lands),
                },
            ),
        );
        since = {
            before: end.match,
            events: stages[index + 1]?.events ?? [],
        };
    });

    const afterChain: News = {
        before: since.before,
        events:
            stages.length === 0
                ? events
                : events.slice(
                      events.findLastIndex(({ type }) => type === 'outbreak') +
                          1,
                  ),
    };
    const last = actOf({ match, numbers: numbersOf(events) }, afterChain, {
        change: changeTo(match, afterChain),
    });

    return [
        ...acts,
        {
            ...last,
            paling: palingOf(news, match, world, last.moves),
            isWin: events.some(({ type }) => type === 'match_won'),
        },
    ];
}

/** What moves in the places round the map. Null when nothing does. */
function changeOf(
    { before, events }: News,
    now: Match,
    rules: Table['rules'],
    share: number,
): BoardChange | null {
    const cards = cardMoves(before.infectionDiscard, events);
    const isSame =
        before.outbreaks === now.outbreaks &&
        before.infectionStep === now.infectionStep &&
        !cards.isHit &&
        cards.returned.length === 0 &&
        FEVERS.every(
            (fever) =>
                feverStatus(fever, before, rules).state ===
                feverStatus(fever, now, rules).state,
        );

    return isSame || events.some(({ type }) => type === 'action_taken_back')
        ? null
        : { before, cards, share };
}

/**
 * The pieces that the cures of an answer turn pale, from the city where each was found. In an answer with an outbreak only
 * the cure that wins has room for it. The others are just there.
 */
function palingOf(
    { before, events }: News,
    { pieces }: Match,
    { cities }: Table['map'],
    moves: PieceMove[],
): Paling[] {
    const types = new Set(events.map(({ type }) => type));

    if (types.has('action_taken_back')) {
        return [];
    }

    return events.flatMap(({ type, data }, index) => {
        if (
            type !== 'cure_found' ||
            (types.has('outbreak') &&
                !events.some(
                    (event) =>
                        event.type === 'match_won' &&
                        event.data.fever === data.fever,
                ))
        ) {
            return [];
        }

        const { seat, fever } = data;
        const stops = events
            .slice(0, index)
            .flatMap((event) =>
                (event.type === 'pawn_moved' ||
                    event.type === 'pawn_moved_by_other') &&
                event.data.seat === seat
                    ? [event.data.to]
                    : [],
            );
        const from = stops.at(-1) ?? before.seats[seat].cityId;
        const origin = cities.find(({ id }) => id === from)!;
        const withPieces = cities.filter(
            ({ id }) => (pieces[id]?.[fever] ?? 0) > 0,
        );
        const farthest = Math.max(
            ...withPieces.map((city) => distance(city, origin)),
        );

        return withPieces.map((city) => ({
            cityId: city.id,
            fever,
            // With pieces only where it was found there is no way to sweep.
            turn: farthest === 0 ? 0 : distance(city, origin) / farthest,
            placed:
                moves.find(
                    (move) => move.cityId === city.id && move.fever === fever,
                )?.placed ?? 0,
        }));
    });
}

/** Hears every press before what is pressed does, and also when that keeps it to itself. Gives what stops it. */
function onPress(listener: () => void): () => void {
    const presses = ['pointerdown', 'keydown', 'click'] as const;

    presses.forEach((press) =>
        document.addEventListener(press, listener, { capture: true }),
    );

    return () =>
        presses.forEach((press) =>
            document.removeEventListener(press, listener, { capture: true }),
        );
}

/** The numbers on the map that the act before did not have. */
function newNumbers(
    map: Element,
    numbers: Numbers,
    earlier: Numbers = NO_NUMBERS,
): Element[] {
    return [...numbers].flatMap(([cityId, all]) =>
        all
            .filter((number) => !earlier.get(cityId)?.includes(number))
            .flatMap((number) => [
                ...map.querySelectorAll(
                    `[data-outbreak="${cityId}-${number}"]`,
                ),
            ]),
    );
}

/** Where a new piece and its shadow are before they land: where the way of a traveller ended, and else over the place. */
function comesFrom(
    traveller: Traveller | undefined,
): Record<'object' | 'shadow', Keyframe> {
    if (!traveller?.landed) {
        return { object: ABOVE, shadow: FAINT };
    }

    const { piece, landed } = traveller;
    const scale = piece.size / landed.size;

    return {
        // It grows or shrinks around the middle of the city.
        object: {
            translate: `${piece.x - scale * landed.x}px ${piece.y - scale * landed.y - RAISED_BY}px`,
            scale,
        },
        // And its shadow around the point where it stands.
        shadow: {
            translate: `${piece.x - landed.x}px ${piece.y - landed.y}px`,
            scale,
        },
    };
}

/** Sends the pieces of an outbreak and their shadows along the links. Gives what ends them. */
function spreadPieces(
    map: Element,
    travellers: Traveller[],
    scale: number,
    share: number,
): (() => void)[] {
    return travellers.flatMap(({ cityId, landed, way }) => {
        /** One that lands rises on the way, and is seen until the landing takes over, also when that is a little late. */
        const [rise, fill] =
            landed === null
                ? [0, 'none' as const]
                : [RAISED_BY, 'forwards' as const];
        const glide = (name: string, up: number) =>
            [...map.querySelectorAll(`[${name}="${cityId}"]`)].map((part) =>
                part.animate(
                    way.map(({ x, y, opacity, offset }) => ({
                        translate: `${x * scale}px ${y * scale - up * offset}px`,
                        opacity,
                        offset,
                    })),
                    {
                        delay: share * SPREAD.leaves,
                        duration: share * SPREAD.travels,
                        easing: 'ease-in-out',
                        fill,
                    },
                ),
            );

        return [
            ...glide('data-spread', rise),
            ...glide('data-spread-shadow', 0),
        ].map((animation) => () => animation.finish());
    });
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

        return FEVERS.flatMap((fever) => {
            const [had, has] = [before, now].map(
                ({ pieces }) => pieces[cityId]?.[fever] ?? 0,
            );

            const left = isNear
                ? Math.max(
                      had - has,
                      Math.min(had, takenAway(events, cityId, fever)),
                  )
                : Number(had > 0 && has === 0);
            const placed = isNear ? has - had + left : Number(has > had);

            return left > 0 || placed > 0
                ? [{ cityId, fever, left, placed }]
                : [];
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
