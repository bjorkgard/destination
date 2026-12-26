import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { setLocaleFrom } from '@/lib/i18n';
import type { OffView } from '../../lib/off-view';
import { MarkedClaim } from './edge-marker';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

function draw(offView: OffView | null, isAway: boolean): string {
    return renderToStaticMarkup(
        createElement(MarkedClaim, {
            offView,
            isAway,
            onShow: () => {},
            onBack: () => {},
        }),
    );
}

const claim = { routeId: 'left', seat: 2, x: 20, y: 140, angle: 180 };

describe('a claim outside the picture', () => {
    it('has the marker of its player at the edge, with an arrow, which cannot be pressed', () => {
        const html = draw(claim, false);
        const [marker] = html.match(
            /<svg[^>]*data-edge-marker.*?<\/svg><\/svg>/s,
        )!;

        expect(marker).toContain('left:20px;top:140px');
        expect(marker).toContain('rotate(180');
        expect(marker).toContain('var(--color-player-2)');
        expect(marker).toContain('aria-hidden="true"');
        expect(marker).toContain('pointer-events-none');
        expect(marker).not.toContain('<button');
    });

    it('has one button, which leads there and then back', () => {
        const buttons = (html: string) =>
            [...html.matchAll(/<button.*?<\/button>/gs)].map(([button]) =>
                button.replaceAll(/<[^>]*>/g, ''),
            );

        expect(buttons(draw(claim, false))).toEqual(['Show move']);
        expect(buttons(draw(null, true))).toEqual(['Back to my place']);
        // A newer claim comes first.
        expect(buttons(draw(claim, true))).toEqual(['Show move']);
        expect(draw(null, true)).not.toContain('data-edge-marker');
    });

    it('shows nothing when there is nothing to tell', () => {
        expect(draw(null, false)).toBe('');
    });
});
