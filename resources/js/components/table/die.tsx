import { useLayoutEffect, useRef, useState } from 'react';
import type {
    ComponentProps,
    ElementType,
    HTMLAttributes,
    MouseEventHandler,
    Ref,
} from 'react';
import { flushSync } from 'react-dom';
import { t } from '@/lib/i18n';
import { roll, settle } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { isNewRoll } from './die-roll';
import type { DieValue, Roll } from './die-roll';

/** Provisional until a real page uses it. */
export type DieProps = Roll &
    Omit<
        HTMLAttributes<HTMLElement>,
        'aria-label' | 'children' | 'onClick' | 'role'
    > & {
        ref?: Ref<HTMLElement>;
    } & (
        | {
              /** Makes the die a button. The caller asks for the number; the die never makes it. */
              onClick: MouseEventHandler<HTMLElement>;
              /** Cannot be rolled now. Keeps its focus. The reason stands in text beside it. */
              isDisabled?: boolean;
          }
        | { onClick?: MouseEventHandler<HTMLElement>; isDisabled?: never }
    );

/** How far the die rises. Less than the 18 px of a card or a piece. */
const RAISED = '0 -12px';

/** Where each side sits on the cube, in degrees around x and y. Opposite sides make seven. */
const SIDES: Record<DieValue, [x: number, y: number]> = {
    1: [0, 0],
    2: [90, 0],
    3: [0, 90],
    4: [0, -90],
    5: [-90, 0],
    6: [0, 180],
};

const VALUES = [1, 2, 3, 4, 5, 6] as const;

/** The pips of each side, as x and y on a side that is 56 wide. */
const PIPS: Record<DieValue, [x: number, y: number][]> = {
    1: [[28, 28]],
    2: [
        [41, 15],
        [15, 41],
    ],
    3: [
        [41, 15],
        [28, 28],
        [15, 41],
    ],
    4: [
        [15, 15],
        [41, 15],
        [15, 41],
        [41, 41],
    ],
    5: [
        [15, 15],
        [41, 15],
        [28, 28],
        [15, 41],
        [41, 41],
    ],
    6: [
        [15, 14],
        [41, 14],
        [15, 28],
        [41, 28],
        [15, 42],
        [41, 42],
    ],
};

/** A side in its place on the cube, half a die from the middle. */
function placed(value: DieValue): string {
    const [x, y] = SIDES[value];

    return `rotateY(${y}deg) rotateX(${x}deg) translateZ(1.75rem)`;
}

/** The cube turned so that a side faces the player, after so many whole turns more. */
function facing(value: DieValue, turns = 0): string {
    const [x, y] = SIDES[value];

    return `translateZ(-1.75rem) rotateX(${turns * 360 - x}deg) rotateY(${turns * 360 - y}deg)`;
}

/**
 * A die that rolls to the number it is given. It keeps its last side until a new number arrives. Provisional until a
 * real page uses it.
 *
 * Leave out onClick for a die that is only shown. A die that the player rolls keeps onClick all the time, and takes
 * isDisabled while it cannot be rolled: without onClick it is no longer a button, and loses the focus.
 *
 * @example
 * <Die value={4} rollId="turn-12" />
 * <Die value={value} rollId={rolls} onClick={askForRoll} isDisabled={hasRolled} />
 */
