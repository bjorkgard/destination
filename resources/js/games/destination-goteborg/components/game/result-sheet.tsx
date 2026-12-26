import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { PlayerMarker } from '@/components/game/badges';
import { StartErrorBanner } from '@/components/game/banner';
import { rowNameClass } from '@/components/game/controls';
import { PaperPanel } from '@/components/table/paper-panel';
import { TactileButton } from '@/components/table/tactile-button';
import { NewGameLink } from '@/games/destination-goteborg/components/game/new-game-link';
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
import {
    bestThing,
    bestThingText,
} from '@/games/destination-goteborg/lib/table-effects';
import { cn } from '@/lib/utils';
import { create } from '@/routes/destination-goteborg/rooms';
import type { GameData, GameMap, Rules, SeatResult } from '@/types/game';
import type { BestThing } from '@/games/destination-goteborg/lib/table-effects';
import { t, tc } from '@/lib/i18n';

export const RESULT_HEADING_ID = 'result-heading';

/** Who won and why, on a sheet in the centre of the table: the winner first, and a new game last. */
export function ResultSheet({
    game,
    results,
    map,
    rules,
    onLookAtBoard,
    onFlightToken,
}: {
    game: GameData;
    results: SeatResult[];
    map: GameMap;
    rules: Rules;
    /** Puts the sheet away. The message on the table brings it back. */
    onLookAtBoard: () => void;
    onFlightToken: (token: string | null) => void;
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
        <PaperPanel
            data-lamp="result"
            className="flex max-h-full w-full max-w-xl flex-col overflow-y-auto p-4 shadow-above sm:p-6"
        >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                <h2
                    id={RESULT_HEADING_ID}
                    tabIndex={-1}
                    className="rounded-sheet text-heading outline-none focus-visible:focus-table"
                >
                    {t('Results')}
                </h2>
                <TactileButton
                    variant="white"
                    onClick={onLookAtBoard}
                    className="px-4"
                >
                    {t('Look at the board')}
                </TactileButton>
            </div>
            <ol className="flex flex-col">
                {results
                    .toSorted((a, b) => a.placement - b.placement)
                    .map((result) => (
                        <SeatBlock
                            key={result.seat}
                            result={result}
                            game={game}
                            map={map}
                            rules={rules}
                            best={bestThing(
                                results,
                                result.seat,
                                game.view.seats.map(
                                    ({ claims }) => claims.length,
                                ),
                                map,
                            )}
                            hasLongestRoute={
                                longest > 0 &&
                                result.longestRoute.length === longest
                            }
                        />
                    ))}
            </ol>
            <div className="flex flex-col gap-6 pt-6">
                {hasWon && (
                    <MakePublic
                        slug={SLUG}
                        text={t('See my map of Göteborg.')}
                    />
                )}
                {/* Null with a longest route of 0 cars. */}
                {game.flight !== null && (
                    <YourFlight
                        game={game}
                        flight={game.flight}
                        map={map}
                        onToken={onFlightToken}
                    />
                )}
                {error !== null && <StartErrorBanner error={error} />}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    {game.isRoom ? (
                        <TactileButton href={create()}>
                            {t('New game')}
                        </TactileButton>
                    ) : (
                        <>
                            <TactileButton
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
                            </TactileButton>
                            <NewGameLink>{t('Change opponents')}</NewGameLink>
                        </>
                    )}
                </div>
            </div>
        </PaperPanel>
    );
}

function SeatBlock({
    result,
    game,
    map,
    rules,
    best,
    hasLongestRoute,
}: {
    result: SeatResult;
    game: GameData;
    map: GameMap;
    rules: Rules;
    /** What a player who did not win did best. */
    best: BestThing | null;
    hasLongestRoute: boolean;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const { seat, completedTripIds, missedTripIds } = result;
    const points = (tripIds: string[]) =>
        tripIds.reduce((sum, id) => sum + findTrip(map, id).points, 0);
    const completedPoints = points(completedTripIds);

    return (
        <li
            className={cn(
                '-mx-2 border-t border-line/40 px-2 py-3 tabular-nums',
                seat === game.view.seat && 'bg-sheet-soft',
            )}
        >
            <div className="flex flex-wrap items-center gap-2">
                {result.placement === 1 ? (
                    <span
                        data-brass=""
                        className="inline-block rounded-piece border border-key bg-brass px-1.5 text-body font-semibold text-key"
                    >
                        {ordinal(1)}
                    </span>
                ) : (
                    <span className="text-body font-semibold">
                        {ordinal(result.placement)}
                    </span>
                )}
                <PlayerMarker seat={seat} className="size-6" />
                <span className={cn(rowNameClass, 'text-label')}>
                    {game.seats[seat].name}
                </span>
                <span data-total="" className="text-heading">
                    {tc(':count point|:count points', result.score)}
                </span>
            </div>
            {best !== null && (
                <p data-best="" className="mt-1 text-label">
                    {bestThingText(best, map)}
                </p>
            )}
            {/* What has points in data-points sends them into the score when the game ends. */}
            <div className="mt-1 text-small">
                <p>
                    {tc(
                        'Routes :count point|Routes :count points',
                        game.view.seats[seat].score,
                    )}
                </p>
                <p className="flex flex-wrap justify-between gap-x-2">
                    <span data-points={completedPoints || undefined}>
                        {t('Trips +:completed / −:missed points', {
                            completed: completedPoints,
                            missed: points(missedTripIds),
                        })}
                    </span>
                    <span className="text-ink-soft">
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
                        <span
                            data-points={rules.longestRouteBonus}
                            className="font-medium"
                        >
                            {t('+:bonus points', {
                                bonus: rules.longestRouteBonus,
                            })}
                        </span>
                    )}
                </p>
            </div>
            <Collapsible open={isOpen} onOpenChange={setIsOpen}>
                <CollapsibleTrigger asChild>
                    <button
                        type="button"
                        className="min-h-11 cursor-pointer rounded-sheet text-small text-link underline underline-offset-4 outline-none focus-visible:focus-table"
                    >
                        {isOpen ? t('Hide trips') : t('Show trips')}
                    </button>
                </CollapsibleTrigger>
                <CollapsibleContent className="text-small">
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
                    isCompleted ? 'text-success' : 'text-danger-text',
                )}
            >
                {isCompleted ? `+${trip.points}` : signed(-trip.points)}
                <Icon className="size-4" aria-hidden />
                {isCompleted ? t('Completed') : t('Missed')}
            </span>
        </li>
    );
}
