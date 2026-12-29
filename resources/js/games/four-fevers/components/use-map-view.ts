import { useLayoutEffect, useEffectEvent, useRef, useState } from 'react';
import { isMotionReduced } from '@/lib/motion';
import { MAP, pictureOf, wholeScale } from '../lib/map-view';
import type { Box, Point, Size } from '../lib/map-view';
import type { WorldMap } from '../types';

/** The scale of the close view, and on a wide table with the tracks on the edge of the board. */
const CLOSE = 0.75;
const CLOSE_ON_WIDE = 1;

/** A close view is at least so much closer than the whole map, also in a very large window. */
const LEAST_STEP = 1.25;

/** How far from the edge a city shows whole, in pixels. */
const MARGIN = 24;

type CloseView = {
    scale: number;
    centre: Point;
    /** It came by itself for a picked city, and goes with it. */
    isForPick?: boolean;
};

/** The board in pixels, and how much of it the slip lies over, from its lower edge. */
type Board = { size: Size; scale: number; covered: number };

/** A city that is picked, and the one that the pawn would leave for it. */
type Goal = { cityId: string; fromId: string | null };

/** Nothing for a slip beside the board or under it. */
export function coveredHeight(board: Box, slip: Box): number {
    const isBeside = slip.left >= board.right || slip.right <= board.left;

    return isBeside ? 0 : Math.max(0, board.bottom - slip.top);
}

/** The room over and under the map, in pixels. Under it there is always enough to scroll the map out from the slip. */
export function spaceAround(
    { height }: Size,
    scale: number,
    covered: number,
): { above: number; below: number } {
    const free = Math.max(0, height - covered - MAP.height * scale) / 2;

    return { above: free, below: covered + free };
}

/** How the map must show so that the picked city is not hidden. Null when it shows already. */
export function pictureFor(
    goal: Point,
    from: Point | null,
    { size, scale, covered }: Board,
    { scrollLeft, scrollTop }: { scrollLeft: number; scrollTop: number },
): CloseView | null {
    const free = { width: size.width, height: size.height - covered };
    const left =
        Math.max(0, size.width - MAP.width * scale) / 2 +
        goal.x * scale -
        scrollLeft;
    const top =
        spaceAround(size, scale, covered).above + goal.y * scale - scrollTop;
    const isInPicture =
        left >= MARGIN &&
        left <= free.width - MARGIN &&
        top >= MARGIN &&
        top <= free.height - MARGIN;

    if (isInPicture) {
        return null;
    }

    const picture = pictureOf(goal, from, free, scale);

    return { scale: picture.scale, centre: picture.centre };
}

/** How much of the board the slip lies over. It follows both as they change size. */
export function useCoveredHeight(slip: HTMLElement | null): number {
    const [height, setHeight] = useState(0);

    useLayoutEffect(() => {
        const board = document.querySelector('[data-board]');

        if (slip === null || board === null) {
            return;
        }

        const measure = () =>
            setHeight(
                coveredHeight(
                    board.getBoundingClientRect(),
                    slip.getBoundingClientRect(),
                ),
            );
        const sizes = new ResizeObserver(measure);

        // At once too, so that the map does not jump after the first picture with the slip.
        measure();
        sizes.observe(slip);
        sizes.observe(board);

        return () => {
            sizes.disconnect();
            setHeight(0);
        };
    }, [slip]);

    return height;
}

/** How the board shows the map: whole, or close with the scrolling of the browser. */
export function useMapView(
    { cities }: WorldMap,
    homeId: string,
    goal: Goal | null,
    covered: number,
) {
    const scroller = useRef<HTMLDivElement>(null);
    /** Where the person was before the whole map. */
    const last = useRef<CloseView>(null);
    const shownScale = useRef(0);
    const [size, setSize] = useState<Size>({ width: 0, height: 0 });
    const [view, setView] = useState<CloseView | null>(null);
    const whole = wholeScale(size);
    const scale = view?.scale ?? whole;
    const free = size.height - covered;
    const placeOf = (id: string): Point => {
        const { x, y } = cities.find((city) => city.id === id)!;

        return { x, y };
    };

    useLayoutEffect(() => {
        const observer = new ResizeObserver(([{ contentRect }]) =>
            setSize({ width: contentRect.width, height: contentRect.height }),
        );

        observer.observe(scroller.current!);

        return () => observer.disconnect();
    }, []);

    const scrollToView = useEffectEvent(() => {
        const isSameScale = shownScale.current === scale;

        shownScale.current = scale;

        if (view !== null) {
            scroller.current!.scrollTo({
                left: view.centre.x * scale - size.width / 2,
                top: view.centre.y * scale - free / 2,
                behavior:
                    isSameScale && !isMotionReduced() ? 'smooth' : 'instant',
            });
        }
    });

    useLayoutEffect(() => scrollToView(), [view]);

    /** Brings the picked city into the picture, and lets go of that picture when nothing is picked. */
    const showGoal = useEffectEvent(() => {
        if (size.width === 0) {
            return;
        }

        if (goal === null) {
            setView((earlier) => (earlier?.isForPick ? null : earlier));

            return;
        }

        const picture = pictureFor(
            placeOf(goal.cityId),
            goal.fromId === null || goal.fromId === goal.cityId
                ? null
                : placeOf(goal.fromId),
            { size, scale, covered },
            scroller.current!,
        );

        if (picture !== null) {
            setView({
                ...picture,
                isForPick: view === null || view.isForPick,
            });
        }
    });

    useLayoutEffect(
        () => showGoal(),
        [goal?.cityId, goal?.fromId, covered, size],
    );

    function toggle() {
        if (view !== null) {
            const { scrollLeft, scrollTop } = scroller.current!;

            last.current = {
                scale,
                centre: {
                    x: (scrollLeft + size.width / 2) / scale,
                    y: (scrollTop + free / 2) / scale,
                },
            };
            setView(null);

            return;
        }

        const isWide = window.matchMedia(
            '(min-width: 1435px) and (min-height: 560px)',
        ).matches;

        setView(
            last.current ?? {
                scale: Math.max(
                    isWide ? CLOSE_ON_WIDE : CLOSE,
                    whole * LEAST_STEP,
                ),
                centre: placeOf(homeId),
            },
        );
    }

    return {
        scroller,
        scale,
        space: spaceAround(size, scale, covered),
        isWhole: view === null,
        /** Under a slip the whole map scrolls too, so that nothing stays hidden. */
        isScrollable: view !== null || covered > 0,
        toggle,
    };
}

export type MapView = ReturnType<typeof useMapView>;
