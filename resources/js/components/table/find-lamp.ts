import type { LampPlace } from './lamp';

type Box = { x: number; y: number; width: number; height: number };

/** What the console has said already. */
const told = new Set<string>();

/** Which of the objects on a table the lamp is to stand on, or -1. In development the console says once what is wrong. */
export function findLampObject(names: string[], target: string): number {
    const count = names.filter((name) => name === target).length;

    if (import.meta.env.DEV && count === 0) {
        const found = [...new Set(names)].join(', ') || 'none';

        warnOnce(
            'table.lamp-target-missing',
            target,
            `is not on this TableSurface (found: ${found}). Fix: put data-lamp="${target}" on the object.`,
        );
    }

    if (import.meta.env.DEV && count > 1) {
        warnOnce(
            'table.lamp-target-double',
            target,
            `is on ${count} objects of this TableSurface, and the first one is used. Fix: give each object a data-lamp of its own.`,
        );
    }

    return names.indexOf(target);
}

function warnOnce(code: string, target: string, problem: string) {
    const key = `${code} ${target}`;

    if (!told.has(key)) {
        told.add(key);
        console.warn(`[${code}] Lamp target "${target}" ${problem}`);
    }
}

/** Where an object is on the table. */
export function lampPlace(
    object: Box,
    table: Box,
    pool: LampPlace['pool'],
): LampPlace {
    const { width, height } = pool === 'page' ? table : object;

    return {
        x: object.x + object.width / 2 - table.x,
        y: object.y + object.height / 2 - table.y,
        halfWidth: width / 2,
        halfHeight: height / 2,
        pool,
    };
}

/** The same place as a surface inside the table sees it, from where that surface lies on the table. */
export function placeOn(
    place: LampPlace,
    surface: { x: number; y: number },
): LampPlace {
    return { ...place, x: place.x - surface.x, y: place.y - surface.y };
}
