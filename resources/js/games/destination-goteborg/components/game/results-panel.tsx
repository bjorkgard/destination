import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { PlayerMarker } from '@/components/game/badges';
import { StartErrorBanner } from '@/components/game/banner';
import {
    GameButton,
    LinkButton,
    PanelHeading,
    rowNameClass,
} from '@/components/game/controls';
import { NewGameLink } from '@/games/destination-goteborg/components/game/players';
import { YourFlight } from '@/games/destination-goteborg/components/game/your-flight';
import { SLUG } from '@/games/destination-goteborg/lib/slug';
import { MakePublic } from '@/components/players/make-public';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { useStartGame } from '@/hooks/use-start-game';
import { endsLabel, findTrip, ordinal, signed } from '@/lib/game';
import { cn } from '@/lib/utils';
import { create } from '@/routes/destination-goteborg/rooms';
import type { GameData, GameMap, Rules, SeatResult } from '@/types/game';
import { t, tc } from '@/lib/i18n';

export function ResultsPanel({
    game,
    results,
    map,
    rules,
}: {
    game: GameData;
    results: SeatResult[];
    map: GameMap;
    rules: Rules;
}) {
    const { start, isStarting, error } = useStartGame();
    const longest = Math.max(
        ...results.map(({ longestRoute }) => longestRoute.length),
    );
    // A seat that a bot held at the end left early, and never wins. A guest seat has no profile to make public.
    const hasWon =
        game.isAccountSeat &&
        results.find(({ seat }) => seat === game.view.seat)?.placement === 1 &&
        !game.seats[game.view.seat].heldByBot;

    return (
        <div className="flex flex-col gap-3">
            <PanelHeading>{t('Results')}</PanelHeading>
            {/* Null with a longest route of 0 cars. */}
            {game.flight !== null && (
                <YourFlight game={game} flight={game.flight} map={map} />
            )}
            <ol className="flex flex-col gap-2">
                {results
                    .toSorted((a, b) => a.placement - b.placement)
                    .map((result) => (
                        <SeatBlock
                            key={result.seat}
                            result={result}
                            game={game}
                            map={map}
                            rules={rules}
                            hasLongestRoute={
                                longest > 0 &&
                                result.longestRoute.length === longest
                            }
                        />
                    ))}
            </ol>
            {hasWon && (
                <MakePublic slug={SLUG} text={t('See my map of Göteborg.')} />
            )}
            {game.isRoom ? (
                <LinkButton href={create()}>{t('New game')}</LinkButton>
            ) : (
                <>
                    {error !== null && <StartErrorBanner error={error} />}
                    <GameButton
                        isBusy={isStarting}
                        onClick={() =>
                            start(
                                game.seats.flatMap(
                                    ({ botLevel }) => botLevel ?? [],
                                ),
                            )
                        }
                    >
                        {isStarting ? t('Starting…') : t('Play again')}
                    </GameButton>
                    <div className="text-center">
                        <NewGameLink>{t('Change opponents')}</NewGameLink>
                    </div>
                </>
            )}
        </div>
    );
}

function SeatBlock({
    result,
    game,
    map,
    rules,
    hasLongestRoute,
}: {
    result: SeatResult;
    game: GameData;
    map: GameMap;
    rules: Rules;
    hasLongestRoute: boolean;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const { seat, completedTripIds, missedTripIds } = result;
    const points = (tripIds: string[]) =>
        tripIds.reduce((sum, id) => sum + findTrip(map, id).points, 0);

    return (
        <li
            className={cn(
                'rounded-lg border border-border p-3 tabular-nums',
                seat === game.view.seat && 'bg-game-tint',
            )}
        >
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">
                    {ordinal(result.placement)}
                </span>
                <PlayerMarker seat={seat} className="size-6" />
                <span className={cn(rowNameClass, 'font-medium')}>
                    {game.seats[seat].name}
                </span>
                <span className="text-xl/6.5 font-semibold">
                    {tc(':count point|:count points', result.score)}
                </span>
            </div>
            <div className="mt-1 text-sm">
                <p>
                    {tc(
                        'Routes :count point|Routes :count points',
                        game.view.seats[seat].score,
                    )}
                </p>
                <p className="flex flex-wrap justify-between gap-x-2">
                    <span>
                        {t('Trips +:completed / −:missed points', {
                            completed: points(completedTripIds),
                            missed: points(missedTripIds),
                        })}
                    </span>
                    <span className="text-game-muted">
                        {t(':completed completed, :missed missed', {
                            completed: completedTripIds.length,
                            missed: missedTripIds.length,
                        })}
                    </span>
                </p>
                <p className="flex flex-wrap justify-between gap-x-2">
                    <span>
                        {tc(
                            'Longest route :count car|Longest route :count cars',
                            result.longestRoute.length,
                        )}
                    </span>
                    {hasLongestRoute && (
                        <span className="font-medium">
                            {t('+:bonus points', {
                                bonus: rules.longestRouteBonus,
                            })}
                        </span>
                    )}
                </p>
            </div>
            <Collapsible open={isOpen} onOpenChange={setIsOpen}>
                <CollapsibleTrigger asChild>
                    <GameButton
                        variant="ghost"
                        className="-ms-2 -mb-2 px-2 text-sm"
                    >
                        {isOpen ? t('Hide trips') : t('Show trips')}
                    </GameButton>
                </CollapsibleTrigger>
                <CollapsibleContent className="pt-2 text-sm">
                    {completedTripIds.length + missedTripIds.length === 0 && (
                        <p>{t('No trips.')}</p>
                    )}
                    <ul className="flex flex-col gap-2">
                        {completedTripIds.map((id) => (
                            <TripResult
                                key={id}
                                id={id}
                                map={map}
                                isCompleted
                            />
                        ))}
                        {missedTripIds.map((id) => (
                            <TripResult
                                key={id}
                                id={id}
                                map={map}
                                isCompleted={false}
                            />
                        ))}
                    </ul>
                </CollapsibleContent>
            </Collapsible>
        </li>
    );
}

function TripResult({
    id,
    map,
    isCompleted,
}: {
    id: string;
    map: GameMap;
    isCompleted: boolean;
}) {
    const trip = findTrip(map, id);
    const Icon = isCompleted ? Check : X;

    return (
        <li className="flex items-start gap-2 max-[20rem]:flex-wrap">
            <span className={rowNameClass}>{endsLabel(trip, map)}</span>
            <span
                className={cn(
                    'flex items-center gap-1',
                    isCompleted ? 'text-game-success' : 'text-game-danger',
                )}
            >
                {isCompleted ? `+${trip.points}` : signed(-trip.points)}
                <Icon className="size-4" aria-hidden />
                {isCompleted ? t('Completed') : t('Missed')}
            </span>
        </li>
    );
}
