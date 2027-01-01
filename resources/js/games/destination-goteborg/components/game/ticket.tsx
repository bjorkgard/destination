import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { endsLabel, findStation, heldTrips } from '@/lib/game';
import type { HeldTrip } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GameData, GameMap, Trip } from '@/types/game';
import type { TableLayout } from '../../lib/table-layout';
import { Shade } from './shade';

/** How many tickets of the stack show an edge. */
const EDGES = 3;

/** A half circle punched out of each short side. */
const NOTCHED =
    'mask-[radial-gradient(circle_at_0_50%,transparent_6px,black_6.5px),radial-gradient(circle_at_100%_50%,transparent_6px,black_6.5px)] mask-intersect';

/** The same mark as the pins of the trip have on the board. */
export function Letter({
    children,
    isCompleted,
}: {
    children: string;
    isCompleted: boolean;
}) {
    return (
        <span
            data-letter=""
            className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-game-navy text-sm font-semibold',
                isCompleted ? 'bg-brass' : 'bg-game-sky',
            )}
        >
            {children}
        </span>
    );
}

/** A trip as a printed ticket. The button or the label around it says what a press does. */
export function Ticket({
    trip,
    map,
    letter,
    isCompleted = false,
    className,
    children,
}: Omit<HeldTrip, 'isCompleted'> & {
    isCompleted?: boolean;
    map: GameMap;
    className?: string;
    /** Stands before the letter, such as a checkbox. */
    children?: ReactNode;
}) {
    return (
        <span className="@container grid w-full drop-shadow-[1px_2px_2px_rgb(var(--shade)/var(--shade-strength))]">
            <span
                className={cn(
                    'flex w-full items-center gap-2 rounded-sheet bg-card-stock px-3.5 py-2 text-start text-key',
                    NOTCHED,
                    className,
                )}
            >
                {children}
                <Letter isCompleted={isCompleted}>{letter}</Letter>
                <span className="min-w-0 flex-1 text-sm/4.5 wrap-break-word">
                    <span className="block font-medium">
                        {endsLabel(trip, map)}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 tabular-nums">
                        {tc(':count point|:count points', trip.points)}
                        {isCompleted && (
                            <span className="flex items-center gap-1 rounded-piece border border-key bg-brass px-1 font-medium">
                                <Check className="size-3.5" aria-hidden />
                                {t('Completed')}
                            </span>
                        )}
                    </span>
                </span>
                <MiniMap trip={trip} map={map} />
            </span>
        </span>
    );
}

/** Every station as a dot, and a line between the two of the trip. The names beside it say the same, so a narrow ticket has none, nor one in a low window with the seats over it, where three lines of names would have no room. */
function MiniMap({ trip, map }: { trip: Trip; map: GameMap }) {
    const ends = [findStation(map, trip.from), findStation(map, trip.to)];

    return (
        <svg
            viewBox="0 0 1200 800"
            aria-hidden
            className="[box-sizing:content-box] hidden w-15 shrink-0 border-s border-dashed border-key/40 ps-2 @min-[17rem]:block table-column:[@media(height<48rem)]:hidden"
        >
            {map.stations.map(({ id, x, y }) => (
                <circle key={id} cx={x} cy={y} r={20} className="fill-key/45" />
            ))}
            <line
                x1={ends[0].x}
                y1={ends[0].y}
                x2={ends[1].x}
                y2={ends[1].y}
                strokeWidth={36}
                className="stroke-enamel"
            />
            {ends.map(({ id, x, y }) => (
                <circle key={id} cx={x} cy={y} r={64} className="fill-enamel" />
            ))}
        </svg>
    );
}

/** The tickets in the order they lie: those that are completed last, and else the most points first. */
export function sortedTickets(game: GameData, map: GameMap): HeldTrip[] {
    return heldTrips(game, map).sort(
        (a, b) =>
            Number(a.isCompleted) - Number(b.isCompleted) ||
            b.trip.points - a.trip.points,
    );
}

/** Your tickets on top of each other beside the hand. A press opens them all. */
export function TicketStack({
    game,
    map,
    layout,
    isShaded = false,
    onOpen,
}: {
    game: GameData;
    map: GameMap;
    layout: TableLayout;
    /** The lamp is down on a choice. */
    isShaded?: boolean;
    onOpen: () => void;
}) {
    const tickets = sortedTickets(game, map);
    const edges = layout === 'side' ? 1 : EDGES;
    const hidden = tickets.length - edges;

    if (tickets.length === 0) {
        return (
            <p className="grid h-22.5 place-items-center rounded-sheet border border-dashed border-current text-center text-xs table-side:h-11 table-tablet:text-small table-wide:text-small">
                {t('No trips')}
            </p>
        );
    }

    return (
        <button
            type="button"
            aria-label={t('Your trips (:completed of :count completed)', {
                completed: tickets.filter(({ isCompleted }) => isCompleted)
                    .length,
                count: tickets.length,
            })}
            onClick={onOpen}
            data-tickets=""
            className="relative flex min-h-11 w-full cursor-pointer flex-col justify-end rounded-sheet text-start text-small text-key outline-none focus-visible:focus-table"
        >
            {tickets.slice(0, edges).map(({ trip, letter, isCompleted }) => (
                <span
                    key={trip.id}
                    data-ticket={trip.id}
                    className="relative flex h-8.5 w-full items-center justify-center gap-2 rounded-sheet bg-card-stock px-1 shadow-raised not-first:-mt-1.5 table-side:h-11 table-tablet:px-2 table-wide:px-2"
                >
                    <Letter isCompleted={isCompleted}>{letter}</Letter>
                    <span className="hidden min-w-0 flex-1 truncate font-medium table-wide:block">
                        {endsLabel(trip, map)}
                    </span>
                    <span className="hidden tabular-nums table-tablet:block table-tablet:flex-1 table-wide:block">
                        {tc(':count point|:count points', trip.points)}
                    </span>
                </span>
            ))}
            {hidden > 0 && (
                <span
                    data-more=""
                    className="absolute -end-2 -bottom-2 grid h-6 min-w-6 place-items-center rounded-full border border-key bg-enamel-white px-1 text-xs font-semibold tabular-nums table-side:-end-1 table-side:-bottom-1 table-side:h-5 table-side:min-w-5"
                >
                    +{hidden}
                </span>
            )}
            <Shade isShaded={isShaded} className="rounded-sheet" />
        </button>
    );
}
