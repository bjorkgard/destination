import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { BOARD } from '../lib/map-view';
import { isEventCard } from '../lib/names';
import type { City, EventCard, Fever, Role, WorldMap } from '../types';
import { FeverShape, feverColor } from './fever';
import { LAND_ID } from './world-ground';

/** How much of the board a city card shows from side to side, in board units. Its height follows the room. */
const WIDTH = 180;

/** The disc of the city with its light line, in board units. */
const DISC = 36;

/** What the browser chooses the map by: as wide as in the hand, so that it takes the file that the board mostly has. */
const MAP_SIZES = '840px';

/** The drawings in the order of their cells on the sheet, by rows. SOURCES.md makes the sheet in the same order. */
const CELLS: (Role | EventCard)[] = [
    'contingency-planner',
    'dispatcher',
    'medic',
    'operations-expert',
    'quarantine-specialist',
    'researcher',
    'scientist',
    'airlift',
    'forecast',
    'government-grant',
    'one-quiet-night',
    'resilient-population',
];
const COLUMNS = 4;

/** The size of a cell in percent of the box that shows it. The rest is cut off, or a line of the next cell would show at the edge. */
const CELL = 102;

/** Gone for who asks for more contrast, and in forced colours, also where a window shows it. The text on the card says all that they show. */
export const PICTURE_ONLY = 'contrast-more:hidden! forced-colors:hidden!';

/** Decoration on a card, in the box that `className` gives it: the painted map with a city in the middle. The flat land lies under it while it loads, and stays when it fails. */
export function CityPicture({
    city: { id, x, y },
    fever,
    map: { pictures },
    isInfection = false,
    className,
}: {
    city: City;
    fever: Fever;
    map: Pick<WorldMap, 'pictures'>;
    /** An infection card is the same under a green tint. */
    isInfection?: boolean;
    className?: string;
}) {
    // The corner of the board lies in the middle of the box, and moves from there by its own size.
    const board: CSSProperties = {
        width: `${(100 * BOARD.width) / WIDTH}%`,
        translate: `${share(x - BOARD.left, BOARD.width)} ${share(y, BOARD.height)}`,
    };
    const sources = ({ small, large }: { small: string; large: string }) =>
        `${small} 1350w, ${large} 2700w`;

    return (
        <span
            aria-hidden
            data-picture={id}
            className={cn(
                'relative block overflow-hidden bg-(--color-sea) contrast-more:bg-transparent',
                className,
            )}
        >
            <svg
                viewBox={`${BOARD.left} 0 ${BOARD.width} ${BOARD.height}`}
                className={cn(
                    'absolute top-1/2 left-1/2 max-w-none',
                    PICTURE_ONLY,
                )}
                style={board}
            >
                <use
                    href={`#${LAND_ID}`}
                    strokeWidth={1.6}
                    className="fill-(--color-land) stroke-(--color-frame)"
                />
            </svg>
            <picture className={PICTURE_ONLY}>
                <source
                    type="image/avif"
                    srcSet={sources(pictures.avif)}
                    sizes={MAP_SIZES}
                />
                <img
                    // Before the address, or the browser starts to load at once. Lazy, or a hidden one would be loaded too.
                    loading="lazy"
                    sizes={MAP_SIZES}
                    srcSet={sources(pictures.webp)}
                    src={pictures.webp.small}
                    alt=""
                    draggable={false}
                    // No height, as on the board: Chrome shows a broken picture with both sides as a frame with an icon.
                    className="absolute top-1/2 left-1/2 max-w-none"
                    style={board}
                />
            </picture>
            {isInfection && (
                <span
                    data-tint=""
                    className={cn(
                        'absolute inset-0 bg-(--color-back-infection) opacity-50',
                        PICTURE_ONLY,
                    )}
                />
            )}
            <svg
                viewBox={`${-DISC / 2} ${-DISC / 2} ${DISC} ${DISC}`}
                className="absolute top-1/2 left-1/2 -translate-1/2"
                style={{ width: `${(100 * DISC) / WIDTH}%` }}
            >
                <circle r={18} className="fill-board-line" />
                <circle r={16} className="fill-(--color-print)" />
                <circle r={13.6} fill={feverColor(fever)} />
                <FeverShape
                    fever={fever}
                    x={-8.5}
                    y={-8.5}
                    width={17}
                    height={17}
                    className="size-auto text-(--color-print)"
                />
            </svg>
        </span>
    );
}

/** How far to move the board back, in parts of its own size. */
const share = (units: number, size: number) =>
    `${-Math.round((1e5 * units) / size) / 1e3}%`;

/** Decoration on a card, in the box that `className` gives it: the drawing of a role or an event, which fills the box. It is plain card while the sheet loads and when it fails. */
export function CardDrawing({
    name,
    map: { cards },
    className,
}: {
    name: Role | EventCard;
    map: Pick<WorldMap, 'cards'>;
    className?: string;
}) {
    const cell = CELLS.indexOf(name);
    // A low box cuts off more under a face than over it. A scene has its middle a little over that of the drawing.
    const height = isEventCard(name) ? '45%' : '22%';

    return (
        <span
            aria-hidden
            data-picture={name}
            className={cn(
                '[container-type:size] relative block overflow-hidden bg-card-stock',
                PICTURE_ONLY,
                className,
            )}
        >
            <span
                className="absolute left-1/2 aspect-3/2 w-[max(100cqw,150cqh)] overflow-hidden"
                style={{ top: height, translate: `-50% -${height}` }}
            >
                <picture>
                    <source type="image/avif" srcSet={cards.avif} />
                    <img
                        // Before the address, or the browser starts to load at once. Lazy, or a hidden one would be loaded too.
                        loading="lazy"
                        src={cards.webp}
                        alt=""
                        draggable={false}
                        className="absolute max-w-none"
                        style={{
                            width: `${CELL * COLUMNS}%`,
                            left: `${-CELL * (cell % COLUMNS) - 1}%`,
                            top: `${-CELL * Math.floor(cell / COLUMNS) - 1}%`,
                        }}
                    />
                </picture>
            </span>
        </span>
    );
}
