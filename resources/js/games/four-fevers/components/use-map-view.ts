import { useLayoutEffect, useEffectEvent, useRef, useState } from 'react';
import { isMotionReduced } from '@/lib/motion';
import { pictureOf, wholeScale } from '../lib/map-view';
import type { Point, Size } from '../lib/map-view';
import type { WorldMap } from '../types';

/** The scale of the close view, and on a wide table with the tracks on the edge of the board. */
const CLOSE = 0.75;
const CLOSE_ON_WIDE = 1;

/** A close view is at least so much closer than the whole map, also in a very large window. */
const LEAST_STEP = 1.25;

/** How far from the edge a city shows whole, in pixels. */
const MARGIN = 24;

type CloseView = { scale: number; centre: Point };

/** How the board shows the map: whole, or close with the scrolling of the browser. */
export function useMapView({ cities }: WorldMap, homeId: string) {
    const scroller = useRef<HTMLDivElement>(null);
    /** Where the person was before the whole map. */
    const last = useRef<CloseView>(null);
    const shownScale = useRef(0);
    const [size, setSize] = useState<Size>({ width: 0, height: 0 });
    const [view, setView] = useState<CloseView | null>(null);
    const whole = wholeScale(size);
    const scale = view?.scale ?? whole;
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
                top: view.centre.y * scale - size.height / 2,
                behavior:
                    isSameScale && !isMotionReduced() ? 'smooth' : 'instant',
            });
        }
    });

    useLayoutEffect(() => scrollToView(), [view]);

    function toggle() {
        if (view !== null) {
            const { scrollLeft, scrollTop } = scroller.current!;

            last.current = {
                scale,
                centre: {
                    x: (scrollLeft + size.width / 2) / scale,
                    y: (scrollTop + size.height / 2) / scale,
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

    /** Brings a picked city into the picture, with the city that the pawn leaves where both have room. */
    function show(cityId: string, fromId: string | null) {
        const { scrollLeft, scrollTop } = scroller.current!;
        const goal = placeOf(cityId);
        const [left, top] = [
            goal.x * scale - scrollLeft,
            goal.y * scale - scrollTop,
        ];
        const isInPicture =
            left >= MARGIN &&
            left <= size.width - MARGIN &&
            top >= MARGIN &&
            top <= size.height - MARGIN;

        // The whole map has every city.
        if (view === null || isInPicture) {
            return;
        }

        const picture = pictureOf(
            goal,
            fromId === null || fromId === cityId ? null : placeOf(fromId),
            size,
            scale,
        );

        setView({ scale: picture.scale, centre: picture.centre });
    }

    return { scroller, scale, isWhole: view === null, toggle, show };
}

export type MapView = ReturnType<typeof useMapView>;
