import { Check } from 'lucide-react';
import {
    PanelHeading,
    rowClass,
    rowNameClass,
} from '@/components/game/controls';
import { endsLabel, findTrip } from '@/lib/game';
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
    const trips = game.view.trips
        .map((tripId) => ({
            ...findTrip(map, tripId),
            isCompleted: game.completedTripIds.includes(tripId),
        }))
        .sort(
            (a, b) =>
                Number(a.isCompleted) - Number(b.isCompleted) ||
                b.points - a.points,
        );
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
            <ul className="flex flex-col gap-1">
                {trips.map((trip) => (
                    <li key={trip.id}>
                        <button
                            type="button"
                            aria-pressed={trip.id === shownTripId}
                            aria-label={`${endsLabel(trip, map, t('to'))}, ${tc(':count point|:count points', trip.points)}, ${trip.isCompleted ? t('completed') : t('not completed')}`}
                            onClick={() => onToggle(trip.id)}
                            className={cn(
                                rowClass,
                                trip.id === shownTripId &&
                                    'border-game-blue bg-game-tint',
                            )}
                        >
                            <span className={cn(rowNameClass, 'font-medium')}>
                                {endsLabel(trip, map)}
                            </span>
                            <span className="shrink-0 text-end text-sm tabular-nums">
                                <span className="block">
                                    {tc(
                                        ':count point|:count points',
                                        trip.points,
                                    )}
                                </span>
                                {trip.isCompleted ? (
                                    <span className="flex items-center justify-end gap-1 text-game-success">
                                        <Check className="size-4" aria-hidden />
                                        {t('Completed')}
                                    </span>
                                ) : (
                                    <span className="block text-game-muted">
                                        {t('Not completed')}
                                    </span>
                                )}
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}
