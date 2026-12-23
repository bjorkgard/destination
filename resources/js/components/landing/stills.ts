import type { CSSProperties } from 'react';
import crops from '../../../art/landing/crops.json';
import stills from '../../../art/landing/stills.json';

const EDGES = ['left', 'top', 'right', 'bottom'];

/** The style of the hero that gives landing.css the places in each still. The server writes the same (LandingStills). */
export const PLACES = Object.fromEntries(
    Object.entries(crops).flatMap(([still, zones]) =>
        Object.entries(zones).flatMap(([zone, edges]) =>
            edges.map((share, index) => [
                `--${still}-${zone}-${EDGES[index]}`,
                share,
            ]),
        ),
    ),
) as CSSProperties;

/** The address of a file. It has the version, so that no cache shows a former picture. */
function address(name: string, format: string): string {
    return `/landing/${name}.${format}?v=${stills.version}`;
}

/** The sources of the picture in their order. */
export function pictureFiles(prefix = 'table') {
    return stills.sources.flatMap(({ media, still, widths, sizes }) =>
        ['avif', 'webp'].map((format) => ({
            media: media ?? undefined,
            type: `image/${format}`,
            srcSet: widths
                .map(
                    (width) =>
                        `${address(`${prefix}-${still}-${width}`, format)} ${width}w`,
                )
                .join(', '),
            sizes,
        })),
    );
}
