import { gameParts } from '@/components/players/game-parts';
import { PartBoundary } from '@/components/players/part-boundary';
import { initialOf } from '@/lib/player';
import { cn } from '@/lib/utils';

/** The lid of a game's box with its mark, or the first letter when it has none or it fails. Decorative, because the name always stands beside it. */
export function GameLid({
    slug,
    name,
    className,
}: {
    slug: string;
    name: string;
    className?: string;
}) {
    const Mark = gameParts(slug)?.Mark;

    return (
        <span
            aria-hidden
            className={cn(
                'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-box bg-card-stock text-heading text-key shadow-rest ring-1 ring-line',
                className,
            )}
        >
            {Mark === undefined ? (
                initialOf(name)
            ) : (
                <PartBoundary key={slug} fallback={initialOf(name)}>
                    <Mark />
                </PartBoundary>
            )}
        </span>
    );
}
