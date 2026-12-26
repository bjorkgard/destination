import { Check } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type {
    CSSProperties,
    ElementType,
    FocusEvent,
    HTMLAttributes,
    KeyboardEvent,
    MouseEventHandler,
    PointerEvent,
    ReactNode,
    Ref,
} from 'react';
import { t, tc } from '@/lib/i18n';
import { lift, RAISED, settle, turn } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { DOWN_TIME } from './lamp';
import { cardLook, noteLines } from './states';

type RootProps = Omit<
    HTMLAttributes<HTMLElement>,
    'aria-label' | 'children' | 'color' | 'onClick' | 'role'
> & { ref?: Ref<HTMLElement> };

type FaceUp = {
    isFaceDown?: false;
    /** What a screen reader calls the card. */
    name: string;
    /** The number or symbol that the card is known by. Printed in key, never on its colour, where the shade would hide it. */
    symbol: ReactNode;
    /** Shown beside the symbol. */
    color?: string;
    /** The picture. Without it the card shows a flat shape. */
    face?: ReactNode;
    /** How many of this card there are. */
    count?: number;
    /** A short warning on the card, such as what it costs to take. At most two lines. */
    note?: string;
    back?: never;
    'aria-label'?: never;
};

/** Holds nothing about its front, neither on the page nor for a screen reader. */
type FaceDown = {
    isFaceDown: true;
    /** The game's card back. Without it the card shows a flat shape. */
    back?: ReactNode;
    name?: never;
    symbol?: never;
    color?: never;
    face?: never;
    count?: never;
    note?: never;
};

/** In a hand or a pile. Always a button, so that the focus stays on it. */
type InPlay =
    | {
          isPlayable: true;
          reason?: never;
          onClick: MouseEventHandler<HTMLElement>;
      }
    | {
          isPlayable: false;
          /** Why it cannot be picked now, also while a move is being sent. */
          reason: string;
          /** Ignored. */
          onClick?: MouseEventHandler<HTMLElement>;
      };

type OnlyShown = { isPlayable?: undefined; reason?: never; onClick?: never };

export type PlayingCardProps = RootProps & {
    isSelected?: boolean;
    /** The lamp is down on something else. */
    isShaded?: boolean;
    /** The narrow form for a row on a phone. It grows with its note. */
    isCompact?: boolean;
} & (
        | (FaceUp & (InPlay | OnlyShown))
        | (FaceDown &
              (
                  | (InPlay & {
                        /** What a press does, as the card itself has no name. */
                        'aria-label': string;
                    })
                  | (OnlyShown & { 'aria-label'?: string })
              ))
    );

const RESTING = '0 0';

function sizeClass(isCompact: boolean): string {
    return cn(
        'relative inline-grid aspect-5/7 flex-none',
        isCompact ? 'min-w-11' : 'w-24',
    );
}

/**
 * A card, face up or face down. Leave out `isPlayable` for a card that is only shown.
 * It turns over by itself when `isFaceDown` changes on the same card.
 *
 * @example
 * <PlayingCard name="Taxi" symbol="T" count={2} isPlayable onClick={pick} />
 * <PlayingCard name="Taxi" symbol="T" isPlayable={false} reason="Not your turn" />
 */
