import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { isMotionReduced } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types/game';
import { isSmallLayout } from '../../lib/table-layout';
import type { TableLayout } from '../../lib/table-layout';
import { bringIntoHand } from './use-card-flight';

/** The width of a count and a number beside each other, in pixels. */
const COUNT_AND_NUMBER = 72;

/**
 * A fan of the types you hold, always in the same order. The lower edge of the window cuts off the cards where they are
 * large. They close up where there is little room, and then scroll sideways. On a phone on its side they lie in two rows
 * of five places, and the first place is the one of the tickets.
 */
export function Hand({
    cards,
    drawn,
    paying,
    layout,
}: {
    cards: VehicleType[];
    /** The cards drawn since the move before. */
    drawn: VehicleType[];
    /** The types that pay for the picked route. The others lie in the shade. Null while nothing is picked. */
    paying: VehicleType[] | null;
    layout: TableLayout;
}) {
    const list = useRef<HTMLUListElement>(null);
    const [width, setWidth] = useState(0);
    const held = groupHand(cards).filter(({ count }) => count > 0);
    const isSide = layout === 'side';
    const isLarge = !isSmallLayout(layout);
    const shape = isLarge ? WIDE_FAN : NARROW_FAN;
    const { step, cards: places } = fan(held.length, width, shape);
    const isScrolling =
        !isSide && (held.length - 1) * step + shape.card > width;
    const firstPaying = held.find(({ type }) => paying?.includes(type))?.type;

    useLayoutEffect(() => {
        const observer = new ResizeObserver(([{ contentRect }]) =>
            setWidth(contentRect.width),
        );

        observer.observe(list.current!);

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const card = list.current!.querySelector<HTMLElement>(
            `[data-card="${firstPaying}"]`,
        );

        if (card !== null) {
            bringIntoHand(card, isMotionReduced() ? 'instant' : 'smooth');
        }
    }, [firstPaying]);

    return (
        <ul
            ref={list}
            data-lamp="hand"
            aria-label={t('Your cards (:count)', { count: cards.length })}
            // Nothing in it takes the focus, so the arrow keys need it here.
            tabIndex={isScrolling && width > 0 ? 0 : undefined}
            className={cn(
                'outline-none focus-visible:focus-table-inset',
                isSide
                    ? 'grid grid-cols-[repeat(5,44px)] gap-1.5 *:first:col-start-2'
                    : [
                          'flex [scrollbar-width:none] justify-center-safe overflow-x-auto overflow-y-hidden px-4',
                          isLarge ? 'h-35 pt-2' : 'h-25 pt-2.5',
                      ],
            )}
        >
            {held.length === 0 && (
                <li className="flex flex-none">
                    <CardPlace
                        isCompact
                        className={cn(
                            'text-xs',
                            isSide && 'aspect-square w-full',
                        )}
                        style={isSide ? undefined : { width: shape.card }}
                    >
                        {t('No cards')}
                    </CardPlace>
                </li>
            )}
            {held.map(({ type, count }, index) => (
                <li
                    key={type}
                    className="flex-none"
                    style={
                        isSide
                            ? undefined
                            : {
                                  width: shape.card,
                                  marginInlineStart:
                                      index === 0 ? 0 : step - shape.card,
                              }
                    }
                >
                    <PlayingCard
                        {...cardPrint(type)}
                        data-card={type}
                        count={count}
                        // The number goes under the count where both do not fit beside each other.
                        isCompact={isSide || step < COUNT_AND_NUMBER}
                        isShaded={paying !== null && !paying.includes(type)}
                        className={cn(
                            'w-full',
                            isSide && 'aspect-square',
                            drawn.includes(type) && [
                                'rounded-card outline-solid',
                                MARK,
                            ],
                        )}
                        style={
                            isSide
                                ? undefined
                                : {
                                      rotate: `${places[index].turn}deg`,
                                      translate: `0 ${places[index].drop}px`,
                                  }
                        }
                    />
                </li>
            ))}
        </ul>
    );
}
