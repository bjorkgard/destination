import { TypeBadge } from '@/components/game/badges';
import { CardArt } from '@/games/destination-goteborg/components/game/card-art';
import { groupHand, typeName } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types/game';

/** All nine types in the same places, so that the person learns where to look. */
export function Hand({
    cards,
    drawn,
    className,
}: {
    cards: VehicleType[];
    /** The cards drawn since the move before. */
    drawn: VehicleType[];
    className?: string;
}) {
    const drawnCounts = groupHand(drawn);

    return (
        <ul className={cn('grid gap-2', className)}>
            {groupHand(cards).map(({ type, count }, index) => {
                const drawnCount = drawnCounts[index].count;

                return (
                    <li
                        key={type}
                        className={cn(
                            'flex min-h-15 flex-col justify-center gap-1 rounded-lg border border-border p-1 lg:min-h-16',
                            count === 0 &&
                                'border-dashed border-game-control text-game-muted',
                            drawnCount > 0 && 'bg-game-tint',
                        )}
                    >
                        <span className="sr-only">
                            {`${typeName(type)}: ${count}`}
                        </span>
                        <CardArt
                            type={type}
                            className={cn(
                                'h-[24px] w-full',
                                count === 0 && 'opacity-50',
                            )}
                        />
                        <span
                            aria-hidden
                            // A narrow tile puts the count under the badge, so that it never runs into the next tile.
                            className="flex flex-wrap items-center gap-1"
                        >
                            <TypeBadge
                                type={type}
                                isOnBoard
                                className="size-5.5"
                            />
                            <span className="text-base/5 font-semibold whitespace-nowrap tabular-nums">
                                ×{count}
                                {drawnCount > 0 && (
                                    <span className="ms-1 text-sm font-normal">
                                        +{drawnCount}
                                    </span>
                                )}
                            </span>
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}
