import { Land } from '@/components/game/board-shapes';
import type { GameMap } from '@/types/game';
import largeAvif from '../../board-2400.avif';
import largeWebp from '../../board-2400.webp';
import smallAvif from '../../board-1200.avif';
import smallWebp from '../../board-1200.webp';
import { shownSize } from '../../lib/board-view';

/**
 * What lies under the routes: the flat map, the drawn map over it and the frame. The flat one stays when the picture
 * is slow or fails, or when the player wants more contrast. All of it lies outside the flow, so nothing moves then, and
 * under the lamp of the surface it is on, whose layers are at -z-1.
 */
export function BoardGround({
    map,
    scale,
    frame,
}: {
    map: GameMap;
    scale: number;
    frame: number;
}) {
    const { width, height } = shownSize(frame);
    const sizes = `${Math.round(shownSize(0).width * scale)}px`;

    return (
        <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-2 select-none"
        >
            <svg
                viewBox={`${-frame} ${-frame} ${width} ${height}`}
                className="absolute inset-0 size-full"
            >
                <Land map={map} />
                {frame > 0 && <Frame width={frame} />}
            </svg>
            <div className="absolute" style={{ inset: frame * scale }}>
                <picture className="contrast-more:hidden forced-colors:hidden">
                    <source
                        type="image/avif"
                        srcSet={`${smallAvif} 1200w, ${largeAvif} 2400w`}
                        sizes={sizes}
                    />
                    <img
                        // Before the address, or the browser starts to load at once.
                        sizes={sizes}
                        srcSet={`${smallWebp} 1200w, ${largeWebp} 2400w`}
                        src={smallWebp}
                        alt=""
                        draggable={false}
                        // No width: with both sides set, Chrome shows a broken picture as a frame with an icon.
                        className="absolute inset-0 h-full max-w-none"
                    />
                </picture>
                {/* So that the drawing lies further back than the lines. */}
                <div className="absolute inset-0 bg-game-navy/30 contrast-more:hidden forced-colors:hidden" />
            </div>
        </div>
    );
}

/** A printed edge round the map: one line at the outside and one at the map. */
function Frame({ width }: { width: number }) {
    /** A rectangle whose sides lie this far outside the map. */
    const around = (distance: number) => ({
        x: -distance,
        y: -distance,
        width: shownSize(distance).width,
        height: shownSize(distance).height,
    });

    return (
        <g className="fill-none">
            <rect
                {...around(width / 2)}
                strokeWidth={width}
                className="stroke-board-land"
            />
            <rect
                {...around(width - 1)}
                strokeWidth={2}
                className="stroke-board-line"
            />
            <rect
                {...around(3)}
                strokeWidth={1}
                className="stroke-board-line"
            />
        </g>
    );
}
