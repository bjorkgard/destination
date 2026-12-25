import { useLayoutEffect, useRef, useState } from 'react';
import { focusRing } from '@/components/game/controls';
import { MARK } from '@/components/table/marks';
import { CardPlace, PlayingCard } from '@/components/table/playing-card';
import { cardPrint } from '@/games/destination-goteborg/components/game/card-art';
import {
    NARROW_FAN,
    WIDE_FAN,
    fan,
} from '@/games/destination-goteborg/lib/fan';
import { groupHand } from '@/lib/game';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types/game';

/** The width of a count and a number beside each other, in pixels. */
const COUNT_AND_NUMBER = 72;

/**
 * A fan of the types you hold, always in the same order. It lies on felt, whose lower edge cuts off the cards where it is
 * wide. The cards close up where there is little room, and then scroll sideways.
 */
export function Hand({
    cards,
    drawn,
    isWide,
    headingId,
    className,
}: {
    cards: VehicleType[];
    /** The cards drawn since the move before. */
    drawn: VehicleType[];
    isWide: boolean;
    /** The heading over the hand, which then names it. Without one the list has its own name. */
    headingId?: string;
    className?: string;
}) {
    const list = useRef<HTMLUListElement>(null);
    const [width, setWidth] = useState(0);
    const held = groupHand(cards).filter(({ count }) => count > 0);
    const shape = isWide ? WIDE_FAN : NARROW_FAN;
    const { step, cards: places } = fan(held.length, width, shape);
    const isScrolling = (held.length - 1) * step + shape.card > width;
    const takesFocus = isScrolling && width > 0;

    useLayoutEffect(() => {
        const observer = new ResizeObserver(([{ contentRect }]) =>
            setWidth(contentRect.width),
        );

        observer.observe(list.current!);

        return () => observer.disconnect();
    }, []);

    return (
        <ul
            ref={list}
            aria-label={
                headingId === undefined
                    ? t('Your cards (:count)', { count: cards.length })
                    : undefined
            }
            // A place that takes the focus needs a name.
            aria-labelledby={takesFocus ? headingId : undefined}
            // Nothing in it takes the focus, so the arrow keys need it here.
            tabIndex={takesFocus ? 0 : undefined}
            className={cn(
                'flex justify-center-safe overflow-x-auto overflow-y-hidden px-4',
                isWide ? 'h-35 pt-2' : 'h-25 pt-1.5',
                focusRing,
                'focus-visible:ring-white focus-visible:ring-inset',
                className,
            )}
        >
            {held.length === 0 && (
                <CardPlace
                    role="listitem"
                    isCompact
                    style={{ width: shape.card }}
                >
                    {t('No cards')}
                </CardPlace>
            )}
            {held.map(({ type, count }, index) => (
                <li
                    key={type}
                    className="flex-none"
                    style={{
                        width: shape.card,
                        marginInlineStart: index === 0 ? 0 : step - shape.card,
                    }}
                >
                    <PlayingCard
                        {...cardPrint(type)}
                        data-card={type}
                        count={count}
                        // The number goes under the count where both do not fit beside each other.
                        isCompact={step < COUNT_AND_NUMBER}
                        className={cn(
                            'w-full',
                            drawn.includes(type) && [
                                'rounded-card outline-solid',
                                MARK,
                            ],
                        )}
                        style={{
                            rotate: `${places[index].turn}deg`,
                            translate: `0 ${places[index].drop}px`,
                        }}
                    />
                </li>
            ))}
        </ul>
    );
}
