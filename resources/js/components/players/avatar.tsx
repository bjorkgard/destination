import { initialOf } from '@/lib/player';
import { cn } from '@/lib/utils';

/** Decorative, because the handle beside it names the player. Until the pictures are drawn, the first letter stands in. */
export function PlayerAvatar({
    handle,
    className,
}: {
    handle: string;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            className={cn(
                'flex shrink-0 items-center justify-center rounded-full bg-game-tint font-semibold text-game-navy',
                className,
            )}
        >
            {initialOf(handle)}
        </span>
    );
}