export function Die({
    value,
    rollId,
    className,
    onClick,
    isDisabled = false,
    ...props
}: DieProps) {
    // What it showed before: undefined until it has rolled here, and null when it had no number yet.
    const [shown, setShown] = useState<Roll & { before?: DieValue | null }>({
        value,
        rollId,
    });
    const [isRolling, setIsRolling] = useState(false);
    // The last roll that started. Its animation is null when it has landed.
    const latest = useRef<{ roll: Roll; animation: Animation | null }>(null);
    const cube = useRef<HTMLSpanElement>(null);
    const lifted = useRef<HTMLSpanElement>(null);
    const Root = (onClick ? 'button' : 'div') as ElementType;
    const takesPress = onClick !== undefined && !isDisabled;

    if (isNewRoll(shown, { value, rollId })) {
        setShown({ value, rollId, before: shown.value });
    }

    useLayoutEffect(() => {
        const old =
            latest.current?.roll === shown
                ? latest.current.animation
                : undefined;

        if (
            shown.before === undefined ||
            shown.value === null ||
            old === null
        ) {
            return;
        }

        const rolling = roll(
            cube.current!,
            facing(shown.before ?? 1, 2),
            facing(shown.value),
        );

        latest.current = { roll: shown, animation: rolling };
        setIsRolling(rolling !== null);

        if (rolling === null) {
            return;
        }

        // The same roll on another element, as onClick came or went. It goes on from where it was.
        if (old?.startTime) {
            rolling.startTime = old.startTime;
        }

        rolling.onfinish = () => {
            latest.current!.animation = null;
            // In this frame, or the cube shows its first side when the turn is gone.
            flushSync(() => setIsRolling(false));
            settle(lifted.current!, { translate: RAISED });
        };

        return () => {
            rolling.onfinish = null;
        };
    }, [shown, Root]);

    return (
        <Root
            {...(onClick
                ? {
                      type: 'button',
                      'aria-disabled': isDisabled || undefined,
                      onClick: takesPress ? onClick : undefined,
                  }
                : { role: 'img' })}
            aria-label={[
                onClick && t('Roll the die'),
                shown.value === null
                    ? t('The die is not rolled')
                    : t('The die shows :number', { number: shown.value }),
            ]
                .filter(Boolean)
                .join('. ')}
            className={cn(
                'group/die relative isolate inline-grid size-14 flex-none rounded-die outline-none',
                onClick && 'touch-manipulation',
                onClick &&
                    (takesPress ? 'cursor-pointer' : 'cursor-not-allowed'),
                className,
            )}
            {...props}
        >
            {/* Only this rises. The root stays, so that the die does not slip away from the pointer. */}
            <span
                ref={lifted}
                className={cn(
                    'relative grid rounded-die transition-[translate] duration-(--time-lift) ease-out perspective-[600px]',
                    // One shadow for each height, faded into each other.
                    'before:pointer-events-none before:absolute before:inset-0 before:rounded-die before:shadow-raised before:transition-opacity before:duration-(--time-lift)',
                    'after:pointer-events-none after:absolute after:inset-0 after:-z-1 after:rounded-die after:opacity-0 after:shadow-held after:transition-opacity after:duration-(--time-lift)',
                    takesPress &&
                        'group-hover/die:-translate-y-3 group-focus-visible/die:-translate-y-3 group-hover/die:before:opacity-0 group-focus-visible/die:before:opacity-0 group-hover/die:after:opacity-100 group-focus-visible/die:after:opacity-100',
                    isRolling &&
                        '-translate-y-3 before:opacity-0 after:opacity-100',
                )}
            >
                {/* A cube only while it rolls. At rest it is one flat side, so that no browser can show a wrong number. */}
                <span ref={cube} className="relative transform-3d">
                    {isRolling ? (
                        VALUES.map((side) => (
                            <Side
                                key={side}
                                value={side}
                                // A smaller cube inside, seen where round corners meet.
                                className="backface-hidden transform-3d before:absolute before:inset-0.5 before:transform-[translateZ(-3px)] before:bg-ivory before:backface-hidden"
                                style={{ transform: placed(side) }}
                            />
                        ))
                    ) : (
                        <Side value={shown.value} />
                    )}
                </span>
                {/* Outside everything else, also the shadows. */}
                <span className="pointer-events-none absolute inset-0 rounded-die group-focus-visible/die:focus-table" />
            </span>
        </Root>
    );
}

/** One side, without pips before the first roll. */
function Side({
    value,
    className,
    ...props
}: ComponentProps<'span'> & { value: DieValue | null }) {
    return (
        // The transparent border is the edge in forced colours.
        <span
            aria-hidden
            className={cn(
                'absolute inset-0 rounded-die border border-transparent bg-ivory bg-linear-to-br from-white/50 to-key/10 bg-origin-border text-key',
                className,
            )}
            {...props}
        >
            {value !== null && (
                <svg viewBox="0 0 56 56" className="absolute -inset-px">
                    {PIPS[value].map(([cx, cy]) => (
                        <circle
                            key={`${cx} ${cy}`}
                            cx={cx}
                            cy={cy}
                            r={5}
                            fill="currentColor"
                        />
                    ))}
                </svg>
            )}
        </span>
    );
}
