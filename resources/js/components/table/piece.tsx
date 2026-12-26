import { useId, useLayoutEffect, useRef } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { PlayerMarker, playerColor } from '@/components/game/badges';
import { t } from '@/lib/i18n';
import { RAISED, settle } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { MARK, SHADE_FADE, shadeTime } from './marks';

/** Provisional, until a real page uses it. */
export type PieceProps = Omit<ComponentProps<'svg'>, 'children' | 'role'> & {
    /** From 0. Gives the colour, and the pattern or the shape. */
    seat: number;
    /** The round marker with the shape of the seat, instead of a piece with its pattern. */
    isMarker?: boolean;
    /** Drops onto the table, once. */
    isJustPlaced?: boolean;
    /** The lamp is down on something else. */
    isShaded?: boolean;
} & (
        | { isLastMove?: false }
        | { isLastMove: boolean; 'aria-label': string }
        // Decoration: a text beside it says that it is the last move.
        | { isLastMove: boolean; 'aria-hidden': true; 'aria-label'?: never }
    );

/** One tile of the pattern of each seat, in pixels, so that a longer piece gets more of it and not a larger one. The others are not tiled. */
const TILES: Record<number, { size: number; turn?: number; print: ReactNode }> =
    {
        1: { size: 5, turn: 45, print: <rect width={2} height={5} /> },
        2: { size: 5, print: <circle cx={2.5} cy={2.5} r={1.25} /> },
        4: { size: 7.5, print: <path d="M0 0H3.75V7.5H7.5V3.75H0Z" /> },
    };

/** The seat with one wide band across its pieces. */
const BAND_SEAT = 3;

/** The outline lies inside the edge. */
const OUTLINE = 1.25;

const INSIDE = {
    x: OUTLINE / 2,
    y: OUTLINE / 2,
    rx: 4 - OUTLINE / 2,
    style: {
        width: `calc(100% - ${OUTLINE}px)`,
        height: `calc(100% - ${OUTLINE}px)`,
    },
};

/**
 * A piece of painted wood that belongs to a player. Give it its length with a class. Its owner is told by the text
 * beside it; without such a text, give it an aria-label. The last move needs the name, or aria-hidden when that text
 * says it too.
 *
 * @example
 * <Piece seat={2} isJustPlaced isLastMove aria-label="Anna" className="w-10" />
 * <Piece seat={2} isMarker aria-label="Anna" />
 */
export function Piece({
    seat,
    isMarker = false,
    isJustPlaced = false,
    isLastMove = false,
    isShaded = false,
    'aria-label': label,
    className,
    ...props
}: PieceProps) {
    const dropped = useRef<SVGGElement>(null);

    useLayoutEffect(() => {
        if (isJustPlaced) {
            settle(dropped.current!, { translate: RAISED });
        }
    }, [isJustPlaced]);

    return (
        <svg
            {...(label === undefined
                ? { 'aria-hidden': true }
                : {
                      role: 'img',
                      'aria-label': isLastMove
                          ? `${label}. ${t('Last move')}`
                          : label,
                  })}
            className={cn(
                'inline-block flex-none overflow-visible shadow-raised',
                isMarker ? 'size-8 rounded-full' : 'h-2.5 w-6 rounded-piece',
                isLastMove && MARK,
                className,
            )}
            {...props}
        >
            <g ref={dropped}>
                {isMarker ? (
                    <PlayerMarker seat={seat} className="text-key" />
                ) : (
                    <Painted seat={seat} />
                )}
                <rect
                    width="100%"
                    height="100%"
                    rx={isMarker ? '50%' : 4}
                    className={cn(
                        'pointer-events-none fill-shade-down',
                        SHADE_FADE,
                        !isShaded && 'opacity-0',
                    )}
                    style={shadeTime(isShaded)}
                />
            </g>
        </svg>
    );
}

/** The paint of a piece, plain where something else names the owner. It fills the SVG around it, and is measured in the pixels of that. */
export function Painted({
    seat,
    isPlain = false,
}: {
    seat: number;
    isPlain?: boolean;
}) {
    const id = useId();
    const lightId = `${id}-light`;
    const tile = isPlain ? undefined : TILES[seat];

    return (
        <>
            <rect {...INSIDE} fill={playerColor(seat)} />
            {tile && (
                <>
                    <pattern
                        id={id}
                        width={tile.size}
                        height={tile.size}
                        x={OUTLINE}
                        y={OUTLINE}
                        patternUnits="userSpaceOnUse"
                        patternTransform={tile.turn && `rotate(${tile.turn})`}
                        className="fill-key"
                    >
                        {tile.print}
                    </pattern>
                    <rect {...INSIDE} fill={`url(#${id})`} />
                </>
            )}
            {seat === BAND_SEAT && !isPlain && (
                <rect x="30%" width="40%" height="100%" className="fill-key" />
            )}
            <linearGradient id={lightId} x2={0} y2={1}>
                <stop stopColor="white" stopOpacity={0.6} />
                <stop offset={0.35} stopColor="white" stopOpacity={0} />
                <stop
                    offset={0.55}
                    stopColor="var(--color-key)"
                    stopOpacity={0}
                />
                <stop
                    offset={1}
                    stopColor="var(--color-key)"
                    stopOpacity={0.45}
                />
            </linearGradient>
            <rect {...INSIDE} fill={`url(#${lightId})`} />
            <rect
                {...INSIDE}
                strokeWidth={OUTLINE}
                className="fill-none stroke-key"
            />
        </>
    );
}
