import { cn } from '@/lib/utils';
import { BOARD } from '../lib/map-view';
import type { BoardPart } from '../lib/map-view';
import type { WorldMap } from '../types';
import { BoardFrame } from './board-frame';

/** The land alone, which a card on the board shows a part of. */
export const LAND_ID = 'four-fevers-land';

/**
 * What lies under the routes: the land in one flat blue, the picture of the board over it, and the frame. The flat land
 * stays when the picture is slow or fails. All of it lies outside the flow, so nothing moves then, and under the lamp of
 * the surface it is on, whose layers are at -z-1.
 */
export function WorldGround({
    map,
    scale,
    part,
}: {
    map: WorldMap;
    /** Pixels for each board unit. */
    scale: number;
    part: BoardPart;
}) {
    const { land, pictures } = map;
    const isBoard = part === BOARD;
    const width = `${Math.round(BOARD.width * scale)}px`;
    const viewBox = `${BOARD.left} 0 ${BOARD.width} ${BOARD.height}`;
    const sources = ({ small, large }: { small: string; large: string }) =>
        `${small} 1350w, ${large} 2700w`;

    return (
        <div
            aria-hidden
            className={cn(
                'pointer-events-none absolute inset-0 -z-2 overflow-clip select-none',
                // The middle has no frame, so there the board goes over into the sea round it.
                !isBoard &&
                    'mask-y-from-95% mask-x-from-97% contrast-more:mask-none',
            )}
        >
            <div
                className="absolute inset-y-0"
                style={{
                    left: (BOARD.left - part.left) * scale,
                    width: BOARD.width * scale,
                }}
            >
                <svg
                    viewBox={viewBox}
                    className="absolute inset-0 size-full contrast-more:hidden"
                >
                    <g className="fill-(--color-land) stroke-(--color-land)">
                        <g id={LAND_ID}>
                            {Object.entries(land).map(([region, shapes]) => (
                                // The line closes the seam between two regions.
                                <path key={region} d={shapes} />
                            ))}
                        </g>
                    </g>
                </svg>
                <picture className="contrast-more:hidden forced-colors:hidden">
                    <source
                        type="image/avif"
                        srcSet={sources(pictures.avif)}
                        sizes={width}
                    />
                    <img
                        // Before the address, or the browser starts to load at once.
                        sizes={width}
                        srcSet={sources(pictures.webp)}
                        src={pictures.webp.small}
                        alt=""
                        draggable={false}
                        // No width: with both sides set, Chrome shows a broken picture as a frame with an icon.
                        className="absolute inset-0 h-full max-w-none"
                    />
                </picture>
                {isBoard && (
                    <svg
                        viewBox={viewBox}
                        className="absolute inset-0 size-full"
                    >
                        <BoardFrame map={map} />
                    </svg>
                )}
            </div>
        </div>
    );
}
