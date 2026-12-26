import { MARK } from '@/components/table/marks';
import {
    SheetDialog,
    SheetDialogContent,
} from '@/components/table/sheet-dialog';
import { endsLabel } from '@/lib/game';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GameData, GameMap } from '@/types/game';
import { Ticket, sortedTickets } from './ticket';

/** All your tickets. A press on one shows its trip on the board, or no longer. */
export function TripsSheet({
    game,
    map,
    shownTripId,
    isOpen,
    onToggle,
    onClose,
    onCloseAutoFocus,
}: {
    game: GameData;
    map: GameMap;
    shownTripId: string | null;
    isOpen: boolean;
    onToggle: (tripId: string) => void;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const trips = sortedTickets(game, map);
    const completed = trips.filter(({ isCompleted }) => isCompleted).length;

    return (
        <SheetDialog open={isOpen} onOpenChange={onClose}>
            <SheetDialogContent
                title={t('Your trips (:completed of :count completed)', {
                    completed,
                    count: trips.length,
                })}
                description={
                    trips.length === 0
                        ? t('You have no trips yet.')
                        : t('Missed trips take points away at the end.')
                }
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <ul className="flex flex-col gap-3 empty:hidden">
                    {trips.map(({ trip, letter, isCompleted }) => (
                        <li key={trip.id}>
                            <button
                                type="button"
                                aria-pressed={trip.id === shownTripId}
                                aria-label={`${letter}: ${endsLabel(trip, map, t('to'))}, ${tc(':count point|:count points', trip.points)}, ${isCompleted ? t('completed') : t('not completed')}`}
                                onClick={() => onToggle(trip.id)}
                                className={cn(
                                    'block w-full cursor-pointer rounded-sheet outline-none focus-visible:focus-table',
                                    trip.id === shownTripId && [
                                        MARK,
                                        'outline-solid',
                                    ],
                                )}
                            >
                                <Ticket
                                    trip={trip}
                                    map={map}
                                    letter={letter}
                                    isCompleted={isCompleted}
                                />
                            </button>
                        </li>
                    ))}
                </ul>
            </SheetDialogContent>
        </SheetDialog>
    );
}
