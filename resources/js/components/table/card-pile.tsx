import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** So many edges show for so many cards, one for each four, and no more. */
const MOST_EDGES = 14;
const MOST_CARDS = 56;

/** From one edge to the next, in pixels: room for the light card and the line under it, also on a screen with one dot to a pixel. */
export const EDGE_STEP = 2;

/** What is printed round a place on a board: a line with two of its corners cut. */
export const PLACE_FRAME =
    'rounded-ss-[0.5em] rounded-ee-[0.5em] border [corner-shape:bevel]';

/** How used cards lie, in degrees, from the top one and down. */
const TURNS = [-2.6, 1.4, -1, 2.2];

/** The most that one of them is turned: a page leaves room round its used cards for this. */
export const MOST_TURN = Math.max(...TURNS.map(Math.abs));

type CardPileProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
    /** What is printed on its place. */
    label: string;
    /** Where that and the number stand. Beside a card that says both itself, a screen reader leaves them out. */
    labelPlace?: 'over' | 'beside' | 'none';
    count: number;
    /** From how many cards the pile is as thick as it gets. */
    fullCount?: number;
    /** They lie slightly turned. */
    isUsed?: boolean;
    /** How many edges have room in the place. Each then stands for more cards. */
    mostEdges?: number;
    /** The top card, which gives the pile its size. Not drawn when there is none. */
    children: ReactNode;
};

/**
 * Cards on top of each other in their printed place, thicker with more of them. The place has its size from the page. All of
 * it is text and spans, so that a button can hold it.
 *
 * @example
 * <CardPile label="Player cards" count={38} className="h-40 w-32">
 *     <PlayingCard isFaceDown back={<Back />} />
 * </CardPile>
 */
export function CardPile({
    label,
    labelPlace = 'over',
    count,
    fullCount = MOST_CARDS,
    isUsed = false,
    mostEdges = MOST_EDGES,
    className,
    children,
    ...props
}: CardPileProps) {
    const most = Math.min(mostEdges, MOST_EDGES);
    const edges = Math.min(most, Math.ceil((count * most) / fullCount));
    const fall = EDGE_STEP * edges;
    const isBeside = labelPlace === 'beside';
    const turned = (index: number): CSSProperties => ({
        rotate: isUsed ? `${TURNS[index % TURNS.length]}deg` : undefined,
    });

    return (
        <span
            className={cn(
                PLACE_FRAME,
                'grid border-current',
                labelPlace === 'over' && 'grid-rows-[auto_minmax(0,1fr)]',
                isBeside && 'grid-cols-[auto_minmax(0,1fr)]',
                className,
            )}
            {...props}
        >
            {labelPlace !== 'none' && (
                <span
                    aria-hidden={isBeside || undefined}
                    className={cn(
                        'flex leading-tight font-semibold whitespace-nowrap',
                        isBeside
                            ? 'order-last flex-col items-center gap-[0.2em] self-center'
                            : 'items-baseline justify-between gap-1 px-[0.5em] pt-[0.1em]',
                    )}
                >
                    <span>{label}</span>
                    <span
                        className={cn(
                            'font-bold tabular-nums',
                            // In this order, because cn() drops a line height before a text size.
                            isBeside
                                ? 'text-[1.5em]'
                                : 'text-[1.16em] leading-none',
                        )}
                    >
                        {count}
                    </span>
                </span>
            )}
            {count > 0 && (
                <span
                    className={cn(
                        'relative grid',
                        // The top card stays where it is while the pile gets thinner.
                        labelPlace === 'over'
                            ? 'place-self-center'
                            : 'place-self-start',
                    )}
                    style={{ marginRight: fall, marginBottom: fall }}
                >
                    <span
                        className="absolute inset-0 rounded-card shadow-raised"
                        style={{ right: -fall, bottom: -fall }}
                    />
                    {Array.from({ length: edges }, (_, index) => {
                        const down = EDGE_STEP * (edges - index);

                        return (
                            <span
                                key={index}
                                data-edge=""
                                // Whole pixels and no transform, so that no line falls between two of them.
                                className="absolute rounded-card border-[0.5px] border-key/70 bg-card-stock"
                                style={{
                                    inset: `${down}px ${-down}px ${-down}px ${down}px`,
                                    ...turned(edges - index),
                                }}
                            />
                        );
                    })}
                    <span
                        // The line of the top card, over its light rim.
                        className="relative grid after:pointer-events-none after:absolute after:inset-0 after:rounded-card after:border-[0.5px] after:border-key/70"
                        style={turned(0)}
                    >
                        {children}
                    </span>
                </span>
            )}
        </span>
    );
}
