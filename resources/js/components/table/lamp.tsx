import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

/** What the lamp stands on, in the pixels of the surface that draws it. The centre may lie outside that surface. */
export type LampPlace = {
    x: number;
    y: number;
    halfWidth: number;
    halfHeight: number;
    /** A page is the whole table: its half sizes are those of the table. */
    pool: 'object' | 'area' | 'page';
};

export type LampSurface = 'wood' | 'felt';

/** The lamp moves, comes down on a choice, or clears a layer after an interrupted movement. */
type LampTime = 'light' | 'down' | 'clear';

type LampLayer<Target extends string> = {
    target: Target | null;
    isShown: boolean;
    /** How visible it really was when its fade began, from 0 to 1. */
    from: number;
};

/** The two layers that every surface draws. One state for them all, so that shade and light always move together. */
export type Lamp<Target extends string> = {
    layers: LampLayer<Target>[];
    time: LampTime;
    /** Waits for the layer that is not shown to clear. */
    next: { target: Target; time: LampTime } | null;
};

/** When the lamp comes down, in milliseconds. Otherwise it takes --time-light. */
export const DOWN_TIME = 200;

/** How long the least visible layer of an interrupted movement fades out, in milliseconds. */
const CLEAR_TIME = 60;

/** How far outside the object the light reaches, and where the shade is full, in pixels. */
const POOLS = {
    object: { light: 48, shade: 120 },
    area: { light: 80, shade: 200 },
};

/** Light on a page reaches 46% of the table's width, so 92% of half of it. */
const PAGE_LIGHT = 0.92;

/** On a page there is no object whose edge the shade could start at, so it starts halfway to the edges. */
const PAGE_SHADE_START = 0.5;

/** A layer that shows less than this can change its place without being seen. */
const UNSEEN = 0.01;

/** At once, without a fade. Null is a lamp that is off. */
export function lampOn<Target extends string>(
    target: Target | null,
): Lamp<Target> {
    return {
        layers: [
            { target, isShown: true, from: 1 },
            { target: null, isShown: false, from: 0 },
        ],
        time: 'light',
        next: null,
    };
}

/** Sends the lamp to a new target, from how visible the two layers really are. An interrupted movement keeps the layer that is seen most. */
export function aimLamp<Target extends string>(
    lamp: Lamp<Target>,
    target: Target | null,
    time: LampTime,
    opacities: number[],
): Lamp<Target> {
    const shown = lamp.layers.findIndex(({ isShown }) => isShown);
    const other = 1 - shown;

    if (lamp.layers[shown].target === target) {
        return lamp.next === null ? lamp : { ...lamp, next: null };
    }

    // On from off, or off: there is no other place to fade from or to.
    if (target === null || lamp.layers[shown].target === null) {
        return lampOn(target);
    }

    // A layer is clearing already. The same layers, so that its fade goes on.
    if (lamp.next !== null) {
        return { ...lamp, next: { target, time } };
    }

    const kept = opacities[other] > opacities[shown] ? other : shown;
    const isKeptTarget = lamp.layers[kept].target === target;

    if (!isKeptTarget && opacities[1 - kept] <= UNSEEN) {
        return showOther(lamp, kept, target, time);
    }

    return {
        layers: lamp.layers.map((layer, index) => ({
            ...layer,
            isShown: index === kept,
            from: opacities[index],
        })),
        time: isKeptTarget ? time : 'clear',
        next: isKeptTarget ? null : { target, time },
    };
}

/** The layer has cleared, so it takes the target that waits. */
export function clearedLamp<Target extends string>(
    lamp: Lamp<Target>,
): Lamp<Target> {
    return lamp.next === null
        ? lamp
        : showOther(
              lamp,
              lamp.layers.findIndex(({ isShown }) => isShown),
              lamp.next.target,
              lamp.next.time,
          );
}

function showOther<Target extends string>(
    lamp: Lamp<Target>,
    kept: number,
    target: Target,
    time: LampTime,
): Lamp<Target> {
    return {
        layers: lamp.layers.map((layer, index) =>
            index === kept
                ? { ...layer, isShown: false, from: 1 }
                : { target, isShown: true, from: 0 },
        ),
        time,
        next: null,
    };
}

function findLayers(table: Element | null): Element[] {
    return [0, 1].flatMap(
        (index) => table?.querySelector(`[data-lamp-layer="${index}"]`) ?? [],
    );
}

