import { TypeBadge } from '@/components/game/badges';
import { TYPE_NAMES, groupHand } from '@/lib/game';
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
                            'rounded-lg border border-border',
                            count === 0 &&
                                'border-dashed border-game-control text-game-muted',
                            drawnCount > 0 && 'bg-game-tint',
                        )}
                    >
                        <span className="sr-only">
                            {`${TYPE_NAMES[type]}: ${count}`}
                        </span>
                        <span
                            aria-hidden
                            className="flex h-full min-h-14 items-center gap-2 px-2"
                        >
                            <TypeBadge type={type} />
                            <span>
                                <span className="block text-xs font-medium">
                                    {TYPE_NAMES[type]}
                                </span>
                                <span className="block text-base/5 font-semibold whitespace-nowrap tabular-nums">
                                    ×{count}
                                    {drawnCount > 0 && (
                                        <span className="ms-1 text-sm">
                                            +{drawnCount}
                                        </span>
                                    )}
                                </span>
                            </span>
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}
