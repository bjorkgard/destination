import { useLayoutEffect, useRef } from 'react';
import type {
    ElementType,
    HTMLAttributes,
    MouseEventHandler,
    ReactNode,
    Ref,
} from 'react';
import { t } from '@/lib/i18n';
import { RAISED, settle } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { MARK, SHADE_FADE, shadeTime } from './marks';

/** Provisional, until a real page uses it. */
export type TokenProps = Omit<
    HTMLAttributes<HTMLElement>,
    'aria-label' | 'children' | 'onClick' | 'role'
> & {
    ref?: Ref<HTMLElement>;
    /** What a screen reader calls the token. */
    name: string;
    /** A number or an icon. */
    symbol: ReactNode;
    /** The lamp is down on something else. */
    isShaded?: boolean;
} & (
        | {
              isSpent?: false;
              isSelected?: boolean;
              /** Brass, for something the player has earned. */
              isEarned?: boolean;
              /** Makes it a button. Leave it out for a token that is only shown. */
              onClick?: MouseEventHandler<HTMLElement>;
          }
        | {
              /** Only its outline is left. */
              isSpent: true;
              isSelected?: never;
              isEarned?: never;
              onClick?: never;
          }
    );

const MATERIALS = {
    // White enamel has its line just inside the edge.
    enamel: 'border-enamel-white bg-enamel-white from-key/15 text-key shadow-rest inset-ring-1 inset-ring-key',
    brass: 'border-key bg-brass from-white/50 text-key shadow-rest',
    // In the colour of the text around it, as nothing lies there.
    spent: 'border-current forced-colors:border-dashed',
};

/** Under the whole shade-down the symbol on brass has a contrast of 2.58, and a mark needs 3. DesignTokensTest reads this line. */
const EARNED_SHADE = 'opacity-85';

/**
 * A round token. It lands by itself when the same token becomes enamel or brass: earned, no longer earned, or back from
 * spent. Not when it is spent, and not when it first shows.
 *
 * @example
 * <Token name="Bonus" symbol="+2" isSelected={isPicked} onClick={pick} />
 * <Token name="Longest trip" symbol="10" isEarned />
 */
export function Token({
    name,
    symbol,
    isSelected = false,
    isEarned = false,
    isSpent = false,
    isShaded = false,
    className,
    onClick,
    ...props
}: TokenProps) {
    const isButton = onClick !== undefined;
    const Root = (isButton ? 'button' : 'span') as ElementType;
    const unspent = isEarned ? 'brass' : 'enamel';
    const material = isSpent ? 'spent' : unspent;
    const landed = useLanding(material);
    // The choice is never shaded.
    const hasShade = isShaded && !isSelected;

    return (
        <Root
            {...(isButton ? { type: 'button', onClick } : { role: 'img' })}
            aria-label={[
                name,
                isSelected && t('Selected'),
                isEarned && t('Earned'),
                isSpent && t('Spent'),
            ]
                .filter(Boolean)
                .join('. ')}
            className={cn(
                'group/token relative inline-grid size-8 flex-none rounded-full text-label outline-none',
                // A finger gets 44 px, however small the token is.
                isButton &&
                    'cursor-pointer touch-manipulation before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-1/2',
                className,
            )}
            {...props}
        >
            <span
                ref={landed}
                className={cn(
                    'relative grid place-items-center rounded-full border-2 bg-linear-to-b to-transparent to-25% tabular-nums',
                    MATERIALS[material],
                    isSelected && MARK,
                )}
            >
                {symbol}
                {!isSpent && (
                    <span
                        className={cn(
                            'pointer-events-none absolute -inset-0.5 rounded-full bg-shade-down',
                            SHADE_FADE,
                            isEarned && EARNED_SHADE,
                            !hasShade && 'opacity-0',
                        )}
                        style={shadeTime(hasShade)}
                    />
                )}
            </span>
            {/* Outside the mark, so that both show at once. */}
            <span
                className={cn(
                    'pointer-events-none absolute inset-0 rounded-full group-focus-visible/token:focus-table',
                    isSelected && '-inset-1',
                )}
            />
        </Root>
    );
}

function useLanding(material: keyof typeof MATERIALS) {
    const element = useRef<HTMLSpanElement>(null);
    const last = useRef(material);

    useLayoutEffect(() => {
        if (last.current === material) {
            return;
        }

        last.current = material;

        if (material !== 'spent') {
            settle(element.current!, { translate: RAISED });
        }
    }, [material]);

    return element;
}
