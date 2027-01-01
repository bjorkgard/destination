import { useEffect, useEffectEvent, useState } from 'react';
import type { RefObject } from 'react';
import { PlayerMarker } from '@/components/game/badges';
import { TactileButton } from '@/components/table/tactile-button';
import type { Point, Size } from '@/lib/game';
import { t } from '@/lib/i18n';
import type { GameData, GameMap } from '@/types/game';
import { seenPart } from '../../lib/board-view';
import type { Edge } from '../../lib/board-view';
import { besideButtons, watchClaims } from '../../lib/off-view';
import type { ClaimWatch, OffView } from '../../lib/off-view';
import type { TableMoment } from '../../lib/table-moment';

/** Follows the board as it scrolls, by itself, so that the board is not drawn again for each step. */
export function EdgeMarker({
    scroller,
    scale,
    edge,
    gutter,
    size,
    game,
    map,
    slip,
    message,
    buttonCount,
    buttonInset,
    isAway,
    onShow,
    onBack,
}: Pick<TableMoment, 'slip' | 'message'> & {
    scroller: RefObject<Element | null>;
    scale: number;
    edge: Edge;
    /** What the board keeps free on its right for a scrollbar, in pixels. */
    gutter: number;
    /** Of the window on the board, which can change without a scroll. */
    size: Size;
    game: GameData;
    map: GameMap;
    /** How many buttons lie in the corner of the board. */
    buttonCount: number;
    /** How far they stand from the edge beside their usual gap, in pixels. */
    buttonInset: Point;
    /** The person went to a claim, and can come back. */
    isAway: boolean;
    onShow: (routeId: string) => void;
    onBack: () => void;
}) {
    const [watch, setWatch] = useState<ClaimWatch>({
        seenId: null,
        offView: null,
    });

    const look = useEffectEvent(() => {
        // Not laid out yet.
        if (scale === 0) {
            return;
        }

        const picture = {
            ...seenPart(scroller.current!, gutter),
            scale,
            edge,
        };
        const next = watchClaims(watch, { game, map, picture, slip, message });
        const offView = next.offView && {
            ...next.offView,
            ...besideButtons(
                next.offView,
                picture.view,
                buttonCount,
                buttonInset,
            ),
        };

        setWatch((current) =>
            JSON.stringify(current) === JSON.stringify({ ...next, offView })
                ? current
                : { ...next, offView },
        );
    });

    // After the layout effects, in which the board goes to its new place.
    useEffect(() => {
        look();
    }, [
        scale,
        edge,
        gutter,
        size,
        game,
        map,
        slip,
        message,
        buttonCount,
        buttonInset.x,
        buttonInset.y,
    ]);

    useEffect(() => {
        const { current: element } = scroller;
        const handleScroll = () => look();

        element?.addEventListener('scroll', handleScroll, { passive: true });

        return () => element?.removeEventListener('scroll', handleScroll);
    }, [scroller]);

    return (
        <MarkedClaim
            offView={watch.offView}
            isAway={isAway}
            onShow={(routeId) => {
                setWatch({ seenId: routeId, offView: null });
                onShow(routeId);
            }}
            onBack={onBack}
        />
    );
}

/** The marker of who claimed the route, at the edge nearest to it, and the button that leads there and back. */
export function MarkedClaim({
    offView,
    isAway,
    onShow,
    onBack,
}: {
    offView: OffView | null;
    isAway: boolean;
    onShow: (routeId: string) => void;
    onBack: () => void;
}) {
    if (offView === null && !isAway) {
        return null;
    }

    return (
        <>
            {offView !== null && (
                <svg
                    data-edge-marker=""
                    aria-hidden
                    viewBox="-20 -20 40 40"
                    className="pointer-events-none absolute size-10 -translate-1/2"
                    style={{ left: offView.x, top: offView.y }}
                >
                    <path
                        d="M12 -6L19 0L12 6Z"
                        transform={`rotate(${offView.angle})`}
                        strokeWidth={1}
                        className="fill-white stroke-game-navy"
                    />
                    <PlayerMarker
                        seat={offView.seat}
                        x={-12}
                        y={-12}
                        width={24}
                        height={24}
                    />
                </svg>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
                <TactileButton
                    variant="white"
                    onClick={() =>
                        offView === null ? onBack() : onShow(offView.routeId)
                    }
                    className="pointer-events-auto min-h-11 py-1"
                >
                    {offView === null ? t('Back to my place') : t('Show move')}
                </TactileButton>
            </div>
        </>
    );
}
