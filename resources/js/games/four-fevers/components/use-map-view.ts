import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { isMotionReduced } from '@/lib/motion';
import { LARGEST } from '../lib/city-picture';
import { BOARD, MIDDLE, pictureOf, wholeScale } from '../lib/map-view';
import type { BoardPart, Box, Point, Size } from '../lib/map-view';
import type { WorldMap } from '../types';

/** The scale of the close view, and where the whole board shows. */
const CLOSE = 0.75;
const CLOSE_ON_BOARD = 1;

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

/** The board in pixels, the part of it that shows, and how much of it the slip lies over, from its lower edge. */
type Board = {
    size: Size;
    part: BoardPart;
    scale: number;
    /** The scale that shows the whole map. */
    whole: number;
    covered: number;
    /** How much the row of numbers lies over, from the upper edge. */
    coveredAbove?: number;
};

/** A city that is picked, and the one that the pawn would leave for it. */
type Goal = { cityId: string; fromId: string | null };

/** Nothing for a slip beside the board or under it. */
export function coveredHeight(board: Box, slip: Box): number {
    const isBeside = slip.left >= board.right || slip.right <= board.left;

    return isBeside ? 0 : Math.max(0, board.bottom - slip.top);
}

/** The room over and under the map, in pixels: always enough to scroll the map out from what lies over its edges. */
export function spaceAround(
    { height }: Size,
    scale: number,
    covered: number,
    coveredAbove = 0,
): { above: number; below: number } {
    const free =
        Math.max(0, height - covered - coveredAbove - BOARD.height * scale) / 2;

    return { above: coveredAbove + free, below: covered + free };
}

/** How the map must show so that the picked city is not hidden. Null when it shows already. */
export function pictureFor(
    goal: Point,
    from: Point | null,
    { size, part, scale, whole, covered, coveredAbove = 0 }: Board,
    { scrollLeft, scrollTop }: { scrollLeft: number; scrollTop: number },
): CloseView | null {
    const free = {
        width: size.width,
        height: size.height - covered - coveredAbove,
    };
    /** Nothing in the city may lie under the row of numbers, which takes the press. In board units over its middle. */
    const standing = coveredAbove === 0 ? 0 : -LARGEST[1];
    const left =
        Math.max(0, size.width - part.width * scale) / 2 +
        (goal.x - part.left) * scale -
        scrollLeft;
    const top =
        spaceAround(size, scale, covered, coveredAbove).above +
        goal.y * scale -
        scrollTop;
    const isInPicture =
        left >= MARGIN &&
        left <= free.width - MARGIN &&
        top >= coveredAbove + Math.max(MARGIN, standing * scale) &&
        top <= coveredAbove + free.height - MARGIN;

    if (isInPicture) {
        return null;
    }

    // With the row over it, the map stays as much closer than the whole map as a close view is.
    const least = coveredAbove === 0 ? 0 : whole * LEAST_STEP;
    const picture = pictureOf(goal, from, free, scale, standing, least);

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
    /** A small window shows the middle of the board, so that its map is not smaller. */
    const [part, setPart] = useState<BoardPart>(MIDDLE);
    const [rowHeight, setRowHeight] = useState(0);
    const whole = wholeScale(size, part);
    const scale = view?.scale ?? whole;
    /** The row of numbers is there only in the close view. */
    const coveredAbove = view === null ? 0 : rowHeight;
    /** What nothing lies over. The room above the map is as high as the row, so scrolling counts from under it. */
    const free = size.height - covered - coveredAbove;
    const placeOf = (id: string): Point => {
        const { x, y } = cities.find((city) => city.id === id)!;

        return { x, y };
    };

    useLayoutEffect(() => {
        const observer = new ResizeObserver(([{ contentRect, target }]) => {
            setSize({ width: contentRect.width, height: contentRect.height });
            // The style sheet decides, so that the parts round the board always agree with it.
            const style = getComputedStyle(target);

            setPart(
                style.getPropertyValue('--shows-board') === '1'
                    ? BOARD
                    : MIDDLE,
            );
            // It is "auto" where the row does not lie over the map.
            setRowHeight(
                parseFloat(style.getPropertyValue('scroll-padding-top')) || 0,
            );
        });

        observer.observe(scroller.current!);

        return () => observer.disconnect();
    }, []);

    const scrollToView = useEffectEvent(() => {
        const isSameScale = shownScale.current === scale;

        shownScale.current = scale;

        if (view !== null) {
            scroller.current!.scrollTo({
                left: (view.centre.x - part.left) * scale - size.width / 2,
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
            { size, part, scale, whole, covered, coveredAbove },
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
                    x: (scrollLeft + size.width / 2) / scale + part.left,
                    y: (scrollTop + free / 2) / scale,
                },
            };
            setView(null);

            return;
        }

        setView(
            last.current ?? {
                scale: Math.max(
                    part === BOARD ? CLOSE_ON_BOARD : CLOSE,
                    whole * LEAST_STEP,
                ),
                centre: placeOf(homeId),
            },
        );
    }

    return {
        scroller,
        part,
        scale,
        space: spaceAround(size, scale, covered, coveredAbove),
        isWhole: view === null,
        /** The decks, tracks and fevers on the board can be pressed. Otherwise the row of numbers can. */
        arePlacesInUse: part === BOARD && view === null,
        /** Under a slip the whole map scrolls too, so that nothing stays hidden. */
        isScrollable: view !== null || covered > 0,
        toggle,
    };
}

export type MapView = ReturnType<typeof useMapView>;
