import { MARK } from '@/components/table/marks';
import { Checkbox } from '@/components/ui/checkbox';
import { endsLabel, findTrip, tripLetter } from '@/lib/game';
import { tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GameData, GameMap } from '@/types/game';
import { Letter, Ticket } from './ticket';

/** The offered trips to tick: tickets on the table, or rows on the slip where the table has no room for them. */
export function OfferedTrips({
    game: { view },
    map,
    selectedTripIds,
    isRows,
    isSending,
    onToggle,
}: {
    game: GameData;
    map: GameMap;
    selectedTripIds: string[];
    isRows: boolean;
    isSending: boolean;
    onToggle: (tripId: string) => void;
}) {
    return (
        <ul
            data-lamp="offer"
            className={
                isRows
                    ? 'flex flex-col divide-y divide-key/15'
                    : 'grid gap-2 table-tablet:grid-cols-3 table-tablet:gap-3'
            }
        >
            {view.offeredTrips.map((tripId, index) => {
                const trip = findTrip(map, tripId);
                const letter = tripLetter(view.trips.length + index);
                const isSelected = selectedTripIds.includes(tripId);
                const checkbox = (
                    <Checkbox
                        data-trip={tripId}
                        checked={isSelected}
                        aria-disabled={isSending || undefined}
                        onCheckedChange={() => {
                            if (!isSending) {
                                onToggle(tripId);
                            }
                        }}
                        // On card stock, which is the same in both appearances.
                        className="size-5 border-key shadow-none [--focus-gap:var(--color-card-stock)] data-[state=checked]:border-enamel data-[state=checked]:bg-enamel data-[state=checked]:text-white"
                    />
                );

                return (
                    <li key={tripId}>
                        {isRows ? (
                            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small/4.5 table-side:gap-1">
                                {checkbox}
                                <Letter isCompleted={false}>{letter}</Letter>
                                <span className="min-w-0 flex-1 font-medium wrap-break-word table-side:tracking-tight">
                                    {endsLabel(trip, map)}
                                </span>
                                <span className="tabular-nums">
                                    {tc(
                                        ':count point|:count points',
                                        trip.points,
                                    )}
                                </span>
                            </label>
                        ) : (
                            <label
                                className={cn(
                                    'grid h-full cursor-pointer rounded-sheet',
                                    isSelected && [MARK, 'outline-solid'],
                                )}
                            >
                                <Ticket
                                    trip={trip}
                                    map={map}
                                    letter={letter}
                                    className="min-h-22.5 table-column:min-h-17.5"
                                >
                                    {checkbox}
                                </Ticket>
                            </label>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
