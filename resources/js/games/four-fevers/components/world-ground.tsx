import { MAP } from '../lib/map-view';
import type { Match, Region, WorldMap } from '../types';

/**
 * What lies under the routes: the land in the tint of each region's fever, and the drawing that lets it through. The flat
 * land stays when the picture is slow or fails. All of it lies outside the flow, so nothing moves then, and under the
 * lamp of the surface it is on, whose layers are at -z-1.
 */
export function WorldGround({
    map: { land, pictures },
    fevers,
    scale,
}: {
    map: WorldMap;
    fevers: Match['fevers'];
    /** Pixels for each board unit. */
    scale: number;
}) {
    const sizes = `${Math.round(MAP.width * scale)}px`;
    const sources = ({ small, large }: { small: string; large: string }) =>
        `${small} 1200w, ${large} 2400w`;

    return (
        <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-2 select-none contrast-more:hidden"
        >
            <svg
                viewBox={`0 0 ${MAP.width} ${MAP.height}`}
                className="absolute inset-0 size-full"
            >
                {(Object.keys(land) as Region[]).map((region) => (
                    <path
                        key={region}
                        d={land[region]}
                        fill={`var(--color-land-${fevers[region]})`}
                    />
                ))}
            </svg>
            <picture className="forced-colors:hidden">
                <source
                    type="image/avif"
                    srcSet={sources(pictures.avif)}
                    sizes={sizes}
                />
                <img
                    // Before the address, or the browser starts to load at once.
                    sizes={sizes}
                    srcSet={sources(pictures.webp)}
                    src={pictures.webp.small}
                    alt=""
                    draggable={false}
                    // No width: with both sides set, Chrome shows a broken picture as a frame with an icon.
                    className="absolute inset-0 h-full max-w-none"
                />
            </picture>
        </div>
    );
}
