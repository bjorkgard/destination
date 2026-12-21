import { useLayoutEffect, useRef } from 'react';
import type { ComponentProps } from 'react';
import { tc } from '@/lib/i18n';
import { move } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { Piece } from './piece';
import { lastSpace, trackPlaces } from './track-places';
import type { TrackPlace } from './track-places';

/** The text and the lines of what the track is printed on. Never wood, where only display and title text may stand. */
const PRINTS = {
    felt: { text: 'text-on-felt', line: 'border-on-felt-soft' },
    sheet: { text: 'text-ink', line: 'border-line' },
};

/** The number is printed on every fifth space, and on the last. */
const NUMBERED = 5;

/** Provisional, until a real page uses it. */
export type ScoreTrackProps = Omit<ComponentProps<'div'>, 'children'> & {
    /** What the track is printed on. On a wooden table, lay it on felt or a sheet. */
    material: keyof typeof PRINTS;
    /** The last space, as a whole number. A higher score stands there too. */
    highest: number;
    players: readonly { seat: number; name: string; score: number }[];
};

/**
 * A track from 0 to the highest score, with a marker for each player and every score as text under it. It breaks into
 * rows where it does not fit in one. Leave 1rem free at its sides, for a full first or last space.
 *
 * @example
 * <ScoreTrack material="felt" highest={50} players={[{ seat: 0, name: 'Anna', score: 12 }]} />
 */
export function ScoreTrack({
    material,
    highest,
    players,
    className,
    ...props
}: ScoreTrackProps) {
    const print = PRINTS[material];
    const last = lastSpace(highest);
    const places = trackPlaces(players, highest);
    const track = useMoves(places);

    return (
        <div
            className={cn('flex flex-col gap-4', print.text, className)}
            {...props}
        >
            <div
                ref={track}
                aria-hidden
                className="relative grid grid-cols-[repeat(auto-fill,minmax(1.75rem,1fr))] gap-1"
            >
                {Array.from({ length: last + 1 }, (_, space) => (
                    <span
                        key={space}
                        data-space
                        className={cn(
                            'grid h-11 place-items-center rounded-piece border text-count tabular-nums *:col-start-1 *:row-start-1',
                            print.line,
                        )}
                    >
                        {(space % NUMBERED === 0 || space === last) && (
                            <span>{space}</span>
                        )}
                        {places
                            .filter((place) => place.space === space)
                            .map(({ seat, x, y }) => (
                                <Piece
                                    key={seat}
                                    seat={seat}
                                    isMarker
                                    data-seat={seat}
                                    className="size-6"
                                    style={{ translate: `${x}rem ${y}rem` }}
                                />
                            ))}
                    </span>
                ))}
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-label">
                {players.map(({ seat, name, score }) => (
                    <li
                        key={seat}
                        className="flex flex-wrap items-center gap-2"
                    >
                        <Piece seat={seat} isMarker className="size-6" />
                        <span className="wrap-anywhere">{name}</span>{' '}
                        <span className="tabular-nums">
                            {tc(':count point|:count points', score)}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** Lets each marker travel from its last place. The place is measured now, as the rows may have changed since. */
function useMoves(places: TrackPlace[]) {
    const track = useRef<HTMLDivElement>(null);
    const last = useRef(places);

    useLayoutEffect(() => {
        const before = last.current;
        const spaces = track.current!.children;

        last.current = places;

        for (const to of places) {
            const from = before.find(({ seat }) => seat === to.seat);
            const start = from && spaces[from.space];

            if (
                !start ||
                (from.space === to.space && from.x === to.x && from.y === to.y)
            ) {
                continue;
            }

            const end = spaces[to.space];
            const [old, now] = [start, end].map((space) =>
                space.getBoundingClientRect(),
            );

            move(end.querySelector(`[data-seat="${to.seat}"]`)!, {
                transform: `translate(calc(${old.x - now.x}px + ${from.x - to.x}rem), calc(${old.y - now.y}px + ${from.y - to.y}rem))`,
            });
        }
    });

    return track;
}