export function PlayingCard({
    isFaceDown = false,
    name,
    symbol,
    color,
    face,
    count,
    note,
    back,
    isPlayable,
    reason,
    isSelected = false,
    isShaded = false,
    isCompact = false,
    'aria-label': label,
    className,
    onClick,
    onPointerEnter,
    onPointerLeave,
    onFocus,
    onKeyDown,
    onBlur,
    ...props
}: PlayingCardProps) {
    const [isHovered, setIsHovered] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const isButton = isPlayable !== undefined;
    const Root = (isButton ? 'button' : 'div') as ElementType;
    const look = cardLook({
        isPlayable,
        isSelected,
        isShaded,
        isHeld: isHovered || isFocused,
    });
    const lifted = useLift(look.isRaised);
    const side = isFaceDown ? (
        <Picture>{back}</Picture>
    ) : (
        <Front
            symbol={symbol}
            color={color}
            face={face}
            count={count}
            note={note}
            isCompact={isCompact}
        />
    );
    const { entering, leaving, leavingSide } = useTurn(isFaceDown, side);
    const sideClass = cn(
        'relative col-start-1 row-start-1 grid rounded-card border-2 border-transparent bg-card-stock text-key backface-hidden',
        look.hasPlayableLine &&
            'border-enamel forced-colors:border-[Highlight]',
    );

    return (
        <Root
            {...(isButton
                ? {
                      type: 'button',
                      'aria-disabled': !look.takesPress || undefined,
                      onClick: look.takesPress ? onClick : undefined,
                  }
                : { role: 'img' })}
            aria-label={[
                isFaceDown ? (label ?? t('Face-down card')) : name,
                !isFaceDown &&
                    count !== undefined &&
                    tc(':count card|:count cards', count),
                !isFaceDown && note,
                look.isMarked && t('Selected'),
                look.hasPlayableLine && t('Can be played'),
                reason,
            ]
                .filter(Boolean)
                .join('. ')}
            onPointerEnter={(event: PointerEvent<HTMLElement>) => {
                // A finger lifts nothing before the tap.
                setIsHovered(event.pointerType !== 'touch');
                onPointerEnter?.(event);
            }}
            onPointerLeave={(event: PointerEvent<HTMLElement>) => {
                setIsHovered(false);
                onPointerLeave?.(event);
            }}
            onFocus={(event: FocusEvent<HTMLElement>) => {
                setIsFocused(event.currentTarget.matches(':focus-visible'));
                onFocus?.(event);
            }}
            onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
                // The first key after a click makes the focus visible.
                setIsFocused(true);
                onKeyDown?.(event);
            }}
            onBlur={(event: FocusEvent<HTMLElement>) => {
                setIsFocused(false);
                onBlur?.(event);
            }}
            className={cn(
                sizeClass(isCompact),
                'group/card isolate outline-none focus-visible:z-20',
                isButton && 'touch-manipulation',
                isButton &&
                    (look.takesPress ? 'cursor-pointer' : 'cursor-not-allowed'),
                look.isRaised && 'z-10',
                className,
            )}
            {...props}
        >
            {/* Only this rises. The root stays, so that the card does not slip away from the pointer. */}
            <span
                ref={lifted}
                className={cn(
                    'relative grid grid-cols-1 rounded-card',
                    // One shadow for each height, faded into each other.
                    'before:pointer-events-none before:absolute before:inset-0 before:rounded-card before:shadow-rest before:transition-opacity before:duration-(--time-lift)',
                    'after:pointer-events-none after:absolute after:inset-0 after:rounded-card after:shadow-raised after:transition-opacity after:duration-(--time-lift)',
                    look.isRaised ? 'before:opacity-0' : 'after:opacity-0',
                )}
                style={{ translate: look.isRaised ? RAISED : RESTING }}
            >
                <span ref={entering} data-side="" className={sideClass}>
                    {side}
                </span>
                {leavingSide !== null && (
                    <span ref={leaving} aria-hidden className={sideClass}>
                        {leavingSide}
                    </span>
                )}
                {look.isMarked && (
                    <span className="absolute end-0.5 top-0.5 grid size-5 place-items-center rounded-full border border-white bg-enamel text-white">
                        <Check
                            aria-hidden
                            strokeWidth={3}
                            className="size-3.5"
                        />
                    </span>
                )}
                <span
                    data-shade=""
                    className={cn(
                        'pointer-events-none absolute inset-0 rounded-card bg-shade-down transition-opacity duration-(--shade-time) ease-in-out',
                        !look.isShaded && 'opacity-0',
                    )}
                    style={
                        {
                            '--shade-time': look.isShaded
                                ? `${DOWN_TIME}ms`
                                : 'var(--time-light)',
                        } as CSSProperties
                    }
                />
                {/* Outside everything else, also the shadows. */}
                <span className="pointer-events-none absolute inset-0 rounded-card group-focus-visible/card:focus-table" />
            </span>
        </Root>
    );
}

