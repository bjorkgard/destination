import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import { VEHICLE_TYPES } from '@/lib/game';
import type { VehicleType } from '@/types/game';
import { CardArt } from './card-art';

function art(type: VehicleType): string {
    return renderToStaticMarkup(createElement(CardArt, { type }));
}

describe('the picture of a card', () => {
    it.each(VEHICLE_TYPES)('has %s in both formats and sizes', (type) => {
        const srcSet = (format: string) =>
            `srcSet="[^" ]*/${type}-240[^" ]*\\.${format} 240w, [^" ]*/${type}-480[^" ]*\\.${format} 480w"`;

        expect(art(type)).toMatch(
            new RegExp(
                `<source type="image/avif" ${srcSet('avif')} sizes="160px"`,
            ),
        );
        // The size before the addresses, or the browser starts to load at once.
        expect(art(type)).toMatch(
            new RegExp(`<img sizes="160px" ${srcSet('webp')}`),
        );
    });

    it('has a file of its own for every type', () => {
        const addresses = VEHICLE_TYPES.map(
            (type) => art(type).match(/ src="([^"]+)"/)?.[1],
        );

        expect(new Set(addresses).size).toBe(VEHICLE_TYPES.length);
    });

    it('is only decoration', () => {
        expect(art('bike')).toMatch(/^<span aria-hidden="true"/);
        expect(art('bike')).toMatch(/<img[^>]* alt=""[^>]* draggable="false"/);
    });
});
