import {
    createContext,
    useContext,
    useEffectEvent,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import type { ComponentProps, RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { LampAim } from '@/lib/lamp';
import { cn } from '@/lib/utils';
import { findLampObject, lampPlace, placeOn } from './find-lamp';
import { LampLight, LampShade, useLamp } from './lamp';
import type { Lamp, LampPlace } from './lamp';

const MATERIALS = {
    wood: 'bg-table text-ink [--focus-gap:var(--color-table)]',
    felt: 'rounded-felt bg-felt text-on-felt [--focus-gap:var(--color-felt)]',
    plain: 'bg-table text-ink [--focus-gap:var(--color-table)]',
};

export type TableSurfaceProps = ComponentProps<'div'> & {
    /** Wood is the ground, and felt is where play happens. Plain is the wood without its texture, for the pages on a TableSheet; the two look the same until the textures arrive (T17). */
    material?: keyof typeof MATERIALS;
    /** Where the lamp stands, from lampTarget() or written by the page. Null is no lamp. Only the outermost surface takes it. */
    lamp?: LampAim | null;
};

type Measured = {
    /** Where each target was last seen on the outermost surface. */
    places: Record<string, LampPlace>;
    /** Where each surface lies on the outermost one. */
    surfaces: Record<string, { x: number; y: number }>;
};

/** What the outermost surface shares with those inside it. Null while there is no lamp, undefined outside every surface. */
const SharedLamp = createContext<
    (Measured & { lamp: Lamp<string> }) | null | undefined
>(undefined);

/**
 * What objects lie on, with the lamp over it. The lamp finds its target by data-lamp, on a wrapper that never lifts or
 * turns. A surface inside another one shows the same lamp.
 *
 * @example
 * <TableSurface lamp={{ target: 'hand', pool: 'area', isDown: false }} className="p-6">
 *     <div data-lamp="seat-0">Anna</div>
 *     <TableSurface material="felt" className="p-6">
 *         <div data-lamp="hand">Your cards</div>
 *     </TableSurface>
 * </TableSurface>
 */
export function TableSurface({
    material = 'wood',
    lamp = null,
    className,
    children,
    ...props
}: TableSurfaceProps) {
    const id = useId();
    const ground = useRef<HTMLDivElement>(null);
    const outer = useContext(SharedLamp);
    const isOutermost = outer === undefined;
    const own = useSharedLamp(ground, isOutermost ? lamp : null);
    const shared = isOutermost ? own : outer;
    const part =
        shared &&
        ({
            lamp: shared.lamp,
            places: placesOn(shared, id),
            surface: material === 'felt' ? 'felt' : 'wood',
        } as const);

    return (
        <div
            className={cn('relative isolate', MATERIALS[material], className)}
            {...props}
        >
            {part && (
                <div
                    ref={ground}
                    aria-hidden
                    data-lamp-ground={id}
                    className="pointer-events-none absolute inset-0 -z-1 rounded-[inherit]"
                >
                    <LampShade {...part} />
                    <LampLight {...part} />
                </div>
            )}
            <SharedLamp.Provider value={shared}>{children}</SharedLamp.Provider>
        </div>
    );
}

/** Nothing until the surface has been measured. */
function placesOn(
    { places, surfaces }: Measured,
    id: string,
): Record<string, LampPlace> {
    const surface = surfaces[id];

    return surface === undefined
        ? {}
        : Object.fromEntries(
              Object.entries(places).map(([spot, place]) => [
                  spot,
                  placeOn(place, surface),
              ]),
          );
}

/** Finds the target of the outermost surface and follows it. Nothing listens or observes while there is no lamp. */
function useSharedLamp(
    ground: RefObject<HTMLElement | null>,
    aimed: LampAim | null,
) {
    const { lamp, aim } = useLamp<string>(ground, null);
    const [measured, setMeasured] = useState<Measured>({
        places: {},
        surfaces: {},
    });
    const target = aimed?.target ?? null;
    const pool = aimed?.pool ?? 'object';
    // The same object with another pool is another place for the lamp, so that it fades and does not jump.
    const spot = target === null ? null : `${pool} ${target}`;

    const send = useEffectEvent(() =>
        aim(spot, aimed?.isDown ? 'down' : 'light'),
    );

    useLayoutEffect(() => {
        if (target === null || spot === null) {
            send();

            return;
        }

        // The ground fills the surface inside its border, as the layers do, so all is measured from it.
        const table = ground.current!.parentElement!;
        const observed = new Set<Element>();
        let isSent = false;
        let frame = 0;

        const measure = () => {
            const grounds = [...table.querySelectorAll('[data-lamp-ground]')];
            const objects = [...table.querySelectorAll('[data-lamp]')];
            const index = findLampObject(
                objects.map((object) => object.getAttribute('data-lamp')!),
                target,
            );
            const found = index === -1 ? [] : [objects[index]];
            const tableBox = ground.current!.getBoundingClientRect();

            // Observing an element a second time reports it again, for ever.
            for (const element of [...grounds, ...found]) {
                if (!observed.has(element)) {
                    observed.add(element);
                    sizes.observe(element);
                }
            }

            const surfaces = Object.fromEntries(
                grounds.map((element) => {
                    const { x, y } = element.getBoundingClientRect();

                    return [
                        element.getAttribute('data-lamp-ground')!,
                        { x: x - tableBox.x, y: y - tableBox.y },
                    ];
                }),
            );
            const places = Object.fromEntries(
                found.map((object) => [
                    spot,
                    lampPlace(object.getBoundingClientRect(), tableBox, pool),
                ]),
            );

            setMeasured((current) => {
                const next = {
                    // A target that is gone keeps its last place, and so does the one the lamp comes from.
                    places: { ...current.places, ...places },
                    surfaces,
                };

                return JSON.stringify(next) === JSON.stringify(current)
                    ? current
                    : next;
            });

            if (!isSent && found.length > 0) {
                isSent = true;
                send();
            }
        };

        /** At most once per frame, and drawn in that frame, so that the light does not trail behind what scrolls. */
        const measureSoon = () => {
            frame ||= requestAnimationFrame(() => {
                frame = 0;
                flushSync(measure);
            });
        };

        const sizes = new ResizeObserver(measureSoon);
        const objects = new MutationObserver(measureSoon);

        measure();
        objects.observe(table, {
            subtree: true,
            childList: true,
            attributeFilter: ['data-lamp'],
        });
        table.addEventListener('scroll', measureSoon, {
            capture: true,
            passive: true,
        });
        document.fonts.addEventListener('loadingdone', measureSoon);

        return () => {
            cancelAnimationFrame(frame);
            sizes.disconnect();
            objects.disconnect();
            table.removeEventListener('scroll', measureSoon, { capture: true });
            document.fonts.removeEventListener('loadingdone', measureSoon);
        };
    }, [ground, pool, spot, target]);

    return aimed === null ? null : { ...measured, lamp };
}