/** A place where a card can lie: empty, with a line that says what goes there, or waiting for a card that loads. */
export function CardPlace({
    isLoading = false,
    isCompact = false,
    className,
    children,
    ...props
}: Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
    isCompact?: boolean;
} & (
        | { isLoading: true; children?: never }
        | { isLoading?: false; children?: ReactNode }
    )) {
    return (
        <div
            aria-hidden={isLoading || undefined}
            className={cn(
                sizeClass(isCompact),
                'place-items-center rounded-card text-center text-small',
                isLoading
                    ? 'bg-card-stock'
                    : 'border border-dashed border-current p-1',
                className,
            )}
            {...props}
        >
            {children}
        </div>
    );
}

/** Rises when it is raised and lands when it is let go. */
function useLift(isRaised: boolean) {
    const element = useRef<HTMLSpanElement>(null);
    const wasRaised = useRef(isRaised);

    useLayoutEffect(() => {
        if (wasRaised.current === isRaised) {
            return;
        }

        wasRaised.current = isRaised;

        if (isRaised) {
            lift(element.current!, { translate: RESTING });
        } else {
            settle(element.current!, { translate: RAISED });
        }
    }, [isRaised]);

    return element;
}

/** Keeps the side that leaves only while the card turns over. */
function useTurn(isFaceDown: boolean, side: ReactNode) {
    const entering = useRef<HTMLSpanElement>(null);
    const leaving = useRef<HTMLSpanElement>(null);
    const last = useRef({ isFaceDown, side });
    const [leavingSide, setLeavingSide] = useState<ReactNode>(null);

    useLayoutEffect(() => {
        const before = last.current;

        last.current = { isFaceDown, side };

        if (before.isFaceDown !== isFaceDown) {
            setLeavingSide(before.side);
        }
    }, [isFaceDown, side]);

    useLayoutEffect(() => {
        if (leavingSide === null) {
            return;
        }

        const animation = turn(entering.current!, leaving.current!);

        animation.onfinish = () => setLeavingSide(null);

        return () => {
            animation.onfinish = null;
        };
    }, [leavingSide]);

    return { entering, leaving, leavingSide };
}

function Front({
    symbol,
    color,
    face,
    count,
    note,
    isCompact,
}: Pick<FaceUp, 'color' | 'face' | 'count' | 'note'> & {
    symbol: ReactNode;
    isCompact: boolean;
}) {
    // Text stands on bare card stock, never on the picture.
    const plate = 'rounded-piece bg-card-stock';
    const mark = (
        <span
            className={cn(
                plate,
                'flex max-w-full flex-wrap items-center gap-0.5 px-0.5 text-heading leading-none',
            )}
        >
            <span>{symbol}</span>
            {color !== undefined && (
                <span
                    className="size-3 rounded-full border border-key"
                    style={{ backgroundColor: color }}
                />
            )}
        </span>
    );

    return (
        <>
            <Picture>{face}</Picture>
            <span
                className={cn(
                    'relative flex flex-col',
                    !isCompact && 'gap-1 p-0.5',
                    // A narrow card with a count lies in a hand, where the next card covers all but its left side.
                    isCompact && count === undefined
                        ? 'items-center'
                        : 'items-start',
                )}
            >
                {/* As high as the check mark in the other corner, so that nothing moves when the card is picked. */}
                <span
                    className={cn(
                        'flex min-h-5 max-w-full items-center gap-1 self-start',
                        !isCompact && [plate, 'p-0.5'],
                    )}
                >
                    {count !== undefined && (
                        <span className="grid h-5 min-w-5 place-items-center rounded-full border border-key bg-enamel-white px-0.5 text-count tabular-nums">
                            {count}
                        </span>
                    )}
                    {!isCompact && mark}
                </span>
                {isCompact && mark}
                {note !== undefined && (
                    <span
                        className={cn(
                            plate,
                            'flex max-w-full flex-col px-0.5 text-small leading-tight wrap-anywhere',
                            isCompact && 'px-0 text-xs/tight',
                        )}
                    >
                        {noteLines(note).map((line) => (
                            <span key={line}>{line}</span>
                        ))}
                    </span>
                )}
            </span>
        </>
    );
}

/** Fills the card inside its edge, where the playable line runs on bare card stock. */
function Picture({ children }: { children: ReactNode }) {
    return (
        <span
            className={cn(
                'absolute inset-0.5 grid overflow-hidden rounded-card *:size-full',
                (children === undefined || children === null) && 'bg-key/10',
            )}
        >
            {children}
        </span>
    );
}
