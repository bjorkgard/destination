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
import { FEVERS } from '../types';
import type { Fever, Match } from '../types';
import type { News } from '../use-match';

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

/**
 * Drops the pieces that an answer to a move brought, and gives those that left, for the map to draw until they are gone.
 * The shadow of each moves with it, and so does the number of an object that has one. It compares positions and not
 * elements, so nothing moves when the page opens, or for a position without news. The next position and a zoom end all of
 * it at once. The map can also zoom by itself for a new position. All of the movement then plays after that, at the new
 * scale.
 */
export function usePieceMoves(
    board: RefObject<Element | null>,
    news: News | null,
    match: Match,
    scale: number,
): Leaving | null {
    /** The last position on the map, and whether a zoom still starts its movement afresh. Null without a map. */
    const drawn = useRef<{ version: number; isNew: boolean }>(null);
    const [leaving, setLeaving] = useState<Leaving | null>(null);

    /** Gives what ends it: each new piece lands at once. */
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

        const moves = pieceMoves(news, match, scale);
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
        );

        if (pieces.length > 0) {
            setLeaving({ before: news.before, pieces });
        }

        // In the second frame, since a slip that changed its size is measured after the callbacks of the first.
        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => {
                drawn.current = { version: match.version, isNew: false };
            });
        });

        return [
            () => cancelAnimationFrame(frame),
            ...landing.flatMap(({ falling, shadow }, index) => [
                ...falling.map((part) => settle(part, ABOVE, starts[index])),
                settle(shadow, FAINT, starts[index]),
            ]),
        ];
    });

    // Before the browser shows the new position, so that no piece is seen in its place first.
    useLayoutEffect(() => {
        const ends = start();

        return () => {
            ends.forEach((end) => end());
            setLeaving(null);
        };
    }, [match.version, scale]);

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

    return leaving;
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
