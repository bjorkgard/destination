import {
    GameButton,
    PanelHeading,
    StickyAction,
    rowClass,
    rowNameClass,
} from '@/components/game/controls';
import type { Moves } from '@/components/game/controls';
import { Checkbox } from '@/components/ui/checkbox';
import {
    endsLabel,
    findKeepTripsAction,
    findTrip,
    minimumTrips,
} from '@/lib/game';
import { cn } from '@/lib/utils';
import type { GameData, GameMap } from '@/types/game';
import { t, tc } from '@/lib/i18n';

/** The letters that mark the offered trips on the board. */
export const TRIP_LETTERS = ['A', 'B', 'C'];

export function TripChooser({
    game: { view, legalActions },
    map,
    selectedTripIds,
    onToggle,
    moves,
}: {
    game: GameData;
    map: GameMap;
    selectedTripIds: string[];
    onToggle: (tripId: string) => void;
    moves: Moves;
}) {
    const action = findKeepTripsAction(legalActions, selectedTripIds);
    // The guide allows only the trips it asks for.
    const isEnough =
        action !== -1 &&
        (moves.guide === undefined || action === moves.guide.expected);

    return (
        <div className="flex flex-col gap-3">
            <PanelHeading>
                {view.phase === 'starting_trips'
                    ? t('Choose your trips')
                    : t('Choose trips to keep')}
            </PanelHeading>
            <p className="text-sm">
                {t(
                    'Completed trips add points. Missed trips take the same points away.',
                )}
            </p>
            <ul className="flex flex-col gap-1">
                {view.offeredTrips.map((tripId, index) => {
                    const trip = findTrip(map, tripId);
                    const isSelected = selectedTripIds.includes(tripId);

                    return (
                        <li key={tripId}>
                            <label
                                className={cn(
                                    rowClass,
                                    'cursor-pointer',
                                    isSelected &&
                                        'border-game-blue bg-game-tint',
                                )}
                            >
                                <Checkbox
                                    data-trip={tripId}
                                    checked={isSelected}
                                    aria-disabled={
                                        moves.pending !== null || undefined
                                    }
                                    onCheckedChange={() => {
                                        if (moves.pending === null) {
                                            onToggle(tripId);
                                        }
                                    }}
                                    className="size-5 shadow-none focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                                />
                                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-game-navy bg-game-sky text-sm font-semibold">
                                    {TRIP_LETTERS[index]}
                                </span>
                                <span
                                    className={cn(rowNameClass, 'font-medium')}
                                >
                                    {endsLabel(trip, map)}
                                </span>
                                <span className="shrink-0 text-sm tabular-nums">
                                    {tc(
                                        ':count point|:count points',
                                        trip.points,
                                    )}
                                </span>
                            </label>
                        </li>
                    );
                })}
            </ul>
            <StickyAction>
                <GameButton
                    data-action={isEnough ? action : undefined}
                    isDisabled={!isEnough || moves.pending !== null}
                    isBusy={isEnough && moves.pending === action}
                    onClick={() => moves.send(action)}
                    className={cn(
                        'w-full',
                        !isEnough &&
                            'aria-disabled:bg-primary/50 aria-disabled:text-game-navy aria-disabled:opacity-100',
                    )}
                >
                    {isEnough
                        ? tc(
                              'Keep :count trip|Keep :count trips',
                              selectedTripIds.length,
                          )
                        : (moves.guide?.hint ??
                          t('Choose at least :count', {
                              count: minimumTrips(legalActions),
                          }))}
                </GameButton>
            </StickyAction>
        </div>
    );
}