/** The lamp over a table. All surfaces inside the table draw the same two layers, so the first surface answers for the rest. */
export function useLamp<Target extends string>(
    table: RefObject<Element | null>,
    start: Target | null,
) {
    const [lamp, setLamp] = useState(() => lampOn(start));
    const { next } = lamp;

    useEffect(() => {
        if (next === null) {
            return;
        }

        let isCurrent = true;
        const fades = findLayers(table.current).flatMap((layer) =>
            layer.getAnimations(),
        );

        // A fade that is cut short rejects, and has ended as well.
        void Promise.allSettled(fades.map(({ finished }) => finished)).then(
            () => {
                if (isCurrent) {
                    setLamp(clearedLamp);
                }
            },
        );

        return () => {
            isCurrent = false;
        };
    }, [next, table]);

    return {
        lamp,
        /** Where the lamp stands or is on its way to. */
        target:
            next?.target ??
            lamp.layers.find(({ isShown }) => isShown)?.target ??
            start,
        /** Null switches it off. */
        aim: (target: Target | null, time: 'light' | 'down' = 'light') => {
            const opacities = findLayers(table.current).map((layer) =>
                Number(getComputedStyle(layer).opacity),
            );

            setLamp((current) => aimLamp(current, target, time, opacities));
        },
    };
}

/** Strongest at the centre, and gone at its reach. */
export function lightPool(place: LampPlace, colour: string): string {
    const { x, y, halfWidth, halfHeight, pool } = place;
    const [width, height] =
        pool === 'page'
            ? [halfWidth * PAGE_LIGHT, halfHeight * PAGE_LIGHT]
            : [halfWidth + POOLS[pool].light, halfHeight + POOLS[pool].light];

    return `radial-gradient(${width}px ${height}px at ${x}px ${y}px, ${colour}, transparent)`;
}

/** The last colour of a gradient goes on for ever, so no edge is without shade wherever the lamp stands. */
export function shadePool(place: LampPlace, colour: string): string {
    const { x, y, halfWidth, halfHeight, pool } = place;
    const reach = pool === 'page' ? 0 : POOLS[pool].shade;
    const [width, height] = [halfWidth + reach, halfHeight + reach];
    // One share for both axes. The larger one never shades the object itself.
    const start =
        pool === 'page'
            ? PAGE_SHADE_START
            : Math.max(halfWidth / width, halfHeight / height);

    return `radial-gradient(${width}px ${height}px at ${x}px ${y}px, transparent ${start * 100}%, ${colour})`;
}

type LampPartProps<Target extends string> = {
    lamp: Lamp<Target>;
    /** Where each target is on this surface. */
    places: Partial<Record<Target, LampPlace>>;
    surface: LampSurface;
};

/** What the lamp leaves dark. Fills its positioned parent, just above the ground. */
export function LampShade<Target extends string>({
    surface,
    ...props
}: LampPartProps<Target>) {
    return (
        <LampLayers
            {...props}
            draw={(place) => shadePool(place, `var(--lamp-${surface}-shade)`)}
        />
    );
}

/** The light itself. Fills its positioned parent, above the shade. */
export function LampLight<Target extends string>({
    surface,
    ...props
}: LampPartProps<Target>) {
    return (
        <LampLayers
            {...props}
            draw={(place) => lightPool(place, `var(--lamp-${surface})`)}
        />
    );
}

function LampLayers<Target extends string>({
    lamp,
    places,
    draw,
}: Omit<LampPartProps<Target>, 'surface'> & {
    draw: (place: LampPlace) => string;
}) {
    return lamp.layers.map((layer, index) => {
        const place = layer.target === null ? undefined : places[layer.target];

        return (
            <LampLayerView
                key={index}
                index={index}
                layer={layer}
                time={lamp.time}
                backgroundImage={place && draw(place)}
            />
        );
    });
}

/** Fades from script, because a CSS transition keeps its old pace when a movement is interrupted, or turns back in a single frame. */
function LampLayerView({
    index,
    layer,
    time,
    backgroundImage,
}: {
    index: number;
    layer: LampLayer<string>;
    time: LampTime;
    backgroundImage: string | undefined;
}) {
    const element = useRef<HTMLDivElement>(null);
    const opacity = layer.isShown ? 1 : 0;

    useLayoutEffect(() => {
        if (
            layer.from === opacity ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
            return;
        }

        const fade = element.current!.animate(
            { opacity: [layer.from, opacity] },
            {
                duration: millisecondsOf(time, element.current!),
                easing: 'ease-in-out',
            },
        );

        return () => fade.cancel();
    }, [layer, opacity, time]);

    return (
        <div
            ref={element}
            aria-hidden
            data-lamp-layer={index}
            className="pointer-events-none absolute inset-0 rounded-[inherit] will-change-[opacity]"
            style={{ opacity, backgroundImage }}
        />
    );
}

function millisecondsOf(time: LampTime, element: Element): number {
    if (time !== 'light') {
        return time === 'down' ? DOWN_TIME : CLEAR_TIME;
    }

    const token = getComputedStyle(element).getPropertyValue('--time-light');

    // The build may write 700ms as .7s.
    return parseFloat(token) * (token.trim().endsWith('ms') ? 1 : 1000);
}
