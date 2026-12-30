import { useEffect, useState } from 'react';
import type { PlacedObject } from '../lib/city-picture';
import type { WorldMap } from '../types';

/**
 * The address of the picture of the sheet that the browser has ready to be drawn. Null until then, when both formats fail,
 * and for a player who asks for more contrast, for whom none is even loaded.
 */
export function useSheetPicture({
    pictures: { avif, webp },
}: WorldMap['sheet']): string | null {
    const [ready, setReady] = useState<string | null>(null);

    useEffect(() => {
        const contrast = matchMedia('(prefers-contrast: more)');
        /** Kept, so that the browser keeps the picture ready too. */
        let file: Promise<HTMLImageElement> | undefined;

        async function follow() {
            let address: string | null = null;

            if (!contrast.matches) {
                try {
                    // A browser that cannot decode the first one gets the other.
                    file ??= decodedFile(avif).catch(() => decodedFile(webp));
                    address = (await file).src;
                } catch {
                    return;
                }
            }

            // Asked again, because it may have changed while the picture loaded.
            setReady(contrast.matches ? null : address);
        }

        void follow();
        contrast.addEventListener('change', follow);

        return () => contrast.removeEventListener('change', follow);
    }, [avif, webp]);

    return ready;
}

async function decodedFile(address: string): Promise<HTMLImageElement> {
    const file = new Image();
    file.src = address;
    await file.decode();

    return file;
}

/** How strong the shadows are. They were made for a board that is nearly black. */
export const SHADOWS = { ground: 0.55, object: 0.85 };

/** One object or its shadow, cut out of the sheet and as large as it is on the map. */
export function ObjectArt({
    picture,
    sheet: { width, height, objects },
    object: { name, x, y, size },
    part = 'object',
}: {
    picture: string;
    sheet: WorldMap['sheet'];
    object: Pick<PlacedObject, 'name' | 'x' | 'y' | 'size'>;
    part?: 'object' | 'shadow';
}) {
    const { cell, covers } =
        part === 'object' ? objects[name] : objects[name].shadow;
    const [left, top, right, bottom] = covers;

    return (
        <svg
            data-art={name}
            viewBox={cell.join(' ')}
            // A cell has whole pixels, so its shape differs a little from what it covers.
            preserveAspectRatio="none"
            x={x + size * left}
            y={y + size * top}
            width={size * (right - left)}
            height={size * (bottom - top)}
        >
            <image href={picture} width={width} height={height} />
        </svg>
    );
}
