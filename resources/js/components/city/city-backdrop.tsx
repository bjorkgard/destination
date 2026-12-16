import type { RefObject } from 'react';
import type { CityState } from '@/hooks/use-city';
import type { LightPhase } from '@/lib/city/sun';
import { cn } from '@/lib/utils';

/** The still of the city in a light, a wide crop for landscape screens and a tall one for portrait. */
function Still({
    phase,
    className,
}: {
    phase: LightPhase;
    className?: string;
}) {
    return (
        <picture>
            <source
                media="(orientation: portrait)"
                type="image/avif"
                srcSet={`/city/${phase}-tall.avif`}
            />
            <source
                media="(orientation: portrait)"
                type="image/webp"
                srcSet={`/city/${phase}-tall.webp`}
            />
            <source type="image/avif" srcSet={`/city/${phase}-wide.avif`} />
            <img
                src={`/city/${phase}-wide.webp`}
                alt=""
                fetchPriority="high"
                className={cn(
                    'absolute inset-0 size-full object-cover',
                    className,
                )}
            />
        </picture>
    );
}

/**
 * The scene behind the page, fixed to the viewport: the moving city, the still over it until the city is ready,
 * and a scrim that keeps the text readable. All of it is decoration.
 */
export function CityBackdrop({
    phase,
    state,
    container,
    isRender = false,
}: {
    phase: LightPhase;
    state: CityState;
    container: RefObject<HTMLDivElement | null>;
    /** Only the scene, for the script that renders the stills. */
    isRender?: boolean;
}) {
    return (
        <div
            aria-hidden
            className="fixed inset-0 h-dvh overflow-hidden bg-game-navy"
        >
            {/* MapLibre's own CSS makes its container relative, so the size comes from this wrapper. */}
            <div className="absolute inset-0">
                <div ref={container} className="size-full" />
            </div>
            {!isRender && state !== 'running' && (
                <Still
                    phase={phase}
                    className={cn(
                        'transition-opacity duration-600',
                        state === 'showing' && 'opacity-0',
                        state === 'fallback' && 'starting:opacity-0',
                    )}
                />
            )}
            {!isRender && (
                // At least 75 % navy under the hero text, so it stays readable over the brightest day still. On a wide
                // screen the text ends at 36rem whatever the width, so the stops are lengths there.
                <div className="absolute inset-0 bg-linear-to-t from-game-navy/90 via-game-navy/75 via-45% to-transparent lg:bg-linear-to-r lg:via-[38rem] lg:to-[max(80%,50rem)]" />
            )}
        </div>
    );
}
