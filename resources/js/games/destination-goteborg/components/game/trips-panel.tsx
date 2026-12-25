import { PanelHeading, focusRing } from '@/components/game/controls';
import { MARK } from '@/components/table/marks';
import {
    Ticket,
    sortedTickets,
} from '@/games/destination-goteborg/components/game/ticket';
import { endsLabel } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { GameData, GameMap } from '@/types/game';
import { t, tc } from '@/lib/i18n';

export function TripsPanel({
    game,
    map,
    shownTripId,
    onToggle,
}: {
    game: GameData;
    map: GameMap;
    shownTripId: string | null;
    onToggle: (tripId: string) => void;
}) {
    const trips = sortedTickets(game, map);
    const completed = trips.filter(({ isCompleted }) => isCompleted).length;

    return (
        <div className="flex flex-col gap-2">
            <PanelHeading>
                {t('Your trips (:completed of :count completed)', {
                    completed,
                    count: trips.length,
                })}
            </PanelHeading>
            <p className="text-sm">
                {trips.length === 0
                    ? t('You have no trips yet.')
                    : t('Missed trips take points away at the end.')}
            </p>
            <ul className="flex flex-col gap-2">
                {trips.map(({ trip, letter, isCompleted }) => (
                    <li key={trip.id}>
                        <button
                            type="button"
                            aria-pressed={trip.id === shownTripId}
                            aria-label={`${letter}: ${endsLabel(trip, map, t('to'))}, ${tc(':count point|:count points', trip.points)}, ${isCompleted ? t('completed') : t('not completed')}`}
                            onClick={() => onToggle(trip.id)}
                            className={cn(
                                'block w-full cursor-pointer rounded-sheet',
                                trip.id === shownTripId && MARK,
                                focusRing,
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
        </div>
    );
}
