import { gameParts } from '@/components/players/game-parts';
import { initialOf } from '@/lib/player';
import { cn } from '@/lib/utils';

/** The lid of a game's box with its mark, or the first letter without one. Decorative, because the name always stands beside it. */
export function GameLid({
    slug,
    name,
    className,
}: {
    slug: string;
    name: string;
    className?: string;
}) {
    const { Mark } = gameParts(slug);

    return (
        <span
            aria-hidden
            className={cn(
                'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-box bg-card-stock text-heading text-key shadow-rest ring-1 ring-line',
                className,
            )}
        >
            {Mark === undefined ? initialOf(name) : <Mark />}
        </span>
    );
}
